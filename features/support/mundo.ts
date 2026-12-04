import type { SolicitacaoPortal } from "../../src/domain/portal";
import type { PortalEquipe } from "../../src/application/portas";
import type { Leitura } from "../../src/domain/monitoramento";
import { defineParameterType, setWorldConstructor, World } from "@cucumber/cucumber";
import { MODELOS_PADRAO } from "../../src/data/modelosPadrao";
import { criarServicos, type Servicos } from "../../src/application/servicos";
import { comRegistroDeArquivos, comRegistroDePendencias } from "../../src/application/pendencias";
import { criarSincronizador, type Sincronizador } from "../../src/application/sincronizacao";
import type { Repositorio, Repositorios } from "../../src/application/portas";
import { ArquivosEmMemoria, BancoEmMemoria, criarRepositoriosEmMemoria, pendenciasEmMemoria } from "../../src/infra/repositorioMemoria";
import { ErroDeDominio } from "../../src/domain/erros";
import { criarConsultaCnpjBrasilApi, type RespostaBrasilApi } from "../../src/infra/consultaCnpjBrasilApi";
import type { DadosCnpj } from "../../src/application/portas";
import type { Etapa, Projeto } from "../../src/domain/projeto";

defineParameterType({
  name: "numero",
  regexp: /\d+(?:,\d+)?/,
  transformer: (t: string) => Number(t.replace(",", ".")),
});

/** Faz a "nuvem" recusar gravações quando o cenário pede. */
function comFalhaOpcional(repos: Repositorios, falhando: () => boolean): Repositorios {
  const envolver = <T extends { id: string }>(r: Repositorio<T>): Repositorio<T> => ({
    obter: (id) => r.obter(id),
    listar: () => r.listar(),
    salvar: async (e) => {
      if (falhando()) throw new Error("503: serviço indisponível");
      return r.salvar(e);
    },
    remover: (id) => r.remover(id),
  });
  return { clientes: envolver(repos.clientes), locais: envolver(repos.locais), projetos: envolver(repos.projetos), auditoria: envolver(repos.auditoria), ativos: envolver(repos.ativos), cofre: envolver(repos.cofre), chamados: envolver(repos.chamados), planos: envolver(repos.planos), monitores: envolver(repos.monitores), catalogo: envolver(repos.catalogo) };
}

export class Mundo extends World {
  instante = Date.parse("2026-12-02T12:00:00Z");
  /** Cada leitura do relógio avança 1 s: a ordem das alterações fica clara na mescla offline. */
  relogio = () => new Date((this.instante += 1000));
  private contador = 0;
  gerarId = () => `id-${++this.contador}`;

  bancoLocal = new BancoEmMemoria();
  bancoRemoto = new BancoEmMemoria();
  arquivosLocais = new ArquivosEmMemoria();
  arquivosRemotos = new ArquivosEmMemoria();

  organizacoes = new Map<string, string>([["Elitech", "org-elitech"]]);
  organizacaoId = "org-elitech";
  sincronizacaoLigada = false;
  online = true;
  nuvemFalhando = false;

  servicos!: Servicos;
  sincronizador?: Sincronizador;

  clientes = new Map<string, string>();
  locais = new Map<string, string>();
  ultimoClienteId = "";
  ultimoLocalId = "";
  projetoId = "";
  erro: ErroDeDominio | undefined;
  avisos: string[] = [];
  saida = "";
  rotulos = new Map<string, string>();
  /** Portal falso (o que o banco faria). */
  portalFalso = {
    solicitacoes: [] as (SolicitacaoPortal & { chamadoId?: string })[],
    convites: [] as { clienteId: string; email: string }[],
    falharAoMarcar: false,
  };
  private portal: PortalEquipe = {
    solicitacoesPendentes: async () => this.portalFalso.solicitacoes.filter((s) => !s.chamadoId).map(({ chamadoId: _c, ...s }) => s),
    marcarConvertida: async (id, chamadoId) => {
      if (this.portalFalso.falharAoMarcar) throw new Error("rede caiu");
      this.portalFalso.solicitacoes.find((s) => s.id === id)!.chamadoId = chamadoId;
    },
    aceites: async () => [],
    convites: async (clienteId) => this.portalFalso.convites.filter((c) => c.clienteId === clienteId).map((c) => ({ email: c.email, criadoEm: "" })),
    convidar: async (clienteId, email) => { this.portalFalso.convites.push({ clienteId, email }); },
    revogar: async (email) => { this.portalFalso.convites = this.portalFalso.convites.filter((c) => c.email !== email); },
  };
  /** Leituras que o "agente" mandou para a nuvem falsa. */
  leiturasNaNuvem: Leitura[] = [];
  private fonteLeituras = { desde: async (iso: string) => this.leiturasNaNuvem.filter((l) => l.quando >= iso) };
  /** Acesso direto ao "banco" do aparelho (para simular adulteração e conferir o que foi gravado). */
  get repos(): Repositorios { return criarRepositoriosEmMemoria(this.bancoLocal, this.organizacaoId); }

  /** "Receita" falsa: respostas por CNPJ (só dígitos/letras); conta as consultas feitas. */
  receita = new Map<string, RespostaBrasilApi>();
  receitaForaDoAr = false;
  consultasFeitas = 0;
  ultimaConsulta?: DadosCnpj;
  backupOrcamento = "";
  resumoImportacao?: { novos: number; vinculados: number; ignorados: number };

  private buscarNaReceita: typeof fetch = async (entrada) => {
    this.consultasFeitas++;
    if (this.receitaForaDoAr) throw new TypeError("Failed to fetch");
    const cnpj = String(entrada).split("/").pop()!;
    const r = this.receita.get(cnpj);
    return r ? new Response(JSON.stringify(r), { status: 200 }) : new Response("{}", { status: 404 });
  };
  private consultaCnpj = criarConsultaCnpjBrasilApi((...a) => this.buscarNaReceita(...a));

  constructor(opcoes: ConstructorParameters<typeof World>[0]) {
    super(opcoes);
    this.montar();
  }

  /** (Re)cria os serviços para a organização atual, com ou sem sincronização com a nuvem. */
  montar(): void {
    const contexto = { organizacaoId: this.organizacaoId, usuarioId: "tecnico-1" };
    const local = criarRepositoriosEmMemoria(this.bancoLocal, this.organizacaoId);
    if (!this.sincronizacaoLigada) {
      this.servicos = criarServicos({ repos: local, arquivos: this.arquivosLocais, modelos: MODELOS_PADRAO, contexto, relogio: this.relogio, gerarId: this.gerarId, consultaCnpj: this.consultaCnpj, fonteLeituras: this.fonteLeituras, portal: this.portal });
      this.sincronizador = undefined;
      return;
    }
    const pendencias = pendenciasEmMemoria(this.bancoLocal, this.organizacaoId);
    this.servicos = criarServicos({
      repos: comRegistroDePendencias(local, pendencias, this.relogio),
      arquivos: comRegistroDeArquivos(this.arquivosLocais, pendencias, this.relogio),
      modelos: MODELOS_PADRAO,
      contexto,
      relogio: this.relogio,
      gerarId: this.gerarId,
      consultaCnpj: this.consultaCnpj, fonteLeituras: this.fonteLeituras, portal: this.portal,
    });
    this.sincronizador = criarSincronizador({
      local,
      remoto: this.repositoriosRemotos(),
      pendencias,
      arquivosLocais: this.arquivosLocais,
      arquivosRemotos: this.arquivosRemotos,
      online: () => this.online,
    });
  }

  repositoriosRemotos(): Repositorios {
    return comFalhaOpcional(criarRepositoriosEmMemoria(this.bancoRemoto, this.organizacaoId), () => this.nuvemFalhando);
  }

  entrarNaOrganizacao(nome: string): void {
    if (!this.organizacoes.has(nome)) this.organizacoes.set(nome, `org-${this.organizacoes.size + 1}`);
    this.organizacaoId = this.organizacoes.get(nome)!;
    this.montar();
  }

  async tentar(acao: () => Promise<unknown>): Promise<void> {
    this.erro = undefined;
    try {
      await acao();
    } catch (e) {
      if (e instanceof ErroDeDominio) this.erro = e;
      else throw e;
    }
  }

  projeto(): Promise<Projeto> {
    return this.servicos.projetos.obter(this.projetoId);
  }

  async etapa(nome: string, projeto?: Projeto): Promise<Etapa> {
    const p = projeto ?? (await this.projeto());
    const e = p.etapas.find((x) => x.nome === nome);
    if (!e) throw new Error(`Etapa "${nome}" não existe. Há: ${p.etapas.map((x) => x.nome).join(", ")}`);
    return e;
  }

  fotoDeTeste(): Uint8Array {
    const bytes = new Uint8Array(256);
    bytes.set([0xff, 0xd8, 0xff, 0xe0]);
    for (let i = 4; i < bytes.length; i++) bytes[i] = (i * 31 + this.contador) % 256;
    return bytes;
  }
}

setWorldConstructor(Mundo);
