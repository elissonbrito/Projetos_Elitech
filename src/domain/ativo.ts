import { TIPOS_NO, type Diagrama, type TipoNo } from "./diagrama";
import { exigir, textoPreenchido } from "./erros";

/** Inventário de ativos instalados no cliente. A etiqueta (AT-0001) vai no QR colado no equipamento. */
export type StatusAtivo = "ativo" | "manutencao" | "substituido" | "descartado";
export const NOMES_STATUS_ATIVO: Record<StatusAtivo, string> = { ativo: "Em uso", manutencao: "Em manutenção", substituido: "Substituído", descartado: "Descartado" };

export interface EventoAtivo { quando: string; evento: string }

export interface Ativo {
  id: string;
  organizacaoId: string;
  codigo: string; // AT-0001
  clienteId: string;
  localId: string;
  projetoId?: string;
  noId?: string; // aparelho no diagrama do projeto
  tipo: TipoNo;
  nome: string;
  fabricante: string;
  modelo: string;
  numeroSerie: string;
  mac: string;
  ip: string;
  firmware: string;
  instaladoEm?: string; // AAAA-MM-DD
  garantiaAte?: string; // AAAA-MM-DD
  status: StatusAtivo;
  observacoes: string;
  historico: EventoAtivo[];
  criadoEm: string;
  atualizadoEm: string;
}

export type DadosAtivo = Partial<Pick<Ativo, "fabricante" | "modelo" | "numeroSerie" | "mac" | "ip" | "firmware" | "instaladoEm" | "garantiaAte" | "observacoes" | "projetoId" | "noId">> &
  Pick<Ativo, "tipo" | "nome" | "clienteId" | "localId">;

const MAC = /^([0-9A-F]{2}[:-]){5}[0-9A-F]{2}$/i;
const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
const DATA = /^\d{4}-\d{2}-\d{2}$/;

export const normalizarMac = (m: string) => m.trim().toUpperCase().replace(/-/g, ":");

function validar(d: Partial<DadosAtivo>): void {
  if (d.nome !== undefined) exigir(textoPreenchido(d.nome), "ATIVO_SEM_NOME", "Informe o nome do ativo.");
  if (d.tipo !== undefined) exigir(d.tipo in TIPOS_NO, "ATIVO_INVALIDO", "Tipo de ativo desconhecido.");
  if (d.mac) exigir(MAC.test(d.mac.trim()), "ATIVO_MAC", "MAC inválido (ex.: AA:BB:CC:DD:EE:FF).");
  if (d.ip) exigir(IPV4.test(d.ip.trim()), "ATIVO_IP", "IP inválido (ex.: 192.168.0.10).");
  for (const data of [d.instaladoEm, d.garantiaAte]) if (data) exigir(DATA.test(data), "ATIVO_DATA", "Data inválida.");
}

const limpar = (d: Partial<DadosAtivo>) => ({
  ...(d.fabricante !== undefined ? { fabricante: d.fabricante.trim() } : {}),
  ...(d.modelo !== undefined ? { modelo: d.modelo.trim() } : {}),
  ...(d.numeroSerie !== undefined ? { numeroSerie: d.numeroSerie.trim() } : {}),
  ...(d.mac !== undefined ? { mac: d.mac ? normalizarMac(d.mac) : "" } : {}),
  ...(d.ip !== undefined ? { ip: d.ip.trim() } : {}),
  ...(d.firmware !== undefined ? { firmware: d.firmware.trim() } : {}),
  ...(d.observacoes !== undefined ? { observacoes: d.observacoes.trim() } : {}),
  ...(d.nome !== undefined ? { nome: d.nome.trim() } : {}),
});

export function proximoCodigo(existentes: string[]): string {
  const maior = existentes.reduce((m, c) => Math.max(m, Number(/^AT-(\d+)$/.exec(c)?.[1] ?? 0)), 0);
  return `AT-${String(maior + 1).padStart(4, "0")}`;
}

export function criarAtivo(d: DadosAtivo, ids: { id: string; organizacaoId: string; codigo: string }, agora: Date): Ativo {
  validar(d);
  const quando = agora.toISOString();
  return {
    ...ids,
    clienteId: d.clienteId,
    localId: d.localId,
    ...(d.projetoId ? { projetoId: d.projetoId } : {}),
    ...(d.noId ? { noId: d.noId } : {}),
    tipo: d.tipo,
    nome: d.nome.trim(),
    fabricante: "", modelo: "", numeroSerie: "", mac: "", ip: "", firmware: "", observacoes: "",
    ...limpar(d),
    ...(d.instaladoEm ? { instaladoEm: d.instaladoEm } : {}),
    ...(d.garantiaAte ? { garantiaAte: d.garantiaAte } : {}),
    status: "ativo",
    historico: [{ quando, evento: "Cadastrado" }],
    criadoEm: quando,
    atualizadoEm: quando,
  };
}

export function editarAtivo(a: Ativo, d: Partial<Omit<DadosAtivo, "clienteId">>, agora: Date): Ativo {
  validar(d);
  const quando = agora.toISOString();
  const { instaladoEm, garantiaAte, localId, tipo } = d;
  return {
    ...a,
    ...limpar(d),
    ...(tipo ? { tipo } : {}),
    ...(localId ? { localId } : {}),
    ...(instaladoEm !== undefined ? { instaladoEm: instaladoEm || undefined } : {}),
    ...(garantiaAte !== undefined ? { garantiaAte: garantiaAte || undefined } : {}),
    historico: [...a.historico, { quando, evento: "Dados atualizados" }],
    atualizadoEm: quando,
  };
}

export function mudarStatus(a: Ativo, status: StatusAtivo, motivo: string, agora: Date): Ativo {
  exigir(status in NOMES_STATUS_ATIVO, "ATIVO_INVALIDO", "Situação desconhecida.");
  exigir(status === "ativo" || textoPreenchido(motivo), "ATIVO_SEM_MOTIVO", "Informe o motivo.");
  const quando = agora.toISOString();
  return { ...a, status, historico: [...a.historico, { quando, evento: `${NOMES_STATUS_ATIVO[status]}${motivo.trim() ? `: ${motivo.trim()}` : ""}` }], atualizadoEm: quando };
}

export function registrarEvento(a: Ativo, evento: string, agora: Date): Ativo {
  exigir(textoPreenchido(evento), "ATIVO_SEM_EVENTO", "Descreva o que foi feito.");
  const quando = agora.toISOString();
  return { ...a, historico: [...a.historico, { quando, evento: evento.trim() }], atualizadoEm: quando };
}

/** Dias até o fim da garantia (negativo = vencida). */
export const diasDeGarantia = (a: Ativo, hoje: string) =>
  a.garantiaAte ? Math.round((Date.parse(a.garantiaAte) - Date.parse(hoje)) / 86_400_000) : undefined;

export const garantiaVencendo = (ativos: Ativo[], hoje: string, dias = 30) =>
  ativos.filter((a) => a.status === "ativo" && (diasDeGarantia(a, hoje) ?? Infinity) <= dias).sort((x, y) => (x.garantiaAte! < y.garantiaAte! ? -1 : 1));

// ---------- entradas ----------

/** Aparelhos do diagrama que ainda não viraram ativo (Internet e "outro" ficam de fora). */
export function candidatosDoDiagrama(d: Diagrama, ativosDoProjeto: Ativo[]): { noId: string; tipo: TipoNo; nome: string }[] {
  const jaTem = new Set(ativosDoProjeto.map((a) => a.noId).filter(Boolean));
  return d.nos
    .filter((n) => !jaTem.has(n.id) && n.tipo !== "internet" && n.tipo !== "outro")
    .map((n) => ({ noId: n.id, tipo: n.tipo, nome: n.rotulo || TIPOS_NO[n.tipo].nome }));
}

export interface HostDescoberto { ip: string; mac: string; fabricante: string }

/**
 * Lê o XML do Nmap (-oX). Só IP, MAC e fabricante da placa. O nome do aparelho (hostname) é DESCARTADO:
 * costuma trazer nome de pessoa ("iPhone-da-Maria") e não serve ao inventário (minimização, LGPD).
 */
export function lerNmapXml(xml: string): HostDescoberto[] {
  exigir(/<nmaprun[\s>]/.test(xml), "NMAP_INVALIDO", "Este arquivo não é um XML do Nmap (gere com nmap -oX arquivo.xml).");
  const hosts: HostDescoberto[] = [];
  for (const bloco of xml.match(/<host[\s>][\s\S]*?<\/host>/g) ?? []) {
    if (/<status state="down"/.test(bloco)) continue;
    const ip = /<address addr="([^"]+)" addrtype="ipv4"/.exec(bloco)?.[1];
    if (!ip) continue;
    const mac = /<address addr="([^"]+)" addrtype="mac"(?: vendor="([^"]*)")?/.exec(bloco);
    hosts.push({ ip, mac: mac ? normalizarMac(mac[1]) : "", fabricante: (mac?.[2] ?? "").replace(/&amp;/g, "&") });
  }
  return hosts;
}

// ---------- saída ----------

const campoCsv = (v: string) => {
  const s = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV com as colunas de importação do Snipe-IT (Asset Tag = etiqueta). */
export function inventarioCsv(ativos: Ativo[], nomeDoLocal: (id: string) => string): string {
  const cab = ["Asset Tag", "Item Name", "Category", "Manufacturer", "Model Name", "Serial Number", "Location", "Status", "Purchase Date", "Warranty Expires", "MAC Address", "IP Address", "Notes"];
  const linhas = ativos.map((a) =>
    [a.codigo, a.nome, TIPOS_NO[a.tipo].nome, a.fabricante, a.modelo, a.numeroSerie, nomeDoLocal(a.localId), NOMES_STATUS_ATIVO[a.status], a.instaladoEm ?? "", a.garantiaAte ?? "", a.mac, a.ip, a.observacoes]
      .map(campoCsv).join(","),
  );
  return [cab.join(","), ...linhas].join("\r\n") + "\r\n";
}
