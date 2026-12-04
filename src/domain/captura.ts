import { exigir } from "./erros";
import type { Chamado } from "./chamado";

/**
 * Captura de rede (Wireshark .pcapng/.pcap) anexada ao chamado.
 * Pode conter senhas e dados pessoais, então:
 * - é cifrada NO APARELHO com a chave do cofre (AES-GCM) antes de gravar; a nuvem só vê bytes cifrados;
 * - tem prazo curto: apaga sozinha em DIAS_CAPTURA dias (ou antes, à mão);
 * - não é analisada pela plataforma: só guardada e devolvida para abrir no Wireshark.
 */
export interface CapturaRede {
  id: string;
  nome: string;
  bytes: number;
  sha256: string; // do arquivo original (confere a integridade ao baixar)
  iv: string;
  criadaEm: string;
  expiraEm: string;
}

export const DIAS_CAPTURA = 30;
export const MAX_CAPTURAS = 5;
/** Limite do armazenamento (8 MB) menos a etiqueta do AES-GCM. */
export const MAX_BYTES_CAPTURA = 8 * 1024 * 1024 - 64;

const ASSINATURAS = [
  [0x0a, 0x0d, 0x0d, 0x0a], // pcapng
  [0xd4, 0xc3, 0xb2, 0xa1], [0xa1, 0xb2, 0xc3, 0xd4], // pcap
  [0x4d, 0x3c, 0xb2, 0xa1], [0xa1, 0xb2, 0x3c, 0x4d], // pcap com nanossegundos
];

export function validarArquivoCaptura(nome: string, bytes: Uint8Array): void {
  exigir(bytes.byteLength > 24, "CAPTURA_INVALIDA", "Arquivo vazio ou cortado.");
  exigir(ASSINATURAS.some((a) => a.every((b, i) => bytes[i] === b)), "CAPTURA_INVALIDA", "Este arquivo não é uma captura do Wireshark (.pcapng ou .pcap).");
  exigir(bytes.byteLength <= MAX_BYTES_CAPTURA, "CAPTURA_GRANDE", "A captura passa de 8 MB. No Wireshark, filtre só o necessário e use Arquivo → Exportar pacotes especificados.");
  exigir(nome.trim().length > 0, "CAPTURA_INVALIDA", "Arquivo sem nome.");
}

const b64 = (b: Uint8Array) => btoa(Array.from(b, (x) => String.fromCharCode(x)).join(""));
const deB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** O dado associado amarra a cifra à organização, ao chamado e à captura: trocar o arquivo de lugar não funciona. */
const associado = (organizacaoId: string, chamadoId: string, capturaId: string) => new TextEncoder().encode(`captura|${organizacaoId}|${chamadoId}|${capturaId}`);

export async function cifrarCaptura(chave: CryptoKey, ref: { organizacaoId: string; chamadoId: string; capturaId: string }, bytes: Uint8Array) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const cifra = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: associado(ref.organizacaoId, ref.chamadoId, ref.capturaId) }, chave, bytes as BufferSource);
  return { iv: b64(iv), cifra: new Uint8Array(cifra) };
}

export async function decifrarCaptura(chave: CryptoKey, ref: { organizacaoId: string; chamadoId: string; capturaId: string; iv: string }, cifra: Uint8Array): Promise<Uint8Array> {
  try {
    const claro = await crypto.subtle.decrypt({ name: "AES-GCM", iv: deB64(ref.iv), additionalData: associado(ref.organizacaoId, ref.chamadoId, ref.capturaId) }, chave, cifra as BufferSource);
    return new Uint8Array(claro);
  } catch {
    exigir(false, "CAPTURA_ADULTERADA", "Esta captura foi alterada ou não pertence a este cofre.");
    return new Uint8Array();
  }
}

export const caminhoDaCaptura = (c: Pick<Chamado, "organizacaoId" | "id">, capturaId: string) => `${c.organizacaoId}/${c.id}/capturas/${capturaId}`;

export function anexarCaptura(c: Chamado, captura: Omit<CapturaRede, "criadaEm" | "expiraEm">, agora: Date, dias = DIAS_CAPTURA): Chamado {
  const lista = c.capturas ?? [];
  exigir(lista.length < MAX_CAPTURAS, "CAPTURA_LIMITE", `No máximo ${MAX_CAPTURAS} capturas por chamado. Apague uma antes.`);
  const quando = agora.toISOString();
  const expiraEm = new Date(agora.getTime() + dias * 86_400_000).toISOString();
  return {
    ...c,
    capturas: [...lista, { ...captura, nome: captura.nome.trim().slice(0, 120), criadaEm: quando, expiraEm }],
    acompanhamentos: [...c.acompanhamentos, { quando, texto: `Captura de rede anexada (cifrada; apaga em ${expiraEm.slice(0, 10).split("-").reverse().join("/")}).`, tipo: "nota" }],
    atualizadoEm: quando,
  };
}

export function retirarCaptura(c: Chamado, capturaId: string, motivo: "removida" | "vencida", agora: Date): Chamado {
  exigir(!!c.capturas?.some((x) => x.id === capturaId), "CAPTURA_INEXISTENTE", "Captura não encontrada.");
  const quando = agora.toISOString();
  return {
    ...c,
    capturas: c.capturas!.filter((x) => x.id !== capturaId),
    acompanhamentos: [...c.acompanhamentos, { quando, texto: motivo === "vencida" ? "Captura de rede apagada (prazo de guarda vencido)." : "Captura de rede apagada.", tipo: "nota" }],
    atualizadoEm: quando,
  };
}

export const capturasVencidas = (c: Chamado, agora: Date) => (c.capturas ?? []).filter((x) => x.expiraEm <= agora.toISOString());
