import type { Nivel } from "./chamado";

/** O que o cliente vê no portal (o banco já devolve filtrado: sem anotações, fotos, IP/MAC, notas internas, cofre). */
export interface EtapaPortal { frente: string; nome: string; fase: string; status: string; previstaInicio?: string; previstaFim?: string; concluidaEm?: string }
export interface DocumentoPortal {
  versao: number; emitidoEm: string; hash: string; escopo: string; responsavelTecnico?: string | null;
  itens: { tipo: string; descricao: string; fabricante: string; codigo: string; unidade: string; quantidade: number }[];
}
export interface ProjetoPortal {
  id: string; numero: string; titulo: string; status: string;
  etapas: EtapaPortal[]; documentos: DocumentoPortal[]; aprovadaVersao?: number; aceites: { versao: number; quando: string }[];
}
export interface AtivoPortal {
  id: string; codigo: string; nome: string; tipo: string; fabricante: string; modelo: string; numeroSerie: string;
  localId: string; instaladoEm?: string; garantiaAte?: string; status: string;
}
export interface ChamadoPortal {
  id: string; numero: string; titulo: string; tipo: string; status: string; prioridade: string;
  abertoEm: string; resolvidoEm?: string; solucao: string; acompanhamentos: { quando: string; texto: string; tipo: string }[];
}
export interface DadosPortal {
  cliente: { nome: string };
  locais: { id: string; nome: string }[];
  projetos: ProjetoPortal[];
  ativos: AtivoPortal[];
  chamados: ChamadoPortal[];
  monitores: { nome: string; ativoId?: string; estado: string; desde?: string }[];
  solicitacoes: { id: string; titulo: string; criadaEm: string }[];
}

export interface PedidoPortal { localId: string; ativoId?: string; titulo: string; descricao: string; urgencia: Nivel }

/** Pedido do cliente, como a equipe recebe. */
export interface SolicitacaoPortal extends PedidoPortal { id: string; clienteId: string; criadaEm: string }
export interface AceitePortal { projetoId: string; versao: number; hash: string; email: string; quando: string }
export interface ConvitePortal { email: string; criadoEm: string; aceitoEm?: string }

const FINAIS = ["concluida", "nao_se_aplica"];
export const progressoPortal = (etapas: EtapaPortal[]) =>
  etapas.length ? Math.round((etapas.filter((e) => FINAIS.includes(e.status)).length / etapas.length) * 100) : 0;

/** Aceitar só a última versão, enquanto aguarda aprovação, e uma vez. */
export function versaoParaAceite(p: ProjetoPortal): DocumentoPortal | undefined {
  if (!["levantamento", "aguardando_aprovacao"].includes(p.status)) return undefined;
  const ultima = [...p.documentos].sort((a, b) => b.versao - a.versao)[0];
  return ultima && !p.aceites.some((a) => a.versao === ultima.versao) ? ultima : undefined;
}

export const emailValido = (e: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e.trim());
