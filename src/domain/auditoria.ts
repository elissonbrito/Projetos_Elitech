export type EntidadeAuditada = "cliente" | "local" | "projeto" | "etapa" | "documento" | "organizacao" | "ativo" | "cofre" | "chamado" | "plano" | "monitor" | "catalogo";

/**
 * Trilha de auditoria (só acrescenta).
 * NUNCA inclua dados pessoais: só ações, ids e números de projeto (minimização, LGPD).
 */
export interface EventoAuditoria {
  id: string;
  organizacaoId: string;
  usuarioId: string;
  quando: string;
  acao: string;
  entidade: EntidadeAuditada;
  entidadeId: string;
  detalhe?: string;
}
