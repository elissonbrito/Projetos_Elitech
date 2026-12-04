import type { Ativo } from "../domain/ativo";
import type { ItemCatalogoImportado } from "../domain/catalogo";
import type { RegistroCofre } from "../domain/cofre";
import type { Chamado, PlanoManutencao } from "../domain/chamado";
import type { Leitura, Monitor } from "../domain/monitoramento";
import type { AceitePortal, ConvitePortal, DadosPortal, PedidoPortal, SolicitacaoPortal } from "../domain/portal";
import type { Cliente } from "../domain/cliente";
import type { Local } from "../domain/local";
import type { ModeloServico } from "../domain/modeloEtapas";
import type { Projeto } from "../domain/projeto";
import type { EventoAuditoria } from "../domain/auditoria";

/** Porta de persistência. Cada implementação já devolve só os dados da organização atual. */
export interface Repositorio<T extends { id: string }> {
  obter(id: string): Promise<T | undefined>;
  listar(): Promise<T[]>;
  salvar(entidade: T): Promise<void>;
  remover(id: string): Promise<void>;
}

export interface Repositorios {
  clientes: Repositorio<Cliente>;
  locais: Repositorio<Local>;
  projetos: Repositorio<Projeto>;
  auditoria: Repositorio<EventoAuditoria>;
  ativos: Repositorio<Ativo>;
  cofre: Repositorio<RegistroCofre>;
  chamados: Repositorio<Chamado>;
  planos: Repositorio<PlanoManutencao>;
  monitores: Repositorio<Monitor>;
  /** Modelos importados da biblioteca do NetBox (fase 10). */
  catalogo: Repositorio<ItemCatalogoImportado>;
}

export type NomeColecao = keyof Repositorios;
export const COLECOES: NomeColecao[] = ["clientes", "locais", "projetos", "ativos", "cofre", "chamados", "planos", "monitores", "catalogo", "auditoria"];

/** Arquivos binários (fotos). No aparelho: IndexedDB. Na nuvem: Storage privado. */
export interface ArmazenamentoArquivos {
  gravar(caminho: string, bytes: Uint8Array, tipoMime: string): Promise<void>;
  ler(caminho: string): Promise<Uint8Array | undefined>;
  remover(caminho: string): Promise<void>;
}

/** Quem está usando e em qual organização (multiempresa). */
export interface Contexto {
  organizacaoId: string;
  usuarioId: string;
}

/** Dados abertos de uma empresa, já formatados. */
export interface DadosCnpj {
  cnpj: string;
  razaoSocial: string;
  nomeFantasia: string;
  situacao: string;
  ativa: boolean;
  endereco: string;
  cidadeUf: string;
  telefone: string;
  email: string;
  atividadePrincipal: string;
}

export interface ConsultaCnpj {
  consultar(cnpj: string): Promise<DadosCnpj>;
}

/** Leituras que o agente do Uptime Kuma mandou para a nuvem (só leitura para o app). */
export interface FonteLeituras {
  desde(iso: string): Promise<Leitura[]>;
}

/** Agentes de monitoramento (só na nuvem; o token aparece uma vez e o banco guarda só o hash). */
export interface Agente { id: string; nome: string; criadoEm: string; ultimoUso?: string; revogado: boolean }
export interface AgentesMonitoramento {
  listar(): Promise<Agente[]>;
  criar(nome: string): Promise<{ id: string; token: string }>;
  revogar(id: string): Promise<void>;
}

/** Lado da equipe: pedidos e aceites que chegam do portal, e convites. */
export interface PortalEquipe {
  solicitacoesPendentes(): Promise<SolicitacaoPortal[]>;
  marcarConvertida(id: string, chamadoId: string): Promise<void>;
  aceites(projetoId: string): Promise<AceitePortal[]>;
  convites(clienteId: string): Promise<ConvitePortal[]>;
  convidar(clienteId: string, email: string): Promise<void>;
  revogar(email: string): Promise<void>;
}

/** Lado do cliente (só com nuvem). */
export interface PortalCliente {
  meu(): Promise<DadosPortal>;
  solicitar(p: PedidoPortal): Promise<void>;
  aceitar(projetoId: string, versao: number, hash: string): Promise<void>;
}

export interface Dependencias {
  portal?: PortalEquipe;
  /** Opcionais: só existem com a nuvem ligada. */
  fonteLeituras?: FonteLeituras;
  agentes?: AgentesMonitoramento;
  /** Opcional: sem ela, o cadastro de empresa é só manual. */
  consultaCnpj?: ConsultaCnpj;
  repos: Repositorios;
  arquivos: ArmazenamentoArquivos;
  modelos: ModeloServico[];
  contexto: Contexto;
  relogio: () => Date;
  gerarId: () => string;
}

/** Alteração feita no aparelho que ainda precisa ir para a nuvem. */
export interface Pendencia {
  id: string;
  tipo: "salvar" | "remover" | "foto" | "remover_arquivo";
  colecao: NomeColecao;
  entidadeId: string;
  /** Só para fotos. */
  caminho?: string;
  fotoId?: string;
  tipoMime?: string;
  criadaEm: string;
  tentativas: number;
  ultimoErro?: string;
}

export type Papel = "admin" | "tecnico" | "cliente";

export interface Usuario {
  id: string;
  email: string;
}

export interface Associacao {
  organizacaoId: string;
  organizacaoNome: string;
  papel: Papel;
}

export interface Autenticacao {
  usuarioAtual(): Promise<Usuario | null>;
  entrar(email: string, senha: string): Promise<Usuario>;
  sair(): Promise<void>;
  associacoes(): Promise<Associacao[]>;
  aoMudar(callback: (usuario: Usuario | null) => void): () => void;
}
