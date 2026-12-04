import { exigir, textoPreenchido } from "./erros";

/** Chamados de manutenção (ITIL simplificado, inspirado no GLPI) e planos de preventiva. */
export type TipoChamado = "incidente" | "requisicao" | "preventiva";
export type Nivel = 1 | 2 | 3; // baixo, médio, alto
export type Prioridade = "baixa" | "media" | "alta" | "critica";
export type StatusChamado = "aberto" | "em_atendimento" | "aguardando_cliente" | "resolvido" | "fechado";

export const NOMES_TIPO_CHAMADO: Record<TipoChamado, string> = { incidente: "Incidente (algo parou)", requisicao: "Requisição (pedido)", preventiva: "Preventiva" };
export const NOMES_NIVEL: Record<Nivel, string> = { 1: "Baixa", 2: "Média", 3: "Alta" };
export const NOMES_PRIORIDADE: Record<Prioridade, string> = { baixa: "Baixa", media: "Média", alta: "Alta", critica: "Crítica" };
export const NOMES_STATUS_CHAMADO: Record<StatusChamado, string> = {
  aberto: "Aberto", em_atendimento: "Em atendimento", aguardando_cliente: "Aguardando cliente", resolvido: "Resolvido", fechado: "Fechado",
};
export const ORDEM_PRIORIDADE: Prioridade[] = ["critica", "alta", "media", "baixa"];

/** Prazos em horas corridas: [1ª resposta, solução]. */
export const SLA_PADRAO: Record<Prioridade, [number, number]> = { critica: [1, 4], alta: [2, 8], media: [4, 24], baixa: [8, 72] };

/** Urgência × impacto (1 a 3 cada) → prioridade. */
export function prioridade(urgencia: Nivel, impacto: Nivel): Prioridade {
  const soma = urgencia + impacto;
  return soma >= 6 ? "critica" : soma === 5 ? "alta" : soma === 4 ? "media" : "baixa";
}

export interface Acompanhamento { quando: string; texto: string; tipo: "nota" | "status" | "medicao" | "solucao" }
export interface Pausa { inicio: string; fim?: string }

export interface Chamado {
  id: string;
  organizacaoId: string;
  numero: string; // CHM-2026-0001
  clienteId: string;
  localId: string;
  ativoIds: string[];
  planoId?: string;
  /** Pedido feito pelo cliente no portal (evita converter duas vezes). */
  solicitacaoId?: string;
  tipo: TipoChamado;
  titulo: string;
  descricao: string;
  /** Quem pediu (nome/apelido). Dado pessoal: apagado na eliminação do titular. */
  solicitante: string;
  urgencia: Nivel;
  impacto: Nivel;
  prioridade: Prioridade;
  status: StatusChamado;
  abertoEm: string;
  respondidoEm?: string;
  resolvidoEm?: string;
  fechadoEm?: string;
  solucao: string;
  pausas: Pausa[];
  acompanhamentos: Acompanhamento[];
  /** Capturas de rede cifradas (fase 10). */
  capturas?: import("./captura").CapturaRede[];
  atualizadoEm: string;
}

export type DadosChamado = Pick<Chamado, "clienteId" | "localId" | "tipo" | "titulo" | "urgencia" | "impacto"> &
  Partial<Pick<Chamado, "descricao" | "solicitante" | "ativoIds" | "planoId" | "solicitacaoId">>;

export function proximoNumeroChamado(ano: number, existentes: string[]): string {
  const prefixo = `CHM-${ano}-`;
  const maior = existentes.filter((n) => n.startsWith(prefixo)).reduce((m, n) => Math.max(m, Number(n.slice(prefixo.length)) || 0), 0);
  return `${prefixo}${String(maior + 1).padStart(4, "0")}`;
}

const nivelValido = (n: number) => n === 1 || n === 2 || n === 3;

export function abrirChamado(d: DadosChamado, ids: { id: string; organizacaoId: string; numero: string }, agora: Date): Chamado {
  exigir(textoPreenchido(d.titulo), "CHAMADO_SEM_TITULO", "Diga em poucas palavras o que aconteceu.");
  exigir(d.tipo in NOMES_TIPO_CHAMADO, "CHAMADO_INVALIDO", "Tipo de chamado desconhecido.");
  exigir(nivelValido(d.urgencia) && nivelValido(d.impacto), "CHAMADO_INVALIDO", "Urgência e impacto vão de 1 a 3.");
  const quando = agora.toISOString();
  return {
    ...ids,
    clienteId: d.clienteId,
    localId: d.localId,
    ativoIds: [...new Set(d.ativoIds ?? [])],
    ...(d.planoId ? { planoId: d.planoId } : {}),
    ...(d.solicitacaoId ? { solicitacaoId: d.solicitacaoId } : {}),
    tipo: d.tipo,
    titulo: d.titulo.trim(),
    descricao: (d.descricao ?? "").trim(),
    solicitante: (d.solicitante ?? "").trim(),
    urgencia: d.urgencia,
    impacto: d.impacto,
    prioridade: prioridade(d.urgencia, d.impacto),
    status: "aberto",
    abertoEm: quando,
    solucao: "",
    pausas: [],
    acompanhamentos: [],
    atualizadoEm: quando,
  };
}

// ---------- ciclo de vida ----------
const TRANSICOES: Record<StatusChamado, StatusChamado[]> = {
  aberto: ["em_atendimento", "aguardando_cliente", "resolvido"],
  em_atendimento: ["aguardando_cliente", "resolvido"],
  aguardando_cliente: ["em_atendimento", "resolvido"],
  resolvido: ["em_atendimento", "fechado"],
  fechado: [],
};

function mudar(c: Chamado, para: StatusChamado, texto: string, agora: Date, tipo: Acompanhamento["tipo"] = "status"): Chamado {
  exigir(c.status !== "fechado", "CHAMADO_FECHADO", "Chamado fechado não muda. Abra outro se o problema voltar.");
  exigir(TRANSICOES[c.status].includes(para), "CHAMADO_TRANSICAO", `Não dá para passar de "${NOMES_STATUS_CHAMADO[c.status]}" para "${NOMES_STATUS_CHAMADO[para]}".`);
  const quando = agora.toISOString();
  // Pausa do SLA: abre ao aguardar o cliente, fecha ao sair desse estado.
  const pausas = c.pausas.map((p) => (p.fim || c.status !== "aguardando_cliente" ? p : { ...p, fim: quando }));
  if (para === "aguardando_cliente") pausas.push({ inicio: quando });
  return {
    ...c,
    status: para,
    pausas,
    respondidoEm: c.respondidoEm ?? quando,
    acompanhamentos: [...c.acompanhamentos, { quando, texto, tipo }],
    atualizadoEm: quando,
  };
}

export const iniciarAtendimento = (c: Chamado, agora: Date) => mudar(c, "em_atendimento", "Atendimento iniciado", agora);

export function aguardarCliente(c: Chamado, motivo: string, agora: Date): Chamado {
  exigir(textoPreenchido(motivo), "CHAMADO_SEM_MOTIVO", "Diga o que falta do cliente.");
  return mudar(c, "aguardando_cliente", `Aguardando cliente: ${motivo.trim()}`, agora);
}

export const retomar = (c: Chamado, agora: Date) => mudar(c, "em_atendimento", "Atendimento retomado", agora);

export function resolver(c: Chamado, solucao: string, agora: Date): Chamado {
  exigir(textoPreenchido(solucao), "CHAMADO_SEM_SOLUCAO", "Descreva o que foi feito para resolver.");
  const r = mudar(c, "resolvido", solucao.trim(), agora, "solucao");
  return { ...r, solucao: solucao.trim(), resolvidoEm: agora.toISOString() };
}

export function reabrir(c: Chamado, motivo: string, agora: Date): Chamado {
  exigir(c.status !== "fechado", "CHAMADO_FECHADO", "Chamado fechado não muda. Abra outro se o problema voltar.");
  exigir(c.status === "resolvido", "CHAMADO_TRANSICAO", "Só reabre chamado resolvido.");
  exigir(textoPreenchido(motivo), "CHAMADO_SEM_MOTIVO", "Diga por que o problema voltou.");
  const { resolvidoEm: _r, ...resto } = mudar(c, "em_atendimento", `Reaberto: ${motivo.trim()}`, agora);
  return resto;
}

export function fechar(c: Chamado, agora: Date): Chamado {
  return { ...mudar(c, "fechado", "Chamado fechado", agora), fechadoEm: agora.toISOString() };
}

export function acompanhar(c: Chamado, texto: string, agora: Date, tipo: "nota" | "medicao" = "nota"): Chamado {
  exigir(c.status !== "fechado", "CHAMADO_FECHADO", "Chamado fechado não muda. Abra outro se o problema voltar.");
  exigir(textoPreenchido(texto), "CHAMADO_SEM_TEXTO", "Escreva o acompanhamento.");
  const quando = agora.toISOString();
  return { ...c, respondidoEm: c.respondidoEm ?? quando, acompanhamentos: [...c.acompanhamentos, { quando, texto: texto.trim(), tipo }], atualizadoEm: quando };
}

// ---------- SLA ----------
const H = 3_600_000;
const ms = (iso: string) => Date.parse(iso);

/** Tempo pausado (aguardando cliente) até `ate`. */
function pausado(c: Chamado, ate: number): number {
  return c.pausas.reduce((t, p) => t + Math.max(0, Math.min(ate, p.fim ? ms(p.fim) : ate) - ms(p.inicio)), 0);
}

export interface SituacaoSla {
  resposta: { prazo: string; cumprida: boolean; estourado: boolean };
  solucao: { prazo: string; estourado: boolean; minutosRestantes: number; pausado: boolean };
}

/** Prazos em horas corridas. A espera pelo cliente empurra o prazo de solução. */
export function situacaoSla(c: Chamado, agora: Date, sla = SLA_PADRAO): SituacaoSla {
  const [hResp, hSol] = sla[c.prioridade];
  const inicio = ms(c.abertoEm);
  const prazoResp = inicio + hResp * H;
  const fimResp = c.respondidoEm ? ms(c.respondidoEm) : agora.getTime();
  const fimSol = c.resolvidoEm ? ms(c.resolvidoEm) : agora.getTime();
  const prazoSol = inicio + hSol * H + pausado(c, fimSol);
  return {
    resposta: { prazo: new Date(prazoResp).toISOString(), cumprida: !!c.respondidoEm && fimResp <= prazoResp, estourado: fimResp > prazoResp },
    solucao: {
      prazo: new Date(prazoSol).toISOString(),
      estourado: fimSol > prazoSol,
      minutosRestantes: Math.round((prazoSol - fimSol) / 60_000),
      pausado: c.status === "aguardando_cliente",
    },
  };
}

/** Fila de atendimento: abertos primeiro por prazo de solução (o que vence antes, ou já venceu, no topo). */
export function filaDeAtendimento(chamados: Chamado[], agora: Date): Chamado[] {
  return chamados
    .filter((c) => c.status !== "resolvido" && c.status !== "fechado")
    .sort((a, b) => situacaoSla(a, agora).solucao.minutosRestantes - situacaoSla(b, agora).solucao.minutosRestantes);
}

// ---------- iperf3 ----------
/** Lê `iperf3 -c servidor -J` e devolve a taxa medida (recebida) em Mbps. */
export function lerIperf3(json: string): { mbps: number; segundos: number; protocolo: string } {
  let d: { start?: { test_start?: { protocol?: string } }; end?: { sum_received?: { bits_per_second?: number; seconds?: number }; sum?: { bits_per_second?: number; seconds?: number } }; error?: string };
  try {
    d = JSON.parse(json);
  } catch {
    d = {};
  }
  exigir(!d.error, "IPERF_ERRO", `O iperf3 registrou erro: ${d.error}`);
  const soma = d.end?.sum_received ?? d.end?.sum;
  exigir(typeof soma?.bits_per_second === "number", "IPERF_INVALIDO", "Este arquivo não é um resultado do iperf3 (gere com iperf3 -c servidor -J > teste.json).");
  return { mbps: Math.round(soma!.bits_per_second! / 1e5) / 10, segundos: Math.round(soma!.seconds ?? 0), protocolo: d.start?.test_start?.protocol ?? "TCP" };
}

// ---------- planos de preventiva ----------
export interface PlanoManutencao {
  id: string;
  organizacaoId: string;
  clienteId: string;
  localId: string;
  titulo: string;
  descricao: string;
  ativoIds: string[];
  periodicidadeMeses: number;
  proxima: string; // AAAA-MM-DD
  ativo: boolean;
  criadoEm: string;
  atualizadoEm: string;
}

export type DadosPlano = Pick<PlanoManutencao, "clienteId" | "localId" | "titulo" | "periodicidadeMeses" | "proxima"> & Partial<Pick<PlanoManutencao, "descricao" | "ativoIds">>;

export function criarPlano(d: DadosPlano, ids: { id: string; organizacaoId: string }, agora: Date): PlanoManutencao {
  exigir(textoPreenchido(d.titulo), "PLANO_SEM_TITULO", "Dê um nome ao plano (ex.: Limpeza das câmeras).");
  exigir(Number.isInteger(d.periodicidadeMeses) && d.periodicidadeMeses >= 1 && d.periodicidadeMeses <= 24, "PLANO_PERIODICIDADE", "A periodicidade vai de 1 a 24 meses.");
  exigir(/^\d{4}-\d{2}-\d{2}$/.test(d.proxima), "PLANO_DATA", "Informe a data da primeira visita.");
  const quando = agora.toISOString();
  return { ...ids, clienteId: d.clienteId, localId: d.localId, titulo: d.titulo.trim(), descricao: (d.descricao ?? "").trim(), ativoIds: d.ativoIds ?? [], periodicidadeMeses: d.periodicidadeMeses, proxima: d.proxima, ativo: true, criadoEm: quando, atualizadoEm: quando };
}

export function somarMeses(data: string, meses: number): string {
  const [a, m, d] = data.split("-").map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + meses, 1));
  const ultimoDia = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimoDia)); // 31/01 + 1 mês = 28/02 (ou 29)
  return alvo.toISOString().slice(0, 10);
}

/** Próxima data depois de hoje (se ficou muito para trás, pula os ciclos perdidos em vez de criar vários chamados). */
export function avancarPlano(p: PlanoManutencao, hoje: string, agora: Date): PlanoManutencao {
  let proxima = p.proxima;
  while (proxima <= hoje) proxima = somarMeses(proxima, p.periodicidadeMeses);
  return { ...p, proxima, atualizadoEm: agora.toISOString() };
}

// ---------- GLPI (fase 10) ----------

const GLPI_TIPO: Record<TipoChamado, number> = { incidente: 1, requisicao: 2, preventiva: 2 };
const GLPI_NIVEL: Record<Nivel, number> = { 1: 2, 2: 3, 3: 4 }; // GLPI: 2 baixa, 3 média, 4 alta
const GLPI_PRIORIDADE: Record<Prioridade, number> = { baixa: 2, media: 3, alta: 4, critica: 5 };
const GLPI_STATUS: Record<StatusChamado, number> = { aberto: 1, em_atendimento: 2, aguardando_cliente: 4, resolvido: 5, fechado: 6 };
const dataGlpi = (iso?: string) => (iso ? iso.slice(0, 19).replace("T", " ") : undefined);

/**
 * Chamados no formato da API REST do GLPI (POST /apirest.php/Ticket com {"input": [...]}).
 * Acompanhamentos e solução vão no texto do chamado. Quem pediu (dado pessoal) NÃO sai.
 */
export function chamadosGlpiJson(chamados: Chamado[]): string {
  const input = chamados.map((c) => {
    const historico = c.acompanhamentos.map((a) => `- ${a.quando.slice(0, 16).replace("T", " ")}: ${a.texto}`).join("\n");
    const content = [c.descricao, historico && `Acompanhamentos:\n${historico}`, c.solucao && `Solução: ${c.solucao}`].filter(Boolean).join("\n\n");
    return {
      externalid: c.numero,
      name: c.titulo,
      content,
      type: GLPI_TIPO[c.tipo],
      urgency: GLPI_NIVEL[c.urgencia],
      impact: GLPI_NIVEL[c.impacto],
      priority: GLPI_PRIORIDADE[c.prioridade],
      status: GLPI_STATUS[c.status],
      date: dataGlpi(c.abertoEm),
      ...(c.respondidoEm ? { takeintoaccountdate: dataGlpi(c.respondidoEm) } : {}),
      ...(c.resolvidoEm ? { solvedate: dataGlpi(c.resolvidoEm) } : {}),
      ...(c.fechadoEm ? { closedate: dataGlpi(c.fechadoEm) } : {}),
    };
  });
  return JSON.stringify({ input }, null, 2) + "\n";
}
