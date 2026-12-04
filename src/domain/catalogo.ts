import type { TipoNo } from "./diagrama";
import type { TipoItem } from "./projeto";
import { exigir } from "./erros";

/**
 * Catálogo SUGERIDO (não é estoque nem preço): modelos de boa qualidade vendidos no Brasil, para preencher
 * fabricante/modelo/código sem digitar. Confira disponibilidade e preço no distribuidor.
 * `confianca`: ficha = ficha técnica/página do fabricante; loja = anúncio de loja; ranking = guia comercial (fraco).
 */
export type CategoriaCatalogo = "CFTV" | "Rede" | "Wi-Fi" | "Cabeamento" | "Energia" | "Alarme" | "Portão";
export type Confianca = "ficha" | "loja" | "ranking" | "netbox";

export interface ItemCatalogo {
  id: string;
  categoria: CategoriaCatalogo;
  tipoItem: TipoItem;
  tipoNo?: TipoNo;
  fabricante: string;
  modelo: string;
  codigo: string; // código do fabricante, quando confirmado
  unidade: string;
  /** Só o que foi confirmado na fonte. */
  especificacoes: string;
  quandoUsar: string;
  confianca: Confianca;
  fonte: string;
}

export const NOMES_CONFIANCA: Record<Confianca, string> = {
  ficha: "conferido na ficha do fabricante",
  loja: "conferido em anúncio de loja",
  ranking: "só guias comerciais: confirme",
  netbox: "biblioteca aberta do NetBox (CC0)",
};

/** Modelo importado da NetBox Device Type Library, guardado por organização. */
export type ItemCatalogoImportado = ItemCatalogo & { organizacaoId: string; criadoEm: string; atualizadoEm: string };

export const CATEGORIAS_CATALOGO: CategoriaCatalogo[] = ["CFTV", "Rede", "Wi-Fi", "Cabeamento", "Energia", "Alarme", "Portão"];

const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
const textoDe = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v).trim() : "");

/**
 * Lê um "device type" da biblioteca do NetBox (YAML já convertido em objeto):
 * fabricante, modelo, código, altura em U, portas de rede, portas PoE e consumo máximo.
 */
export function itemDoDeviceType(
  dt: unknown,
  escolha: { categoria: CategoriaCatalogo; tipoNo?: TipoNo; tipoItem?: TipoItem },
  ids: { id: string; organizacaoId: string },
  agora: Date,
): ItemCatalogoImportado {
  exigir(!!dt && typeof dt === "object" && !Array.isArray(dt), "NETBOX_INVALIDO", "Arquivo não é um tipo de aparelho do NetBox (YAML).");
  const o = dt as Record<string, unknown>;
  const fabricante = textoDe(o.manufacturer);
  const modelo = textoDe(o.model);
  exigir(fabricante.length > 0 && modelo.length > 0, "NETBOX_INVALIDO", "O YAML precisa ter manufacturer e model.");
  exigir(CATEGORIAS_CATALOGO.includes(escolha.categoria), "NETBOX_INVALIDO", "Escolha a categoria.");
  const interfaces = Array.isArray(o.interfaces) ? (o.interfaces as Record<string, unknown>[]) : [];
  const fisicas = interfaces.filter((i) => !/virtual|lag/.test(textoDe(i.type)));
  const poe = interfaces.filter((i) => textoDe(i.poe_mode) === "pse").length;
  const alimentadoPoe = interfaces.some((i) => textoDe(i.poe_mode) === "pd");
  const consumo = (Array.isArray(o["power-ports"]) ? (o["power-ports"] as Record<string, unknown>[]) : [])
    .reduce((s, p) => s + (numero(p.maximum_draw) ?? 0), 0);
  const u = numero(o.u_height);
  const espec = [
    fisicas.length ? `${fisicas.length} porta(s) de rede` : "",
    poe ? `${poe} com PoE` : "",
    alimentadoPoe ? "alimentado por PoE" : "",
    u ? `${String(u).replace(".", ",")} U` : "",
    consumo ? `consumo máx. ${consumo} W` : "",
  ].filter(Boolean).join("; ");
  const quando = agora.toISOString();
  return {
    ...ids,
    categoria: escolha.categoria,
    tipoItem: escolha.tipoItem ?? "equipamento",
    ...(escolha.tipoNo ? { tipoNo: escolha.tipoNo } : {}),
    fabricante,
    modelo,
    codigo: textoDe(o.part_number),
    unidade: "un",
    especificacoes: espec || "sem especificação no arquivo",
    quandoUsar: textoDe(o.comments).slice(0, 200),
    confianca: "netbox",
    fonte: `NetBox Device Type Library: ${fabricante}/${textoDe(o.slug) || modelo}`,
    criadoEm: quando,
    atualizadoEm: quando,
  };
}

const sem = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Busca por termos (todos precisam aparecer), sem acento e sem maiúsculas. */
export function buscarNoCatalogo(catalogo: ItemCatalogo[], termo: string, filtro: { categoria?: CategoriaCatalogo; tipoNo?: TipoNo } = {}): ItemCatalogo[] {
  const termos = sem(termo).split(/\s+/).filter(Boolean);
  return catalogo.filter((i) => {
    if (filtro.categoria && i.categoria !== filtro.categoria) return false;
    if (filtro.tipoNo && i.tipoNo !== filtro.tipoNo) return false;
    const texto = sem([i.categoria, i.fabricante, i.modelo, i.codigo, i.especificacoes, i.quandoUsar].join(" "));
    return termos.every((t) => texto.includes(t));
  });
}

/** Descrição pronta para a lista do orçamento. */
export const descricaoDoItem = (i: ItemCatalogo) => `${i.modelo} · ${i.especificacoes.split(";")[0]}`;
