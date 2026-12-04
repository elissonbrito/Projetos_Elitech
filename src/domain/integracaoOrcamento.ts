import { BASES_LEGAIS, type BaseLegal, type Cliente } from "./cliente";
import { formatarCnpj, normalizarCnpj, validarCnpj } from "./cnpj";
import { ErroDeDominio } from "./erros";

/**
 * Troca de clientes com o sistema de orçamentos por ARQUIVO, no formato de backup dele
 * ({ versao: 1, dados: { "elitech:clientes": "<json>" } }). Nenhum sistema chama o outro:
 * o orçamento continua usando o próprio "Restaurar backup", que só acrescenta ou atualiza pelo id.
 */
export const CHAVE_CLIENTES_ORCAMENTO = "elitech:clientes";

/** Forma do cliente no sistema de orçamentos (somente leitura deste lado). */
export interface ClienteOrcamento {
  id: string;
  tipo: "PF" | "PJ";
  nome: string;
  documento: string;
  email: string;
  telefone: string;
  endereco: string;
  observacoes: string;
  consentimento: { baseLegal: string; finalidade: string; registradoEm: string; canal: string };
  criadoEm: string;
  anonimizadoEm?: string;
}

/** Finalidade com que o orçamento usa o cadastro (texto do próprio sistema de orçamentos). */
export const FINALIDADE_ORCAMENTO =
  "Elaboração de orçamentos, execução e cobrança de serviços de tecnologia e segurança contratados.";

const invalido = () =>
  new ErroDeDominio("BACKUP_ORCAMENTO_INVALIDO", "Este arquivo não é um backup do sistema de orçamentos (ou não tem clientes).");

const texto = (v: unknown) => (typeof v === "string" ? v : "");

export function lerBackupOrcamento(json: string): ClienteOrcamento[] {
  let bruto: unknown;
  try {
    const raiz = JSON.parse(json) as { dados?: Record<string, unknown> };
    bruto = raiz?.dados?.[CHAVE_CLIENTES_ORCAMENTO];
    if (typeof bruto === "string") bruto = JSON.parse(bruto);
  } catch {
    throw invalido();
  }
  if (!Array.isArray(bruto)) throw invalido();
  return bruto
    .filter((c): c is Record<string, unknown> => !!c && typeof c === "object" && typeof c.id === "string" && typeof c.nome === "string")
    .map((c) => {
      const cons = (c.consentimento ?? {}) as Record<string, unknown>;
      return {
        id: c.id as string,
        tipo: c.tipo === "PJ" ? "PJ" : "PF",
        nome: texto(c.nome),
        documento: texto(c.documento),
        email: texto(c.email),
        telefone: texto(c.telefone),
        endereco: texto(c.endereco),
        observacoes: texto(c.observacoes),
        consentimento: { baseLegal: texto(cons.baseLegal), finalidade: texto(cons.finalidade), registradoEm: texto(cons.registradoEm), canal: texto(cons.canal) },
        criadoEm: texto(c.criadoEm),
        ...(c.anonimizadoEm ? { anonimizadoEm: texto(c.anonimizadoEm) } : {}),
      };
    });
}

export const baseLegalValida = (b: string): BaseLegal => (b in BASES_LEGAIS ? (b as BaseLegal) : "execucao_contrato");

/** CNPJ do cliente do orçamento, se for empresa com documento válido. */
export const cnpjDoOrcamento = (c: ClienteOrcamento): string | undefined =>
  c.tipo === "PJ" && validarCnpj(c.documento) ? normalizarCnpj(c.documento) : undefined;

/** Cliente dos projetos no formato do orçamento. Pessoa física vai sem CPF (o orçamento pede quando precisar do contrato). */
export function clienteParaOrcamento(c: Cliente, endereco: string): ClienteOrcamento {
  return {
    id: c.id,
    tipo: c.empresa ? "PJ" : "PF",
    nome: c.empresa?.razaoSocial || c.nome,
    documento: c.empresa ? formatarCnpj(c.empresa.cnpj) : "",
    email: c.email,
    telefone: c.telefone,
    endereco,
    observacoes: "",
    consentimento: { baseLegal: c.baseLegal.baseLegal, finalidade: FINALIDADE_ORCAMENTO, registradoEm: c.baseLegal.registradoEm, canal: c.baseLegal.canal },
    criadoEm: c.criadoEm,
  };
}

export function backupDeClientesParaOrcamento(clientes: ClienteOrcamento[], agora: Date): string {
  return JSON.stringify(
    { versao: 1, geradoEm: agora.toISOString(), origem: "elitech-projetos", dados: { [CHAVE_CLIENTES_ORCAMENTO]: JSON.stringify(clientes) } },
    null,
    2,
  );
}
