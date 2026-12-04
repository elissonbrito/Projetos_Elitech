import { ErroDeDominio, exigir, textoPreenchido } from "./erros";
import { LIMITE_RESPONSAVEL_TECNICO } from "./normas";
import { limparRede, validarRedes } from "./redes";
import { MAX_RACKS, validarRack } from "./rack";
import { CALCULADORAS, calcular, type Linha, type TipoCalculo } from "./calculos";
import { ehSha256 } from "./integridade";
import type { FaseEtapa, ModeloServico } from "./modeloEtapas";

export type StatusProjeto =
  | "levantamento"
  | "aguardando_aprovacao"
  | "aprovado"
  | "em_execucao"
  | "pausado"
  | "concluido"
  | "recusado"
  | "cancelado";

export const NOMES_STATUS_PROJETO: Record<StatusProjeto, string> = {
  levantamento: "Levantamento",
  aguardando_aprovacao: "Aguardando aprovação",
  aprovado: "Aprovado",
  em_execucao: "Em execução",
  pausado: "Pausado",
  concluido: "Concluído",
  recusado: "Recusado",
  cancelado: "Cancelado",
};

export type StatusEtapa = "pendente" | "em_andamento" | "bloqueada" | "concluida" | "nao_se_aplica";

export const NOMES_STATUS_ETAPA: Record<StatusEtapa, string> = {
  pendente: "Pendente",
  em_andamento: "Em andamento",
  bloqueada: "Bloqueada",
  concluida: "Concluída",
  nao_se_aplica: "Não se aplica",
};

export interface ItemChecklist {
  id: string;
  texto: string;
  obrigatorio: boolean;
  feito: boolean;
  feitoEm?: string;
}

/** Só metadados: o arquivo fica no armazenamento de arquivos (aparelho e nuvem). */
export interface FotoEtapa {
  id: string;
  legenda: string;
  tiradaEm: string;
  bytes: number;
  sha256: string;
  tipoMime: string;
  enviada: boolean;
}

export interface Etapa {
  id: string;
  servicoId: string;
  frente: string;
  modeloChave: string;
  nome: string;
  fase: FaseEtapa;
  ordem: number;
  exigeFoto: boolean;
  status: StatusEtapa;
  previstaInicio?: string;
  previstaFim?: string;
  iniciadaEm?: string;
  concluidaEm?: string;
  /** Motivo do bloqueio ou justificativa do "não se aplica". */
  motivo?: string;
  checklist: ItemChecklist[];
  fotos: FotoEtapa[];
  observacoes: string;
  atualizadaEm: string;
}

export type TipoItem = "equipamento" | "material" | "servico";
export const NOMES_TIPO_ITEM: Record<TipoItem, string> = { equipamento: "Equipamento", material: "Material", servico: "Serviço" };
export type OrigemItem = "manual" | "calculadora" | "diagrama";

/** O que o projeto precisa. Sem preço: preço é assunto do orçamento. */
export interface ItemNecessario {
  id: string;
  tipo: TipoItem;
  descricao: string;
  unidade: string;
  quantidade: number;
  fabricante: string;
  codigo: string;
  origem: OrigemItem;
  /** Identifica o item dentro da calculadora/diagrama que o gerou, para recalcular sem duplicar. */
  chaveOrigem?: string;
  observacao: string;
}

/** Versão congelada do levantamento que serviu de base para um orçamento. */
export interface DocumentoEmitido {
  versao: number;
  emitidoEm: string;
  escopo: string;
  itens: ItemNecessario[];
  hash: string;
  /** Nome e registro (CREA/CFT) de quem responde tecnicamente por esta versão. Fora do código de integridade. */
  responsavelTecnico?: string;
  /**
   * Retrato técnico do momento da emissão (vai na proposta): resultado de cada calculadora aplicada e o diagrama.
   * Fica congelado na versão; mudar a calculadora ou o desenho depois não altera versões já emitidas.
   */
  dimensionamento?: { nome: string; linhas: Linha[] }[];
  diagrama?: import("./diagrama").Diagrama;
  racks?: import("./rack").Rack[];
}

export interface Aprovacao {
  registradaEm: string;
  referenciaOrcamento: string;
  versaoDocumento: number;
  observacao: string;
}

export interface Projeto {
  id: string;
  organizacaoId: string;
  numero: string;
  clienteId: string;
  localId: string;
  titulo: string;
  servicos: string[];
  escopo: string;
  status: StatusProjeto;
  motivoStatus?: string;
  responsavelId?: string;
  /** Responsável técnico para a próxima versão da proposta (nome e registro CREA/CFT). */
  responsavelTecnico?: string;
  previsaoInicio?: string;
  previsaoEntrega?: string;
  iniciadoEm?: string;
  concluidoEm?: string;
  etapas: Etapa[];
  itens: ItemNecessario[];
  documentos: DocumentoEmitido[];
  /** Última entrada de cada calculadora (para reabrir e refazer). */
  calculos?: Record<string, { entrada: unknown; em: string }>;
  /** Topologia (fase 3). Pode mudar a qualquer momento; só os itens gerados travam após a aprovação. */
  diagrama?: import("./diagrama").Diagrama;
  /** Plantas do local com pontos marcados (fase 4). As imagens ficam no armazenamento de arquivos. */
  plantas?: import("./planta").Planta[];
  /** Racks do projeto (fase 11). */
  racks?: import("./rack").Rack[];
  /** Plano de endereçamento IP/VLAN (fase 10). */
  redes?: import("./redes").RedeIp[];
  aprovacao?: Aprovacao;
  criadoEm: string;
  atualizadoEm: string;
}

type GeradorId = () => string;

// ---------- criação ----------

export function etapasDosModelos(modelos: ModeloServico[], novoId: GeradorId, agora: Date): Etapa[] {
  const quando = agora.toISOString();
  return modelos.flatMap((m) =>
    m.etapas.map((e, i) => ({
      id: novoId(),
      servicoId: m.id,
      frente: m.frente,
      modeloChave: e.chave,
      nome: e.nome,
      fase: e.fase,
      ordem: i + 1,
      exigeFoto: e.exigeFoto,
      status: "pendente" as const,
      checklist: e.checklist.map((c) => ({ id: novoId(), texto: c.texto, obrigatorio: c.obrigatorio, feito: false })),
      fotos: [],
      observacoes: "",
      atualizadaEm: quando,
    })),
  );
}

export interface DadosNovoProjeto {
  id: string;
  organizacaoId: string;
  numero: string;
  clienteId: string;
  localId: string;
  titulo: string;
  modelos: ModeloServico[];
  escopo?: string;
  responsavelId?: string;
}

export function criarProjeto(d: DadosNovoProjeto, novoId: GeradorId, agora: Date): Projeto {
  exigir(textoPreenchido(d.titulo), "PROJETO_TITULO", "Dê um título ao projeto.");
  exigir(d.modelos.length > 0, "PROJETO_SEM_SERVICO", "Escolha ao menos um tipo de serviço.");
  const quando = agora.toISOString();
  return {
    id: d.id,
    organizacaoId: d.organizacaoId,
    numero: d.numero,
    clienteId: d.clienteId,
    localId: d.localId,
    titulo: d.titulo.trim(),
    servicos: d.modelos.map((m) => m.id),
    escopo: d.escopo?.trim() ?? "",
    status: "levantamento",
    responsavelId: d.responsavelId,
    etapas: etapasDosModelos(d.modelos, novoId, agora),
    itens: [],
    documentos: [],
    criadoEm: quando,
    atualizadoEm: quando,
  };
}

export function proximoNumero(ano: number, numerosExistentes: string[]): string {
  const prefixo = `PRJ-${ano}-`;
  const maior = numerosExistentes
    .filter((n) => n.startsWith(prefixo))
    .map((n) => Number(n.slice(prefixo.length)))
    .filter(Number.isFinite)
    .reduce((a, b) => Math.max(a, b), 0);
  return `${prefixo}${String(maior + 1).padStart(4, "0")}`;
}

// ---------- guardas ----------

const SOMENTE_LEITURA: StatusProjeto[] = ["concluido", "cancelado"];
const ITENS_EDITAVEIS: StatusProjeto[] = ["levantamento", "aguardando_aprovacao", "recusado"];

export const somenteLeitura = (p: Projeto) => SOMENTE_LEITURA.includes(p.status);

function garantirEditavel(p: Projeto): void {
  if (somenteLeitura(p))
    throw new ErroDeDominio("PROJETO_SOMENTE_LEITURA", `Projeto ${NOMES_STATUS_PROJETO[p.status].toLowerCase()} não pode ser alterado. Reabra-o primeiro.`);
}

function garantirItensEditaveis(p: Projeto): void {
  garantirEditavel(p);
  if (!ITENS_EDITAVEIS.includes(p.status))
    throw new ErroDeDominio("ITENS_BLOQUEADOS", "Os itens foram aprovados pelo cliente e não podem mais mudar neste projeto.");
}

const tocar = (p: Projeto, agora: Date, mudancas: Partial<Projeto>): Projeto => ({
  ...p,
  ...mudancas,
  atualizadoEm: agora.toISOString(),
});

const dataValida = (d: string | undefined) => d === undefined || (/^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)));

function validarPeriodo(inicio: string | undefined, fim: string | undefined): void {
  exigir(dataValida(inicio) && dataValida(fim), "DATA_INVALIDA", "Use datas no formato AAAA-MM-DD.");
  if (inicio && fim && fim < inicio)
    throw new ErroDeDominio("PREVISAO_INVALIDA", "O fim previsto não pode ser antes do início.");
}

// ---------- dados gerais ----------

export function definirPrevisao(p: Projeto, inicio: string | undefined, entrega: string | undefined, agora: Date): Projeto {
  garantirEditavel(p);
  validarPeriodo(inicio, entrega);
  return tocar(p, agora, { previsaoInicio: inicio, previsaoEntrega: entrega });
}

export function definirEscopo(p: Projeto, escopo: string, agora: Date): Projeto {
  garantirItensEditaveis(p);
  return tocar(p, agora, { escopo: escopo.trim() });
}

export function definirResponsavelTecnico(p: Projeto, texto: string, agora: Date): Projeto {
  garantirItensEditaveis(p);
  const valor = texto.trim();
  exigir(valor.length <= LIMITE_RESPONSAVEL_TECNICO, "RESPONSAVEL_TECNICO", `Use até ${LIMITE_RESPONSAVEL_TECNICO} caracteres.`);
  return tocar(p, agora, { responsavelTecnico: valor || undefined });
}

export function renomear(p: Projeto, titulo: string, agora: Date): Projeto {
  garantirEditavel(p);
  exigir(textoPreenchido(titulo), "PROJETO_TITULO", "Dê um título ao projeto.");
  return tocar(p, agora, { titulo: titulo.trim() });
}

// ---------- itens necessários ----------

export interface DadosItem {
  tipo: TipoItem;
  descricao: string;
  unidade: string;
  quantidade: number;
  fabricante?: string;
  codigo?: string;
  observacao?: string;
}

function validarItem(d: DadosItem): void {
  exigir(d.tipo in NOMES_TIPO_ITEM, "ITEM_TIPO", "Tipo de item inválido.");
  exigir(textoPreenchido(d.descricao), "ITEM_SEM_DESCRICAO", "Descreva o item.");
  exigir(textoPreenchido(d.unidade), "ITEM_SEM_UNIDADE", "Informe a unidade (un, m, h…).");
  exigir(Number.isFinite(d.quantidade) && d.quantidade > 0, "QUANTIDADE_INVALIDA", "A quantidade deve ser maior que zero.");
}

const montarItem = (id: string, d: DadosItem, origem: OrigemItem, chaveOrigem?: string): ItemNecessario => ({
  id,
  tipo: d.tipo,
  descricao: d.descricao.trim(),
  unidade: d.unidade.trim(),
  quantidade: d.quantidade,
  fabricante: d.fabricante?.trim() ?? "",
  codigo: d.codigo?.trim() ?? "",
  origem,
  ...(chaveOrigem ? { chaveOrigem } : {}),
  observacao: d.observacao?.trim() ?? "",
});

export function incluirItem(p: Projeto, d: DadosItem, id: string, agora: Date): Projeto {
  garantirItensEditaveis(p);
  validarItem(d);
  return tocar(p, agora, { itens: [...p.itens, montarItem(id, d, "manual")] });
}

function obterItem(p: Projeto, itemId: string): ItemNecessario {
  const item = p.itens.find((i) => i.id === itemId);
  if (!item) throw new ErroDeDominio("ITEM_NAO_ENCONTRADO", "Item não encontrado no projeto.");
  return item;
}

/** Alterar à mão um item calculado o torna manual: a calculadora não o sobrescreve mais. */
export function editarItem(p: Projeto, itemId: string, mudancas: Partial<DadosItem>, agora: Date): Projeto {
  garantirItensEditaveis(p);
  const atual = obterItem(p, itemId);
  const dados: DadosItem = { ...atual, ...mudancas };
  validarItem(dados);
  const editado = montarItem(atual.id, dados, "manual", atual.chaveOrigem);
  return tocar(p, agora, { itens: p.itens.map((i) => (i.id === itemId ? editado : i)) });
}

export function removerItem(p: Projeto, itemId: string, agora: Date): Projeto {
  garantirItensEditaveis(p);
  obterItem(p, itemId);
  return tocar(p, agora, { itens: p.itens.filter((i) => i.id !== itemId) });
}

export interface ItemCalculado extends DadosItem {
  chave: string;
}

/**
 * Substitui os itens gerados por uma origem (calculadora/diagrama) pelos novos valores.
 * Itens manuais, inclusive os que eram calculados e foram ajustados à mão, são preservados.
 */
export function aplicarItensCalculados(
  p: Projeto,
  origem: Exclude<OrigemItem, "manual">,
  calculados: ItemCalculado[],
  novoId: GeradorId,
  agora: Date,
  /** Só substitui itens cuja chave começa com este prefixo (ex.: "cftv:"); vazio = todos da origem. */
  prefixo = "",
): Projeto {
  garantirItensEditaveis(p);
  calculados.forEach(validarItem);
  const daOrigem = (i: ItemNecessario) => i.origem === origem && (i.chaveOrigem ?? "").startsWith(prefixo);
  const travadas = new Set(p.itens.filter((i) => i.origem === "manual" && i.chaveOrigem).map((i) => i.chaveOrigem));
  const anteriores = new Map(p.itens.filter(daOrigem).map((i) => [i.chaveOrigem, i]));
  const outros = p.itens.filter((i) => !daOrigem(i));
  const novos = calculados
    .filter((c) => !travadas.has(c.chave))
    .map((c) => montarItem(anteriores.get(c.chave)?.id ?? novoId(), c, origem, c.chave));
  return tocar(p, agora, { itens: [...outros, ...novos] });
}

// ---------- documento para orçamento ----------

/** O que o código de integridade protege: o escopo e os itens como foram enviados. */
export const conteudoDoDocumento = (numero: string, escopo: string, itens: ItemNecessario[]) =>
  JSON.stringify({
    projeto: numero,
    escopo,
    itens: itens.map(({ tipo, descricao, unidade, quantidade, fabricante, codigo, origem, observacao }) => ({
      tipo, descricao, unidade, quantidade, fabricante, codigo, origem, observacao,
    })),
  });

export function validarParaEmissao(p: Projeto): void {
  garantirItensEditaveis(p);
  exigir(textoPreenchido(p.escopo), "DOCUMENTO_SEM_ESCOPO", "Descreva o escopo antes de gerar o documento.");
  exigir(p.itens.length > 0, "DOCUMENTO_SEM_ITENS", "Inclua ao menos um item antes de gerar o documento.");
}

/** Congela uma nova versão do levantamento. O hash vem de `conteudoDoDocumento` (calculado fora, é assíncrono). */
export function emitirDocumento(p: Projeto, hash: string, agora: Date): Projeto {
  validarParaEmissao(p);
  exigir(ehSha256(hash), "DOCUMENTO_HASH", "Código de integridade inválido.");
  const versao = p.documentos.reduce((m, d) => Math.max(m, d.versao), 0) + 1;
  const documento: DocumentoEmitido = {
    versao,
    emitidoEm: agora.toISOString(),
    escopo: p.escopo,
    itens: structuredClone(p.itens),
    hash,
    ...(p.responsavelTecnico ? { responsavelTecnico: p.responsavelTecnico } : {}),
    ...retratoTecnico(p),
  };
  return tocar(p, agora, { documentos: [...p.documentos, documento], status: "aguardando_aprovacao", motivoStatus: undefined });
}

/** Resultado das calculadoras aplicadas (recalculado da entrada guardada) e cópia do diagrama. */
function retratoTecnico(p: Projeto): Pick<DocumentoEmitido, "dimensionamento" | "diagrama" | "racks"> {
  const dimensionamento: { nome: string; linhas: Linha[] }[] = [];
  for (const [tipo, { entrada }] of Object.entries(p.calculos ?? {})) {
    if (!(tipo in CALCULADORAS)) continue;
    try {
      dimensionamento.push({ nome: CALCULADORAS[tipo as TipoCalculo].nome, linhas: calcular(tipo as TipoCalculo, entrada).linhas });
    } catch {
      // entrada antiga que não passa mais na validação: fica de fora do retrato
    }
  }
  return {
    ...(dimensionamento.length ? { dimensionamento } : {}),
    ...(p.diagrama?.nos.length ? { diagrama: structuredClone(p.diagrama) } : {}),
    ...(p.racks?.some((r) => r.itens.length) ? { racks: structuredClone(p.racks.filter((r) => r.itens.length)) } : {}),
  };
}

export const documentoDaVersao = (p: Projeto, versao: number) => p.documentos.find((d) => d.versao === versao);

// ---------- ciclo de vida ----------

const TRANSICOES: Record<StatusProjeto, StatusProjeto[]> = {
  levantamento: ["aguardando_aprovacao", "cancelado"],
  aguardando_aprovacao: ["aprovado", "recusado", "levantamento", "cancelado"],
  recusado: ["levantamento", "cancelado"],
  aprovado: ["em_execucao", "cancelado"],
  em_execucao: ["pausado", "concluido", "cancelado"],
  pausado: ["em_execucao", "cancelado"],
  concluido: ["em_execucao"],
  cancelado: ["levantamento"],
};

function mudarStatus(p: Projeto, novo: StatusProjeto, agora: Date, extra: Partial<Projeto> = {}): Projeto {
  if (!TRANSICOES[p.status].includes(novo))
    throw new ErroDeDominio(
      "TRANSICAO_INVALIDA",
      `Não é possível passar de "${NOMES_STATUS_PROJETO[p.status]}" para "${NOMES_STATUS_PROJETO[novo]}".`,
    );
  return tocar(p, agora, { motivoStatus: undefined, ...extra, status: novo });
}

export function registrarAprovacao(
  p: Projeto,
  d: { referenciaOrcamento: string; versaoDocumento: number; observacao?: string },
  agora: Date,
): Projeto {
  exigir(p.status === "aguardando_aprovacao", "TRANSICAO_INVALIDA", "Gere o documento para orçamento antes de registrar a aprovação.");
  exigir(textoPreenchido(d.referenciaOrcamento), "APROVACAO_SEM_ORCAMENTO", "Informe o número do orçamento aprovado.");
  exigir(documentoDaVersao(p, d.versaoDocumento), "VERSAO_INEXISTENTE", `Não existe documento na versão ${d.versaoDocumento}.`);
  return mudarStatus(p, "aprovado", agora, {
    aprovacao: {
      registradaEm: agora.toISOString(),
      referenciaOrcamento: d.referenciaOrcamento.trim(),
      versaoDocumento: d.versaoDocumento,
      observacao: d.observacao?.trim() ?? "",
    },
  });
}

export function registrarRecusa(p: Projeto, motivo: string, agora: Date): Projeto {
  return mudarStatus(p, "recusado", agora, { motivoStatus: motivo.trim() || undefined });
}

export const iniciarExecucao = (p: Projeto, agora: Date) =>
  mudarStatus(p, "em_execucao", agora, { iniciadoEm: p.iniciadoEm ?? agora.toISOString() });

export function pausar(p: Projeto, motivo: string, agora: Date): Projeto {
  return mudarStatus(p, "pausado", agora, { motivoStatus: motivo.trim() || undefined });
}

export const retomar = (p: Projeto, agora: Date) => mudarStatus(p, "em_execucao", agora);

const etapaResolvida = (e: Etapa) => e.status === "concluida" || e.status === "nao_se_aplica";

export function concluirProjeto(p: Projeto, agora: Date): Projeto {
  const pendentes = p.etapas.filter((e) => !etapaResolvida(e));
  if (p.status === "em_execucao" && pendentes.length > 0)
    throw new ErroDeDominio(
      "PROJETO_COM_ETAPAS_PENDENTES",
      `Faltam ${pendentes.length} etapa(s): ${pendentes.map((e) => e.nome).join(", ")}.`,
    );
  return mudarStatus(p, "concluido", agora, { concluidoEm: agora.toISOString() });
}

export function cancelar(p: Projeto, motivo: string, agora: Date): Projeto {
  exigir(textoPreenchido(motivo), "CANCELAMENTO_SEM_MOTIVO", "Informe o motivo do cancelamento.");
  return mudarStatus(p, "cancelado", agora, { motivoStatus: motivo.trim() });
}

const REABERTURA: Partial<Record<StatusProjeto, StatusProjeto>> = {
  concluido: "em_execucao",
  cancelado: "levantamento",
  recusado: "levantamento",
  aguardando_aprovacao: "levantamento",
};

export function reabrir(p: Projeto, agora: Date): Projeto {
  const destino = REABERTURA[p.status];
  if (!destino) throw new ErroDeDominio("TRANSICAO_INVALIDA", "Este projeto não está concluído, cancelado ou recusado.");
  return mudarStatus(p, destino, agora, { concluidoEm: undefined });
}

// ---------- etapas ----------

function obterEtapa(p: Projeto, etapaId: string): Etapa {
  const e = p.etapas.find((x) => x.id === etapaId);
  if (!e) throw new ErroDeDominio("ETAPA_NAO_ENCONTRADA", "Etapa não encontrada no projeto.");
  return e;
}

function alterarEtapa(p: Projeto, etapaId: string, agora: Date, mudar: (e: Etapa) => Partial<Etapa>): Projeto {
  garantirEditavel(p);
  obterEtapa(p, etapaId);
  const quando = agora.toISOString();
  const etapas = p.etapas.map((e) => (e.id === etapaId ? { ...e, ...mudar(e), atualizadaEm: quando } : e));
  return tocar(p, agora, { etapas });
}

function garantirFaseLiberada(p: Projeto, e: Etapa): void {
  if (e.fase === "execucao" && !["aprovado", "em_execucao"].includes(p.status))
    throw new ErroDeDominio(
      "ETAPA_AGUARDA_APROVACAO",
      p.status === "pausado" ? "O projeto está pausado. Retome-o para continuar." : "Esta etapa só começa depois que o cliente aprovar o orçamento.",
    );
}

function garantirNaoConcluida(e: Etapa): void {
  if (e.status === "concluida")
    throw new ErroDeDominio("ETAPA_CONCLUIDA", `A etapa "${e.nome}" já foi concluída. Reabra-a para alterar.`);
}

/** Inicia a primeira etapa de execução de um projeto aprovado: o projeto passa para "em execução". */
function comExecucaoIniciada(p: Projeto, e: Etapa, agora: Date): Projeto {
  return e.fase === "execucao" && p.status === "aprovado" ? iniciarExecucao(p, agora) : p;
}

export function iniciarEtapa(p: Projeto, etapaId: string, agora: Date): Projeto {
  garantirEditavel(p);
  const e = obterEtapa(p, etapaId);
  garantirFaseLiberada(p, e);
  garantirNaoConcluida(e);
  if (e.status === "em_andamento") return p;
  return alterarEtapa(comExecucaoIniciada(p, e, agora), etapaId, agora, (x) => ({
    status: "em_andamento",
    iniciadaEm: x.iniciadaEm ?? agora.toISOString(),
    motivo: undefined,
  }));
}

/** Ordem livre: devolve as etapas anteriores da mesma frente que ainda não foram resolvidas (só para avisar). */
export function etapasAnterioresPendentes(p: Projeto, etapaId: string): Etapa[] {
  const e = obterEtapa(p, etapaId);
  return p.etapas.filter((x) => x.servicoId === e.servicoId && x.ordem < e.ordem && !etapaResolvida(x));
}

export function concluirEtapa(p: Projeto, etapaId: string, agora: Date): Projeto {
  garantirEditavel(p);
  const e = obterEtapa(p, etapaId);
  garantirFaseLiberada(p, e);
  garantirNaoConcluida(e);
  const faltando = e.checklist.filter((c) => c.obrigatorio && !c.feito);
  if (faltando.length > 0)
    throw new ErroDeDominio("CHECKLIST_INCOMPLETO", `Falta marcar: ${faltando.map((c) => c.texto).join("; ")}.`);
  if (e.exigeFoto && e.fotos.length === 0)
    throw new ErroDeDominio("ETAPA_SEM_FOTO", `A etapa "${e.nome}" precisa de ao menos uma foto.`);
  const quando = agora.toISOString();
  return alterarEtapa(comExecucaoIniciada(p, e, agora), etapaId, agora, (x) => ({
    status: "concluida",
    iniciadaEm: x.iniciadaEm ?? quando,
    concluidaEm: quando,
    motivo: undefined,
  }));
}

export function reabrirEtapa(p: Projeto, etapaId: string, agora: Date): Projeto {
  const e = obterEtapa(p, etapaId);
  exigir(e.status === "concluida" || e.status === "nao_se_aplica", "TRANSICAO_INVALIDA", "A etapa não está concluída.");
  return alterarEtapa(p, etapaId, agora, () => ({ status: "em_andamento", concluidaEm: undefined, motivo: undefined }));
}

export function bloquearEtapa(p: Projeto, etapaId: string, motivo: string, agora: Date): Projeto {
  exigir(textoPreenchido(motivo), "BLOQUEIO_SEM_MOTIVO", "Informe o que está impedindo a etapa.");
  garantirNaoConcluida(obterEtapa(p, etapaId));
  return alterarEtapa(p, etapaId, agora, () => ({ status: "bloqueada", motivo: motivo.trim() }));
}

export function marcarNaoSeAplica(p: Projeto, etapaId: string, justificativa: string, agora: Date): Projeto {
  exigir(textoPreenchido(justificativa), "NAO_SE_APLICA_SEM_JUSTIFICATIVA", "Explique por que a etapa não se aplica.");
  garantirNaoConcluida(obterEtapa(p, etapaId));
  return alterarEtapa(p, etapaId, agora, () => ({ status: "nao_se_aplica", motivo: justificativa.trim() }));
}

export function definirPrevisaoEtapa(p: Projeto, etapaId: string, inicio: string | undefined, fim: string | undefined, agora: Date): Projeto {
  validarPeriodo(inicio, fim);
  return alterarEtapa(p, etapaId, agora, () => ({ previstaInicio: inicio, previstaFim: fim }));
}

export function anotarEtapa(p: Projeto, etapaId: string, observacoes: string, agora: Date): Projeto {
  return alterarEtapa(p, etapaId, agora, () => ({ observacoes: observacoes.trim() }));
}

export function marcarItemChecklist(p: Projeto, etapaId: string, itemId: string, feito: boolean, agora: Date): Projeto {
  garantirEditavel(p);
  const e = obterEtapa(p, etapaId);
  garantirNaoConcluida(e);
  exigir(e.checklist.some((c) => c.id === itemId), "ITEM_CHECKLIST_NAO_ENCONTRADO", "Item do checklist não encontrado.");
  return alterarEtapa(p, etapaId, agora, (x) => ({
    checklist: x.checklist.map((c) =>
      c.id === itemId ? (feito ? { ...c, feito: true, feitoEm: agora.toISOString() } : { id: c.id, texto: c.texto, obrigatorio: c.obrigatorio, feito: false }) : c,
    ),
  }));
}

export function acrescentarItemChecklist(p: Projeto, etapaId: string, texto: string, id: string, agora: Date): Projeto {
  exigir(textoPreenchido(texto), "ITEM_CHECKLIST_VAZIO", "Escreva o item do checklist.");
  garantirNaoConcluida(obterEtapa(p, etapaId));
  return alterarEtapa(p, etapaId, agora, (x) => ({
    checklist: [...x.checklist, { id, texto: texto.trim(), obrigatorio: false, feito: false }],
  }));
}

export const TAMANHO_MAXIMO_FOTO = 8 * 1024 * 1024;

export function anexarFoto(p: Projeto, etapaId: string, foto: Omit<FotoEtapa, "enviada">, agora: Date): Projeto {
  exigir(
    foto.bytes > 0 && foto.bytes <= TAMANHO_MAXIMO_FOTO && ehSha256(foto.sha256) && foto.tipoMime.startsWith("image/"),
    "FOTO_INVALIDA",
    "Foto vazia, grande demais (máx. 8 MB) ou em formato que não é imagem.",
  );
  return alterarEtapa(p, etapaId, agora, (x) => ({
    fotos: [...x.fotos, { ...foto, legenda: foto.legenda.trim(), enviada: false }],
  }));
}

export function removerFoto(p: Projeto, etapaId: string, fotoId: string, agora: Date): Projeto {
  const e = obterEtapa(p, etapaId);
  garantirNaoConcluida(e);
  exigir(e.fotos.some((f) => f.id === fotoId), "FOTO_NAO_ENCONTRADA", "Foto não encontrada.");
  return alterarEtapa(p, etapaId, agora, (x) => ({ fotos: x.fotos.filter((f) => f.id !== fotoId) }));
}

/** Marca a foto como enviada para a nuvem. Não muda a data da etapa (não é uma edição do técnico). */
export function marcarFotoEnviada(p: Projeto, fotoId: string): Projeto {
  return {
    ...p,
    ...(p.plantas ? { plantas: p.plantas.map((pl) => (pl.id === fotoId ? { ...pl, enviada: true } : pl)) } : {}),
    etapas: p.etapas.map((e) => ({ ...e, fotos: e.fotos.map((f) => (f.id === fotoId ? { ...f, enviada: true } : f)) })),
  };
}

export const caminhoDaPlanta = (p: Pick<Projeto, "organizacaoId" | "id">, plantaId: string) => `${p.organizacaoId}/${p.id}/plantas/${plantaId}`;

/** Troca uma planta do projeto (as plantas não travam com a aprovação; só projeto concluído/cancelado). */
export function alterarPlanta(p: Projeto, plantaId: string, regra: (pl: import("./planta").Planta) => import("./planta").Planta, agora: Date): Projeto {
  garantirEditavel(p);
  const atual = p.plantas?.find((x) => x.id === plantaId);
  if (!atual) throw new ErroDeDominio("PLANTA_INEXISTENTE", "Planta não encontrada.");
  return tocar(p, agora, { plantas: p.plantas!.map((x) => (x.id === plantaId ? regra(x) : x)) });
}

export function incluirPlanta(p: Projeto, pl: import("./planta").Planta, agora: Date): Projeto {
  garantirEditavel(p);
  return tocar(p, agora, { plantas: [...(p.plantas ?? []), pl] });
}

export function excluirPlanta(p: Projeto, plantaId: string, agora: Date): Projeto {
  garantirEditavel(p);
  return tocar(p, agora, { plantas: (p.plantas ?? []).filter((x) => x.id !== plantaId) });
}

export const caminhoDaFoto = (p: Pick<Projeto, "organizacaoId" | "id">, etapaId: string, fotoId: string) =>
  `${p.organizacaoId}/${p.id}/${etapaId}/${fotoId}`;

// ---------- indicadores ----------

/** Percentual de etapas concluídas, sem contar as que não se aplicam. */
export function progresso(p: Projeto): number {
  const consideradas = p.etapas.filter((e) => e.status !== "nao_se_aplica");
  if (consideradas.length === 0) return 0;
  const concluidas = consideradas.filter((e) => e.status === "concluida").length;
  return Math.round((concluidas / consideradas.length) * 100);
}

const hojeISO = (agora: Date) => agora.toISOString().slice(0, 10);

export const etapaAtrasada = (e: Etapa, agora: Date) => !!e.previstaFim && e.previstaFim < hojeISO(agora) && !etapaResolvida(e);

export const etapasAtrasadas = (p: Projeto, agora: Date) => p.etapas.filter((e) => etapaAtrasada(e, agora));

export const projetoAtrasado = (p: Projeto, agora: Date) =>
  !!p.previsaoEntrega && p.previsaoEntrega < hojeISO(agora) && !SOMENTE_LEITURA.includes(p.status);

// ---------- sincronização (trabalho offline) ----------

const maisRecente = <T>(a: T, b: T, data: (x: T) => string) => (data(b) > data(a) ? b : a);

function mesclarFotos(a: FotoEtapa[], b: FotoEtapa[]): FotoEtapa[] {
  const porId = new Map(a.map((f) => [f.id, f]));
  for (const f of b) {
    const existente = porId.get(f.id);
    porId.set(f.id, existente ? { ...existente, enviada: existente.enviada || f.enviada } : f);
  }
  return [...porId.values()];
}

function mesclarEtapas(base: Etapa[], outra: Etapa[]): Etapa[] {
  const daOutra = new Map(outra.map((e) => [e.id, e]));
  const resultado = base.map((e) => {
    const o = daOutra.get(e.id);
    if (!o) return e;
    const vencedora = maisRecente(e, o, (x) => x.atualizadaEm);
    return { ...vencedora, fotos: mesclarFotos(vencedora.fotos, vencedora === e ? o.fotos : e.fotos) };
  });
  const ids = new Set(base.map((e) => e.id));
  return [...resultado, ...outra.filter((e) => !ids.has(e.id))];
}

/**
 * Versões emitidas nunca se perdem. As da nuvem mantêm o número (já podem ter virado orçamento);
 * uma versão emitida no aparelho com número já usado na nuvem ganha o próximo número livre.
 */
function mesclarDocumentos(daNuvem: DocumentoEmitido[], doAparelho: DocumentoEmitido[]): DocumentoEmitido[] {
  const resultado = [...daNuvem];
  for (const d of doAparelho) {
    if (resultado.some((r) => r.hash === d.hash && r.versao === d.versao)) continue;
    const ocupada = resultado.some((r) => r.versao === d.versao);
    const versao = ocupada ? resultado.reduce((m, r) => Math.max(m, r.versao), 0) + 1 : d.versao;
    resultado.push({ ...d, versao });
  }
  return resultado.sort((a, b) => a.versao - b.versao);
}

/**
 * Junta a cópia do aparelho com a da nuvem: dados gerais da mais recente, cada etapa pela sua
 * própria data (alterações em etapas diferentes não se perdem), fotos e documentos somados.
 */
export function mesclarProjetos(local: Projeto, remoto: Projeto): Projeto {
  const base = maisRecente(local, remoto, (p) => p.atualizadoEm);
  const outra = base === local ? remoto : local;
  return {
    ...base,
    etapas: mesclarEtapas(base.etapas, outra.etapas),
    documentos: mesclarDocumentos(remoto.documentos, local.documentos),
    aprovacao: base.aprovacao ?? outra.aprovacao,
    ...mesclarPlantas(base.plantas, outra.plantas),
  };
}

/** Plantas: une as duas cópias (como as fotos); a versão da cópia mais recente vale; "enviada" não regride. */
function mesclarPlantas(base?: Projeto["plantas"], outra?: Projeto["plantas"]): Pick<Projeto, "plantas"> {
  if (!base && !outra) return {};
  const daOutra = new Map((outra ?? []).map((pl) => [pl.id, pl]));
  const unidas = (base ?? []).map((pl) => ({ ...pl, enviada: pl.enviada || !!daOutra.get(pl.id)?.enviada }));
  const ids = new Set(unidas.map((pl) => pl.id));
  return { plantas: [...unidas, ...(outra ?? []).filter((pl) => !ids.has(pl.id))] };
}

export function registrarCalculo(p: Projeto, tipo: string, entrada: unknown, agora: Date): Projeto {
  return tocar(p, agora, { calculos: { ...(p.calculos ?? {}), [tipo]: { entrada, em: agora.toISOString() } } });
}

export function salvarRedes(p: Projeto, redes: import("./redes").RedeIp[], agora: Date): Projeto {
  garantirEditavel(p);
  const limpas = redes.map(limparRede);
  validarRedes(limpas);
  return tocar(p, agora, { redes: limpas });
}

export function salvarRacks(p: Projeto, racks: import("./rack").Rack[], agora: Date): Projeto {
  garantirEditavel(p);
  exigir(racks.length <= MAX_RACKS, "RACK_LIMITE", `No máximo ${MAX_RACKS} racks por projeto.`);
  exigir(new Set(racks.map((r) => r.id)).size === racks.length, "RACK_INVALIDO", "Rack repetido.");
  racks.forEach(validarRack);
  return tocar(p, agora, { racks });
}

export function salvarDiagrama(p: Projeto, d: import("./diagrama").Diagrama, agora: Date): Projeto {
  garantirEditavel(p);
  return tocar(p, agora, { diagrama: d });
}
