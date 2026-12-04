import { TIPOS_NO, type Diagrama, type TipoNo } from "./diagrama";
import { exigir, textoPreenchido } from "./erros";

/** Inventário de ativos instalados no cliente. A etiqueta (AT-0001) vai no QR colado no equipamento. */
export type StatusAtivo = "ativo" | "manutencao" | "substituido" | "descartado";
export const NOMES_STATUS_ATIVO: Record<StatusAtivo, string> = { ativo: "Em uso", manutencao: "Em manutenção", substituido: "Substituído", descartado: "Descartado" };

export interface EventoAtivo { quando: string; evento: string }

/** Como a Elitech acessa o equipamento de fora. Só o identificador público: senha e chave privada vão no cofre. */
export type TipoAcesso = "tailscale" | "headscale" | "wireguard" | "rustdesk" | "outro";
export const NOMES_ACESSO: Record<TipoAcesso, string> = {
  tailscale: "Tailscale", headscale: "Headscale (Tailscale próprio)", wireguard: "WireGuard", rustdesk: "RustDesk", outro: "Outro",
};
export interface AcessoRemoto { tipo: TipoAcesso; identificador: string }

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
  /** VLAN do equipamento (1 a 4094), para conferir com o plano de endereçamento. */
  vlan?: number;
  acesso?: AcessoRemoto;
  instaladoEm?: string; // AAAA-MM-DD
  garantiaAte?: string; // AAAA-MM-DD
  status: StatusAtivo;
  observacoes: string;
  historico: EventoAtivo[];
  criadoEm: string;
  atualizadoEm: string;
}

export type DadosAtivo = Partial<Pick<Ativo, "fabricante" | "modelo" | "numeroSerie" | "mac" | "ip" | "firmware" | "instaladoEm" | "garantiaAte" | "observacoes" | "projetoId" | "noId">> & {
  /** null apaga. */
  vlan?: number | null;
  acesso?: AcessoRemoto | null;
} &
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
  if (d.vlan !== undefined && d.vlan !== null) exigir(vlanValida(d.vlan), "ATIVO_VLAN", "VLAN vai de 1 a 4094.");
  if (d.acesso) validarAcesso(d.acesso);
}

export const vlanValida = (v: number) => Number.isInteger(v) && v >= 1 && v <= 4094;

/** Chave do WireGuard (32 bytes em base64) ou texto com cara de senha: recusa e manda para o cofre. */
const PARECE_CHAVE = /^[A-Za-z0-9+/]{42,43}=$/;
function validarAcesso(a: AcessoRemoto) {
  exigir(a.tipo in NOMES_ACESSO, "ATIVO_ACESSO", "Tipo de acesso desconhecido.");
  const id = a.identificador.trim();
  exigir(id.length > 0 && id.length <= 100, "ATIVO_ACESSO", "Informe o identificador (nome do nó, ID do RustDesk ou IP da VPN).");
  exigir(!PARECE_CHAVE.test(id) && !/senha|password|privatekey|private key/i.test(id), "ATIVO_ACESSO_SEGREDO",
    "Isto parece uma chave ou senha. Guarde no cofre; aqui vai só o identificador.");
}

const acessoLimpo = (a: AcessoRemoto): AcessoRemoto => ({ tipo: a.tipo, identificador: a.identificador.trim() });
/** Aplica VLAN e acesso: undefined mantém, null apaga. */
function camposDeRede(a: Partial<Ativo>, d: Partial<DadosAtivo>): Partial<Ativo> {
  const r: Partial<Ativo> = { ...a };
  if (d.vlan === null) delete r.vlan;
  else if (d.vlan !== undefined) r.vlan = d.vlan;
  if (d.acesso === null) delete r.acesso;
  else if (d.acesso !== undefined) r.acesso = acessoLimpo(d.acesso);
  return r;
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
  return camposDeRede({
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
  }, d) as Ativo;
}

export function editarAtivo(a: Ativo, d: Partial<Omit<DadosAtivo, "clienteId">>, agora: Date): Ativo {
  validar(d);
  const quando = agora.toISOString();
  const { instaladoEm, garantiaAte, localId, tipo } = d;
  return camposDeRede({
    ...a,
    ...limpar(d),
    ...(tipo ? { tipo } : {}),
    ...(localId ? { localId } : {}),
    ...(instaladoEm !== undefined ? { instaladoEm: instaladoEm || undefined } : {}),
    ...(garantiaAte !== undefined ? { garantiaAte: garantiaAte || undefined } : {}),
    historico: [...a.historico, { quando, evento: "Dados atualizados" }],
    atualizadoEm: quando,
  }, d) as Ativo;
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

// ---------- Fing (fase 10) ----------

const semAcento = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const COLUNAS_IP = ["ip", "ip address", "ipaddress", "endereco ip", "address", "ipv4"];
const COLUNAS_MAC = ["mac", "mac address", "macaddress", "hardware address", "hardwareaddress", "endereco mac"];
const COLUNAS_FABRICANTE = ["vendor", "make", "brand", "manufacturer", "fabricante", "marca"];

/** Divide uma linha de CSV respeitando aspas. */
function celulas(linha: string, sep: string): string[] {
  const saida: string[] = [];
  let atual = "";
  let aspas = false;
  for (let i = 0; i < linha.length; i++) {
    const c = linha[i];
    if (c === '"' && aspas && linha[i + 1] === '"') { atual += '"'; i++; }
    else if (c === '"') aspas = !aspas;
    else if (c === sep && !aspas) { saida.push(atual); atual = ""; }
    else atual += c;
  }
  saida.push(atual);
  return saida.map((x) => x.trim());
}

const hostValido = (ip: string, mac: string, fabricante: string): HostDescoberto | undefined => {
  if (!IPV4.test(ip.trim())) return undefined;
  const m = mac.trim();
  return { ip: ip.trim(), mac: MAC.test(m) ? normalizarMac(m) : "", fabricante: fabricante.trim() };
};

/**
 * Exportação do Fing (CSV ou JSON). Só IP, MAC e fabricante: o nome do aparelho é DESCARTADO,
 * pelo mesmo motivo do Nmap (costuma ter nome de pessoa). As colunas são reconhecidas pelo nome.
 */
export function lerFing(texto: string): HostDescoberto[] {
  const t = texto.replace(/^﻿/, "").trim();
  if (t.startsWith("[") || t.startsWith("{")) {
    let dados: unknown;
    try { dados = JSON.parse(t); } catch { exigir(false, "FING_INVALIDO", "JSON do Fing ilegível."); }
    const lista = Array.isArray(dados) ? dados : ((dados as Record<string, unknown>).devices ?? (dados as Record<string, unknown>).hosts);
    exigir(Array.isArray(lista), "FING_INVALIDO", "Não achei a lista de aparelhos neste JSON do Fing.");
    const campo = (o: Record<string, unknown>, nomes: string[]) => {
      const k = Object.keys(o).find((x) => nomes.includes(semAcento(x).replace(/[_-]/g, " ").replace(/\s+/g, " ")) || nomes.includes(semAcento(x)));
      return k ? String(o[k] ?? "") : "";
    };
    return (lista as Record<string, unknown>[])
      .map((o) => hostValido(campo(o, COLUNAS_IP), campo(o, COLUNAS_MAC), campo(o, COLUNAS_FABRICANTE)))
      .filter((h): h is HostDescoberto => !!h);
  }
  const linhas = t.split(/\r?\n/).filter((l) => l.trim());
  exigir(linhas.length > 0, "FING_INVALIDO", "Arquivo vazio.");
  const sep = (linhas[0].match(/;/g)?.length ?? 0) > (linhas[0].match(/,/g)?.length ?? 0) ? ";" : ",";
  const cab = celulas(linhas[0], sep).map(semAcento);
  const iIp = cab.findIndex((c) => COLUNAS_IP.includes(c));
  exigir(iIp >= 0, "FING_INVALIDO", "Não achei a coluna de IP. Exporte do Fing em CSV com o cabeçalho.");
  const iMac = cab.findIndex((c) => COLUNAS_MAC.includes(c));
  const iFab = cab.findIndex((c) => COLUNAS_FABRICANTE.includes(c));
  return linhas.slice(1)
    .map((l) => celulas(l, sep))
    .map((c) => hostValido(c[iIp] ?? "", iMac >= 0 ? c[iMac] ?? "" : "", iFab >= 0 ? c[iFab] ?? "" : ""))
    .filter((h): h is HostDescoberto => !!h);
}

/** Reconhece o arquivo: XML do Nmap ou exportação do Fing. */
export const lerVarredura = (texto: string): { origem: "Nmap" | "Fing"; hosts: HostDescoberto[] } =>
  /<nmaprun[\s>]/.test(texto) ? { origem: "Nmap", hosts: lerNmapXml(texto) } : { origem: "Fing", hosts: lerFing(texto) };

// ---------- NetBox (fase 10) ----------

const STATUS_NETBOX: Record<StatusAtivo, string> = { ativo: "active", manutencao: "offline", substituido: "inventory", descartado: "decommissioning" };

/**
 * CSV para o importador do NetBox (Devices → Import). Antes de importar, o NetBox precisa ter
 * os fabricantes, tipos de aparelho (modelo), funções (role) e sites (local) com os mesmos nomes.
 */
export function netboxDispositivosCsv(ativos: Ativo[], nomeDoLocal: (id: string) => string): string {
  const cab = ["name", "role", "manufacturer", "device_type", "site", "status", "serial", "asset_tag", "description"];
  const linhas = ativos.map((a) =>
    [a.nome, TIPOS_NO[a.tipo].nome, a.fabricante || "Genérico", a.modelo || TIPOS_NO[a.tipo].nome, nomeDoLocal(a.localId), STATUS_NETBOX[a.status], a.numeroSerie, a.codigo, a.observacoes]
      .map(campoCsv).join(","),
  );
  return [cab.join(","), ...linhas].join("\r\n") + "\r\n";
}

/** CSV de endereços IP (IPAM → IP Addresses → Import). O prefixo vem do plano de endereçamento; sem plano, /32. */
export function netboxIpsCsv(ativos: Ativo[], prefixo: (ip: string) => number | undefined): string {
  const cab = ["address", "status", "description"];
  const linhas = ativos.filter((a) => a.ip).map((a) => [`${a.ip}/${prefixo(a.ip) ?? 32}`, "active", `${a.codigo} ${a.nome}`].map(campoCsv).join(","));
  return [cab.join(","), ...linhas].join("\r\n") + "\r\n";
}
