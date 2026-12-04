import { createClient, type PostgrestError, type SupabaseClient } from "@supabase/supabase-js";
import type { Agente, AgentesMonitoramento, PortalCliente, PortalEquipe, ArmazenamentoArquivos, Associacao, FonteLeituras, Autenticacao, Papel, Repositorio, Repositorios, Usuario } from "../application/portas";
import { ErroDeDominio } from "../domain/erros";
import type { Leitura } from "../domain/monitoramento";
import type { DadosPortal } from "../domain/portal";

/** Cliente do Supabase só com a chave publicável (anon). Sem .env, a plataforma roda só no aparelho. */
export function criarClienteSupabase(): SupabaseClient | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const chave = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  return url && chave ? createClient(url, chave) : null;
}

function traduzir(erro: PostgrestError): Error {
  if (erro.code === "P0001") return new ErroDeDominio("BANCO_REGRA", erro.message);
  if (erro.code === "42501" || erro.code === "PGRST301") return new ErroDeDominio("SEM_PERMISSAO", "Sem permissão. Entre novamente.");
  return new Error(`${erro.code}: ${erro.message}`);
}

/** Uma tabela por coleção: documento em `dados`, sempre filtrado pela organização. */
class RepositorioSupabase<T extends { id: string }> implements Repositorio<T> {
  constructor(
    private readonly db: SupabaseClient,
    private readonly tabela: string,
    private readonly organizacaoId: string,
    private readonly soAcrescenta = false,
  ) {}

  async obter(id: string) {
    const { data, error } = await this.db.from(this.tabela).select("dados").eq("organizacao_id", this.organizacaoId).eq("id", id).maybeSingle();
    if (error) throw traduzir(error);
    return (data?.dados as T | undefined) ?? undefined;
  }

  async listar() {
    const todos: T[] = [];
    const LOTE = 1000;
    for (let de = 0; ; de += LOTE) {
      const { data, error } = await this.db.from(this.tabela).select("dados").eq("organizacao_id", this.organizacaoId).order("id").range(de, de + LOTE - 1);
      if (error) throw traduzir(error);
      todos.push(...(data ?? []).map((l) => l.dados as T));
      if (!data || data.length < LOTE) return todos;
    }
  }

  async salvar(entidade: T) {
    const linha = { organizacao_id: this.organizacaoId, id: entidade.id, dados: entidade };
    const { error } = await this.db
      .from(this.tabela)
      .upsert(linha, { onConflict: "organizacao_id,id", ignoreDuplicates: this.soAcrescenta });
    if (error) throw traduzir(error);
  }

  async remover(id: string) {
    const { error } = await this.db.from(this.tabela).delete().eq("organizacao_id", this.organizacaoId).eq("id", id);
    if (error) throw traduzir(error);
  }
}

export function criarRepositoriosSupabase(db: SupabaseClient, organizacaoId: string): Repositorios {
  const r = <T extends { id: string }>(t: string, soAcrescenta = false) => new RepositorioSupabase<T>(db, t, organizacaoId, soAcrescenta);
  return { clientes: r("clientes"), locais: r("locais"), projetos: r("projetos"), auditoria: r("auditoria", true), ativos: r("ativos"), cofre: r("cofre"), chamados: r("chamados"), planos: r("planos"), monitores: r("monitores"), catalogo: r("catalogo") };
}

/** Fotos no bucket privado "fotos"; o acesso é conferido pelas políticas do Storage. */
export class ArquivosSupabase implements ArmazenamentoArquivos {
  constructor(private readonly db: SupabaseClient) {}
  private get bucket() {
    return this.db.storage.from("fotos");
  }
  async gravar(caminho: string, bytes: Uint8Array, tipoMime: string) {
    const { error } = await this.bucket.upload(caminho, bytes, { contentType: tipoMime, upsert: true });
    if (error) throw new Error(`fotos: ${error.message}`);
  }
  async ler(caminho: string) {
    const { data, error } = await this.bucket.download(caminho);
    if (error || !data) return undefined;
    return new Uint8Array(await data.arrayBuffer());
  }
  async remover(caminho: string) {
    await this.bucket.remove([caminho]);
  }
}

export function criarAutenticacaoSupabase(db: SupabaseClient): Autenticacao {
  const paraUsuario = (u: { id: string; email?: string } | null | undefined): Usuario | null => (u ? { id: u.id, email: u.email ?? "" } : null);
  return {
    async usuarioAtual() {
      const { data } = await db.auth.getSession();
      return paraUsuario(data.session?.user);
    },
    async entrar(email, senha) {
      const { data, error } = await db.auth.signInWithPassword({ email, password: senha });
      if (error || !data.user) throw new ErroDeDominio("LOGIN_INVALIDO", "E-mail ou senha incorretos.");
      return paraUsuario(data.user)!;
    },
    async sair() {
      await db.auth.signOut();
    },
    async associacoes(): Promise<Associacao[]> {
      const { data: sessao } = await db.auth.getSession();
      const uid = sessao.session?.user.id;
      if (!uid) return [];
      const { data, error } = await db.from("membros").select("organizacao_id, papel, organizacoes(nome)").eq("usuario_id", uid);
      if (error) throw traduzir(error);
      return (data ?? []).map((m) => ({
        organizacaoId: m.organizacao_id as string,
        papel: m.papel as Papel,
        organizacaoNome: (m.organizacoes as unknown as { nome: string } | null)?.nome ?? "Organização",
      }));
    },
    aoMudar(callback) {
      const { data } = db.auth.onAuthStateChange((_e, s) => callback(paraUsuario(s?.user)));
      return () => data.subscription.unsubscribe();
    },
  };
}

/** Leituras que os agentes do Uptime Kuma gravaram (RLS: só a equipe da organização). */
export function criarFonteLeiturasSupabase(db: SupabaseClient, organizacaoId: string): FonteLeituras {
  return {
    async desde(iso) {
      const { data, error } = await db.from("leituras").select("monitor, estado, latencia_ms, quando")
        .eq("organizacao_id", organizacaoId).gte("quando", iso).order("quando").limit(10_000);
      if (error) throw new ErroDeDominio("MONITORAMENTO_FALHOU", "Não foi possível buscar as leituras do monitoramento.");
      return (data ?? []).map((r): Leitura => ({
        chave: r.monitor, estado: r.estado, quando: new Date(r.quando).toISOString(), ...(r.latencia_ms != null ? { latenciaMs: r.latencia_ms } : {}),
      }));
    },
  };
}

export function criarAgentesSupabase(db: SupabaseClient, organizacaoId: string): AgentesMonitoramento {
  const falha = (e: PostgrestError | null) => { if (e) throw new ErroDeDominio("AGENTE_FALHOU", e.code === "42501" ? "Só o admin gerencia agentes." : "Não foi possível falar com a nuvem."); };
  return {
    async listar() {
      const { data, error } = await db.from("agentes").select("id, nome, criado_em, ultimo_uso, revogado").eq("organizacao_id", organizacaoId).order("criado_em");
      falha(error);
      return (data ?? []).map((a): Agente => ({ id: a.id, nome: a.nome, criadoEm: a.criado_em, ...(a.ultimo_uso ? { ultimoUso: a.ultimo_uso } : {}), revogado: a.revogado }));
    },
    async criar(nome) {
      const { data, error } = await db.rpc("criar_agente", { p_org: organizacaoId, p_nome: nome });
      falha(error);
      const r = (data as { id: string; token: string }[])[0];
      return { id: r.id, token: r.token };
    },
    async revogar(id) {
      const { error } = await db.rpc("revogar_agente", { p_id: id });
      falha(error);
    },
  };
}

const falhaPortal = (e: PostgrestError | null) => {
  if (!e) return;
  if (e.code === "54000") throw new ErroDeDominio("PORTAL_LIMITE", e.message);
  if (e.code === "42501") throw new ErroDeDominio("PORTAL_SEM_ACESSO", e.message || "Sem acesso.");
  if (e.code === "P0001" || e.code === "P0002") throw new ErroDeDominio("PORTAL_RECUSADO", e.message);
  throw new ErroDeDominio("PORTAL_FALHOU", "Não foi possível falar com a nuvem. Tente de novo.");
};

export function criarPortalEquipeSupabase(db: SupabaseClient, organizacaoId: string): PortalEquipe {
  return {
    async solicitacoesPendentes() {
      const { data, error } = await db.from("solicitacoes").select("id, cliente_id, local_id, ativo_id, titulo, descricao, urgencia, criada_em")
        .eq("organizacao_id", organizacaoId).is("chamado_id", null).order("criada_em");
      falhaPortal(error);
      return (data ?? []).map((r) => ({ id: r.id, clienteId: r.cliente_id, localId: r.local_id, ...(r.ativo_id ? { ativoId: r.ativo_id } : {}), titulo: r.titulo, descricao: r.descricao, urgencia: r.urgencia, criadaEm: r.criada_em }));
    },
    async marcarConvertida(id, chamadoId) {
      const { error } = await db.from("solicitacoes").update({ chamado_id: chamadoId, convertida_em: new Date().toISOString() }).eq("id", id);
      falhaPortal(error);
    },
    async aceites(projetoId) {
      const { data, error } = await db.from("aceites").select("projeto_id, versao, hash, email, quando").eq("organizacao_id", organizacaoId).eq("projeto_id", projetoId);
      falhaPortal(error);
      return (data ?? []).map((a) => ({ projetoId: a.projeto_id, versao: a.versao, hash: a.hash, email: a.email, quando: a.quando }));
    },
    async convites(clienteId) {
      const { data, error } = await db.from("convites").select("email, criado_em, aceito_em").eq("organizacao_id", organizacaoId).eq("cliente_id", clienteId);
      falhaPortal(error);
      return (data ?? []).map((c) => ({ email: c.email, criadoEm: c.criado_em, ...(c.aceito_em ? { aceitoEm: c.aceito_em } : {}) }));
    },
    async convidar(clienteId, email) {
      falhaPortal((await db.rpc("convidar_cliente", { p_org: organizacaoId, p_cliente: clienteId, p_email: email })).error);
    },
    async revogar(email) {
      falhaPortal((await db.rpc("revogar_acesso_cliente", { p_org: organizacaoId, p_email: email })).error);
    },
  };
}

export function criarPortalClienteSupabase(db: SupabaseClient, organizacaoId: string): PortalCliente {
  return {
    async meu() {
      const { data, error } = await db.rpc("portal_meu", { p_org: organizacaoId });
      falhaPortal(error);
      return data as DadosPortal;
    },
    async solicitar(p) {
      falhaPortal((await db.rpc("portal_solicitar", { p_org: organizacaoId, p_local: p.localId, p_ativo: p.ativoId ?? null, p_titulo: p.titulo, p_descricao: p.descricao, p_urgencia: p.urgencia })).error);
    },
    async aceitar(projetoId, versao, hash) {
      falhaPortal((await db.rpc("portal_aceitar", { p_org: organizacaoId, p_projeto: projetoId, p_versao: versao, p_hash: hash })).error);
    },
  };
}

/** Depois do login: transforma convites do e-mail (confirmado) em acesso ao portal. */
export async function aceitarConvitesSupabase(db: SupabaseClient): Promise<void> {
  await db.rpc("aceitar_convites");
}
