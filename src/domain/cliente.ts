import { normalizarCnpj, validarCnpj } from "./cnpj";
import { exigir, textoPreenchido } from "./erros";

/** Bases legais (LGPD, art. 7º) usadas pela Elitech. */
export type BaseLegal = "execucao_contrato" | "consentimento" | "legitimo_interesse";
export const BASES_LEGAIS: Record<BaseLegal, string> = {
  execucao_contrato: "Execução de contrato ou procedimentos preliminares (art. 7º, V)",
  consentimento: "Consentimento do titular (art. 7º, I)",
  legitimo_interesse: "Legítimo interesse (art. 7º, IX)",
};

export interface RegistroBaseLegal {
  baseLegal: BaseLegal;
  finalidade: string;
  canal: string;
  registradoEm: string;
}

/** Dados públicos da empresa (Receita Federal). Só para cliente pessoa jurídica. */
export interface DadosEmpresa {
  cnpj: string; // normalizado: 14 caracteres, sem pontuação
  razaoSocial: string;
  nomeFantasia: string;
  situacao: string; // ex.: "ATIVA"
  atividadePrincipal: string;
  consultadoEm?: string; // quando veio da Receita; ausente se digitado à mão
}

export type EntradaEmpresa = Pick<DadosEmpresa, "cnpj"> & Partial<Omit<DadosEmpresa, "cnpj">>;

/** Ligação com o cliente correspondente no sistema de orçamentos (troca por arquivo, sem dependência). */
export interface VinculoOrcamento {
  clienteId: string;
  origem: "importado" | "enviado";
  desde: string;
}

/**
 * Minimização: pessoa física fica sem CPF (a plataforma de projetos não precisa dele).
 * Empresa guarda o CNPJ, que é a chave para reconhecer o mesmo cliente no orçamento.
 */
export interface Cliente {
  id: string;
  organizacaoId: string;
  nome: string;
  telefone: string;
  email: string;
  observacoes: string;
  baseLegal: RegistroBaseLegal;
  empresa?: DadosEmpresa;
  vinculoOrcamento?: VinculoOrcamento;
  criadoEm: string;
  atualizadoEm: string;
  anonimizadoEm?: string;
}

export interface DadosCliente {
  nome: string;
  telefone?: string;
  email?: string;
  observacoes?: string;
  baseLegal?: BaseLegal;
  finalidade?: string;
  canal?: string;
  empresa?: EntradaEmpresa;
}

function montarEmpresa(e: EntradaEmpresa, nome: string): DadosEmpresa {
  exigir(validarCnpj(e.cnpj), "CLIENTE_CNPJ", "CNPJ inválido. Confira os números.");
  return {
    cnpj: normalizarCnpj(e.cnpj),
    razaoSocial: e.razaoSocial?.trim() || nome.trim(),
    nomeFantasia: e.nomeFantasia?.trim() ?? "",
    situacao: e.situacao?.trim() ?? "",
    atividadePrincipal: e.atividadePrincipal?.trim() ?? "",
    ...(e.consultadoEm ? { consultadoEm: e.consultadoEm } : {}),
  };
}

export const FINALIDADE_PADRAO =
  "Levantamento técnico, execução, documentação e manutenção de serviços de tecnologia contratados.";

export function criarCliente(dados: DadosCliente, ids: { id: string; organizacaoId: string }, agora: Date): Cliente {
  exigir(textoPreenchido(dados.nome), "CLIENTE_NOME", "Informe o nome do cliente.");
  exigir(dados.baseLegal, "CLIENTE_BASE_LEGAL", "Informe a base legal (LGPD) para tratar os dados deste cliente.");
  const quando = agora.toISOString();
  const empresa = dados.empresa ? montarEmpresa(dados.empresa, dados.nome) : undefined;
  return {
    ...ids,
    ...(empresa ? { empresa } : {}),
    nome: dados.nome.trim(),
    telefone: dados.telefone?.trim() ?? "",
    email: dados.email?.trim() ?? "",
    observacoes: dados.observacoes?.trim() ?? "",
    baseLegal: {
      baseLegal: dados.baseLegal,
      finalidade: dados.finalidade?.trim() || FINALIDADE_PADRAO,
      canal: dados.canal?.trim() || "presencial",
      registradoEm: quando,
    },
    criadoEm: quando,
    atualizadoEm: quando,
  };
}

export type DadosEdicaoCliente = Omit<DadosCliente, "baseLegal" | "empresa"> & {
  /** undefined: mantém; null: deixa de ser empresa. */
  empresa?: EntradaEmpresa | null;
};

export function editarCliente(c: Cliente, dados: DadosEdicaoCliente, agora: Date): Cliente {
  exigir(!c.anonimizadoEm, "CLIENTE_ANONIMIZADO", "Cliente anonimizado não pode ser editado.");
  exigir(textoPreenchido(dados.nome), "CLIENTE_NOME", "Informe o nome do cliente.");
  const { empresa: _antiga, ...resto } = c;
  const empresa = dados.empresa === undefined ? c.empresa : dados.empresa === null ? undefined : montarEmpresa(dados.empresa, dados.nome);
  return {
    ...resto,
    ...(empresa ? { empresa } : {}),
    nome: dados.nome.trim(),
    telefone: dados.telefone?.trim() ?? c.telefone,
    email: dados.email?.trim() ?? c.email,
    observacoes: dados.observacoes?.trim() ?? c.observacoes,
    atualizadoEm: agora.toISOString(),
  };
}

/** Direito de eliminação (art. 18, VI): apaga os dados pessoais e preserva só o vínculo técnico. */
export function anonimizarCliente(c: Cliente, agora: Date): Cliente {
  const quando = agora.toISOString();
  // A empresa sai junto: em MEI e empresário individual, razão social e CNPJ identificam a pessoa.
  const { empresa: _empresa, ...resto } = c;
  return { ...resto, nome: "Titular anonimizado", telefone: "", email: "", observacoes: "", anonimizadoEm: quando, atualizadoEm: quando };
}

export const ehEmpresa = (c: Cliente): c is Cliente & { empresa: DadosEmpresa } => !!c.empresa;

export function vincularAoOrcamento(c: Cliente, clienteId: string, origem: VinculoOrcamento["origem"], agora: Date): Cliente {
  const quando = agora.toISOString();
  return { ...c, vinculoOrcamento: { clienteId, origem, desde: quando }, atualizadoEm: quando };
}
