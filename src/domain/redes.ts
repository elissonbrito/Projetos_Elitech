import { exigir, textoPreenchido } from "./erros";
import { vlanValida, type Ativo } from "./ativo";

/**
 * Plano de endereçamento simples (IPAM) do projeto: redes com VLAN, faixa (CIDR) e gateway.
 * Regras inspiradas no que o Packet Tracer ensina (docs/REA-ferramentas.md, 2.2):
 * VLAN de 1 a 4094, sub-redes sem sobreposição, gateway dentro da sub-rede, IP sem repetir.
 */
export interface RedeIp {
  id: string;
  nome: string; // ex.: "Câmeras"
  vlan?: number;
  cidr: string; // ex.: 192.168.10.0/24
  gateway: string;
}

const IPV4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
export const ipValido = (ip: string) => IPV4.test(ip.trim());
export const ipParaNumero = (ip: string) => ip.trim().split(".").reduce((n, o) => n * 256 + Number(o), 0);
const numeroParaIp = (n: number) => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join(".");

export interface Faixa { rede: number; broadcast: number; prefixo: number }

/** "192.168.10.0/24" → números da rede e do broadcast. O endereço precisa ser o da rede (não um host). */
export function lerCidr(cidr: string): Faixa {
  const m = /^\s*([\d.]+)\/(\d{1,2})\s*$/.exec(cidr);
  exigir(!!m && ipValido(m[1]) && Number(m[2]) >= 8 && Number(m[2]) <= 30, "REDE_CIDR", `Faixa inválida: ${cidr}. Use o formato 192.168.10.0/24 (de /8 a /30).`);
  const prefixo = Number(m![2]);
  const tamanho = 2 ** (32 - prefixo);
  const n = ipParaNumero(m![1]);
  const rede = n - (n % tamanho);
  exigir(rede === n, "REDE_CIDR", `${cidr} não é o início da faixa. O certo é ${numeroParaIp(rede)}/${prefixo}.`);
  return { rede, broadcast: rede + tamanho - 1, prefixo };
}

export const dentroDaFaixa = (f: Faixa, ip: string) => {
  const n = ipParaNumero(ip);
  return n >= f.rede && n <= f.broadcast;
};
const hostDaFaixa = (f: Faixa, ip: string) => dentroDaFaixa(f, ip) && ipParaNumero(ip) !== f.rede && ipParaNumero(ip) !== f.broadcast;
const sobrepoe = (a: Faixa, b: Faixa) => a.rede <= b.broadcast && b.rede <= a.broadcast;

/** Erros que impedem salvar o plano. */
export function validarRedes(redes: RedeIp[]): void {
  const faixas: { r: RedeIp; f: Faixa }[] = [];
  for (const r of redes) {
    exigir(textoPreenchido(r.nome), "REDE_SEM_NOME", "Dê um nome à rede (ex.: Câmeras).");
    if (r.vlan !== undefined) exigir(vlanValida(r.vlan), "REDE_VLAN", `${r.nome}: VLAN vai de 1 a 4094.`);
    const f = lerCidr(r.cidr);
    exigir(ipValido(r.gateway) && hostDaFaixa(f, r.gateway), "REDE_GATEWAY", `${r.nome}: o gateway ${r.gateway} precisa ser um endereço de host dentro de ${r.cidr.trim()}.`);
    for (const o of faixas) {
      exigir(!sobrepoe(o.f, f), "REDE_SOBREPOSTA", `${r.nome} (${r.cidr.trim()}) se sobrepõe a ${o.r.nome} (${o.r.cidr.trim()}).`);
      exigir(r.vlan === undefined || o.r.vlan !== r.vlan, "REDE_VLAN_REPETIDA", `A VLAN ${r.vlan} está em ${o.r.nome} e em ${r.nome}.`);
    }
    faixas.push({ r, f });
  }
}

export const limparRede = (r: RedeIp): RedeIp => ({
  id: r.id,
  nome: r.nome.trim(),
  ...(r.vlan !== undefined ? { vlan: r.vlan } : {}),
  cidr: r.cidr.trim(),
  gateway: r.gateway.trim(),
});

/** Conferências dos equipamentos contra o plano (avisos; não impedem salvar). */
export function conferirEnderecamento(redes: RedeIp[], ativos: Pick<Ativo, "codigo" | "nome" | "ip" | "vlan" | "tipo">[]): string[] {
  const alertas: string[] = [];
  const faixas = redes.map((r) => ({ r, f: lerCidr(r.cidr) }));
  const nome = (a: { codigo: string; nome: string }) => `${a.codigo} ${a.nome}`;
  const porIp = new Map<string, string[]>();
  for (const a of ativos.filter((x) => x.ip)) porIp.set(a.ip, [...(porIp.get(a.ip) ?? []), nome(a)]);
  for (const [ip, quem] of porIp) if (quem.length > 1) alertas.push(`IP ${ip} repetido: ${quem.join(", ")}.`);
  if (faixas.length === 0) return alertas;
  for (const a of ativos.filter((x) => x.ip)) {
    const daRede = faixas.find((x) => dentroDaFaixa(x.f, a.ip));
    if (!daRede) {
      alertas.push(`${nome(a)}: o IP ${a.ip} não está em nenhuma rede do plano.`);
      continue;
    }
    const { r, f } = daRede;
    if (ipParaNumero(a.ip) === f.rede || ipParaNumero(a.ip) === f.broadcast)
      alertas.push(`${nome(a)}: ${a.ip} é o endereço de rede ou de broadcast de ${r.nome}.`);
    if (a.ip === r.gateway && a.tipo !== "roteador") alertas.push(`${nome(a)} está com o IP do gateway de ${r.nome} (${r.gateway}).`);
    if (a.vlan !== undefined && r.vlan !== undefined && a.vlan !== r.vlan)
      alertas.push(`${nome(a)}: VLAN ${a.vlan}, mas o IP ${a.ip} é da rede ${r.nome} (VLAN ${r.vlan}).`);
  }
  return alertas;
}

/** Prefixo (/24) do IP pelo plano, para exportações (NetBox). */
export function prefixoDoIp(redes: RedeIp[], ip: string): number | undefined {
  for (const r of redes) {
    const f = lerCidr(r.cidr);
    if (dentroDaFaixa(f, ip)) return f.prefixo;
  }
  return undefined;
}
