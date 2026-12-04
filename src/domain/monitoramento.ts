import { exigir, textoPreenchido } from "./erros";

/**
 * Monitoramento: o Uptime Kuma (no cliente ou numa VM) testa os equipamentos; o agente lê o /metrics dele
 * e manda só o ESTADO de cada monitor. Aqui ficam o leitor das métricas, o estado e o tempo no ar.
 */
export type EstadoMonitor = "up" | "down" | "manutencao" | "desconhecido";
export const NOMES_ESTADO: Record<EstadoMonitor, string> = { up: "No ar", down: "Fora do ar", manutencao: "Em manutenção", desconhecido: "Sem leitura" };

export interface Leitura { chave: string; estado: Exclude<EstadoMonitor, "desconhecido">; latenciaMs?: number; quando: string }
export interface MonitorKuma { chave: string; tipo: string; hostname: string; estado?: Leitura["estado"]; latenciaMs?: number }

// ---------- leitor do /metrics (formato Prometheus) ----------
const ROTULOS = /(\w+)="((?:[^"\\]|\\.)*)"/g;
const ESTADO_KUMA: Record<string, Leitura["estado"] | undefined> = { "1": "up", "0": "down", "3": "manutencao" }; // 2 = pendente (ignora)

/** Lê `monitor_status` e `monitor_response_time` do Uptime Kuma. */
export function lerMetricasKuma(texto: string): MonitorKuma[] {
  exigir(/^monitor_status\{/m.test(texto), "METRICAS_INVALIDAS", "Este texto não é o /metrics do Uptime Kuma.");
  const porChave = new Map<string, MonitorKuma>();
  for (const linha of texto.split(/\r?\n/)) {
    const m = /^(monitor_status|monitor_response_time)\{(.*)\}\s+(\S+)/.exec(linha);
    if (!m) continue;
    const rot: Record<string, string> = {};
    for (const [, k, v] of m[2].matchAll(ROTULOS)) rot[k] = v.replace(/\\"/g, '"').replace(/\\\\/g, "\\");
    const chave = rot.monitor_name;
    if (!chave) continue;
    const atual = porChave.get(chave) ?? { chave, tipo: rot.monitor_type ?? "", hostname: rot.monitor_hostname && rot.monitor_hostname !== "null" ? rot.monitor_hostname : "" };
    if (m[1] === "monitor_status") atual.estado = ESTADO_KUMA[m[3]];
    else if (Number(m[3]) >= 0) atual.latenciaMs = Math.round(Number(m[3]));
    porChave.set(chave, atual);
  }
  return [...porChave.values()];
}

export const leiturasDe = (monitores: MonitorKuma[], quando: string): Leitura[] =>
  monitores.filter((m) => m.estado).map((m) => ({ chave: m.chave, estado: m.estado!, ...(m.latenciaMs !== undefined && m.estado === "up" ? { latenciaMs: m.latenciaMs } : {}), quando }));

// ---------- agente: o que enviar ----------
export const PULSO_MIN = 15;

/** Só manda o que mudou, mais um "ainda no ar" a cada 15 min (pouco tráfego e pouco dado no banco). */
export function selecionarParaEnvio(enviados: Map<string, { estado: string; quando: string }>, atuais: Leitura[], pulsoMin = PULSO_MIN): Leitura[] {
  return atuais.filter((l) => {
    const antes = enviados.get(l.chave);
    return !antes || antes.estado !== l.estado || Date.parse(l.quando) - Date.parse(antes.quando) >= pulsoMin * 60_000;
  });
}

// ---------- monitor no app ----------
export interface Transicao { quando: string; estado: EstadoMonitor }

export interface Monitor {
  id: string;
  organizacaoId: string;
  chave: string; // nome do monitor no Kuma
  nome: string;
  clienteId: string;
  localId: string;
  ativoId?: string;
  estado: EstadoMonitor;
  desde?: string;
  ultimaLeitura?: string;
  latenciaMs?: number;
  transicoes: Transicao[];
  /** Chamado aberto pela última queda (enquanto não voltar). */
  chamadoId?: string;
  criadoEm: string;
  atualizadoEm: string;
}

export type DadosMonitor = Pick<Monitor, "chave" | "clienteId" | "localId"> & Partial<Pick<Monitor, "nome" | "ativoId">>;
const MAX_TRANSICOES = 500;

export function criarMonitor(d: DadosMonitor, ids: { id: string; organizacaoId: string }, agora: Date): Monitor {
  exigir(textoPreenchido(d.chave), "MONITOR_SEM_CHAVE", "Informe o nome do monitor no Uptime Kuma.");
  const quando = agora.toISOString();
  return {
    ...ids, chave: d.chave.trim(), nome: (d.nome ?? "").trim() || d.chave.trim(), clienteId: d.clienteId, localId: d.localId,
    ...(d.ativoId ? { ativoId: d.ativoId } : {}),
    estado: "desconhecido", transicoes: [], criadoEm: quando, atualizadoEm: quando,
  };
}

export type EventoMonitor = { tipo: "nenhum" } | { tipo: "caiu" } | { tipo: "voltou"; minutosFora: number };

/** Aplica uma leitura. Leitura velha (já vista) não muda nada: dá para reprocessar sem medo. */
export function aplicarLeitura(m: Monitor, l: Leitura): { monitor: Monitor; evento: EventoMonitor } {
  if (m.ultimaLeitura && l.quando <= m.ultimaLeitura) return { monitor: m, evento: { tipo: "nenhum" } };
  const mudou = l.estado !== m.estado;
  const monitor: Monitor = {
    ...m,
    estado: l.estado,
    ultimaLeitura: l.quando,
    latenciaMs: l.estado === "up" ? l.latenciaMs : undefined,
    ...(mudou ? { desde: l.quando, transicoes: [...m.transicoes, { quando: l.quando, estado: l.estado }].slice(-MAX_TRANSICOES) } : {}),
    atualizadoEm: l.quando,
  };
  if (mudou && l.estado === "down") return { monitor, evento: { tipo: "caiu" } };
  if (mudou && m.estado === "down") return { monitor, evento: { tipo: "voltou", minutosFora: Math.round((Date.parse(l.quando) - Date.parse(m.desde!)) / 60_000) } };
  return { monitor, evento: { tipo: "nenhum" } };
}

/** % do tempo no ar na janela (manutenção e sem leitura não contam). */
export function tempoNoAr(m: Monitor, inicio: string, fim: string): number | undefined {
  const [a, b] = [Date.parse(inicio), Date.parse(fim)];
  let [up, down] = [0, 0];
  m.transicoes.forEach((t, i) => {
    const de = Math.max(a, Date.parse(t.quando));
    const ate = Math.min(b, i + 1 < m.transicoes.length ? Date.parse(m.transicoes[i + 1].quando) : b);
    if (ate <= de) return;
    if (t.estado === "up") up += ate - de;
    else if (t.estado === "down") down += ate - de;
  });
  return up + down === 0 ? undefined : Math.round((up / (up + down)) * 10000) / 100;
}
