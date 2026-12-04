import type { TipoNo } from "./diagrama";
import type { TipoItem } from "./projeto";

/**
 * Catálogo SUGERIDO (não é estoque nem preço): modelos de boa qualidade vendidos no Brasil, para preencher
 * fabricante/modelo/código sem digitar. Confira disponibilidade e preço no distribuidor.
 * `confianca`: ficha = ficha técnica/página do fabricante; loja = anúncio de loja; ranking = guia comercial (fraco).
 */
export type CategoriaCatalogo = "CFTV" | "Rede" | "Wi-Fi" | "Cabeamento" | "Energia" | "Alarme" | "Portão";
export type Confianca = "ficha" | "loja" | "ranking";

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
};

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
