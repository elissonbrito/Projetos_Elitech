/** Fase da etapa: o levantamento acontece antes do orçamento; a execução, só depois da aprovação. */
export type FaseEtapa = "levantamento" | "execucao";

export interface ModeloEtapa {
  chave: string;
  nome: string;
  fase: FaseEtapa;
  exigeFoto: boolean;
  checklist: { texto: string; obrigatorio: boolean }[];
}

/** "Receita" de etapas de um tipo de serviço (ex.: CFTV). */
export interface ModeloServico {
  id: string;
  frente: string;
  descricao: string;
  etapas: ModeloEtapa[];
}
