import type { Diagrama, TipoNo } from "./diagrama";
import { TIPOS_NO } from "./diagrama";
import { exigir } from "./erros";

/**
 * Planta do local (imagem) com pontos marcados. Coordenadas dos pontos são frações (0 a 1) da imagem,
 * então não dependem do tamanho da tela. A escala vem de dois pontos com distância conhecida.
 */
export interface PontoPlanta { id: string; tipo: TipoNo; rotulo: string; x: number; y: number; noId?: string }
export interface Planta {
  id: string;
  nome: string;
  tipoMime: string;
  largura: number; // px da imagem
  altura: number;
  sha256: string;
  enviada: boolean;
  metrosPorPixel?: number;
  pontos: PontoPlanta[];
  criadaEm: string;
}
export type Coordenada = { x: number; y: number };

export const MAX_PLANTAS = 10;

const dentro = (c: Coordenada) => c.x >= 0 && c.x <= 1 && c.y >= 0 && c.y <= 1;

export function novaPlanta(d: Omit<Planta, "pontos" | "enviada" | "criadaEm" | "metrosPorPixel"> & { metrosPorPixel?: number }, quantasJa: number, agora: Date): Planta {
  exigir(quantasJa < MAX_PLANTAS, "PLANTA_LIMITE", `No máximo ${MAX_PLANTAS} plantas por projeto.`);
  exigir(d.largura > 0 && d.altura > 0 && d.tipoMime.startsWith("image/"), "PLANTA_INVALIDA", "A planta precisa ser uma imagem.");
  if (d.metrosPorPixel !== undefined) exigir(Number.isFinite(d.metrosPorPixel) && d.metrosPorPixel > 0, "ESCALA_INVALIDA", "Escala do desenho inválida.");
  const { metrosPorPixel, ...resto } = d;
  return { ...resto, ...(metrosPorPixel ? { metrosPorPixel } : {}), nome: d.nome.trim() || "Planta", pontos: [], enviada: false, criadaEm: agora.toISOString() };
}

/** Distância em pixels da imagem entre duas coordenadas fracionárias. */
export const pixels = (pl: Pick<Planta, "largura" | "altura">, a: Coordenada, b: Coordenada) =>
  Math.hypot((a.x - b.x) * pl.largura, (a.y - b.y) * pl.altura);

export function calibrar(pl: Planta, a: Coordenada, b: Coordenada, metros: number): Planta {
  exigir(dentro(a) && dentro(b), "PONTO_FORA_DA_PLANTA", "Marque os dois pontos dentro da planta.");
  exigir(Number.isFinite(metros) && metros > 0, "ESCALA_INVALIDA", "Informe a distância real em metros.");
  const px = pixels(pl, a, b);
  exigir(px >= 10, "ESCALA_INVALIDA", "Os dois pontos estão perto demais. Use uma medida maior (uma parede inteira, por exemplo).");
  return { ...pl, metrosPorPixel: metros / px };
}

export function marcarPonto(pl: Planta, ponto: PontoPlanta): Planta {
  exigir(dentro(ponto), "PONTO_FORA_DA_PLANTA", "O ponto precisa ficar dentro da planta.");
  exigir(ponto.tipo in TIPOS_NO, "PONTO_INVALIDO", "Tipo de ponto desconhecido.");
  // Sem nome: numera pelo que já está gravado ("Câmera IP 3"), não pelo que a tela via (toques rápidos repetiam o número).
  const rotulo = ponto.rotulo.trim() || proximoRotulo(pl, ponto.tipo);
  return { ...pl, pontos: [...pl.pontos.filter((p) => p.id !== ponto.id), { ...ponto, rotulo }] };
}

function proximoRotulo(pl: Planta, tipo: TipoNo): string {
  const nome = TIPOS_NO[tipo].nome;
  const usados = new Set(pl.pontos.map((p) => p.rotulo));
  let n = pl.pontos.filter((p) => p.tipo === tipo).length + 1;
  while (usados.has(`${nome} ${n}`)) n++;
  return `${nome} ${n}`;
}

export function alterarPonto(pl: Planta, id: string, d: Partial<Omit<PontoPlanta, "id">>): Planta {
  const atual = pl.pontos.find((p) => p.id === id);
  exigir(!!atual, "PONTO_INEXISTENTE", "Ponto não encontrado.");
  return marcarPonto(pl, { ...atual!, ...d, id });
}

export const removerPonto = (pl: Planta, id: string): Planta => ({ ...pl, pontos: pl.pontos.filter((p) => p.id !== id) });

/** Distância em linha reta entre dois pontos, em metros (precisa de escala). */
export function distancia(pl: Planta, aId: string, bId: string): number {
  exigir(!!pl.metrosPorPixel, "ESCALA_AUSENTE", "Calibre a escala da planta antes de medir.");
  const a = pl.pontos.find((p) => p.id === aId);
  const b = pl.pontos.find((p) => p.id === bId);
  exigir(!!a && !!b, "PONTO_INEXISTENTE", "Ponto não encontrado.");
  return Math.round(pixels(pl, a!, b!) * pl.metrosPorPixel! * 10) / 10;
}

/** Quantos pontos de cada tipo (legenda e conferência com o diagrama). */
export function contagem(pl: Planta): Partial<Record<TipoNo, number>> {
  const c: Partial<Record<TipoNo, number>> = {};
  for (const p of pl.pontos) c[p.tipo] = (c[p.tipo] ?? 0) + 1;
  return c;
}

/**
 * Leva para o diagrama os pontos que ainda não têm aparelho correspondente (cria o nó e guarda o vínculo).
 * Pontos já vinculados atualizam só o nome do aparelho. Nada é apagado do diagrama.
 */
export function levarAoDiagrama(pl: Planta, d: Diagrama, novoId: () => string): { planta: Planta; diagrama: Diagrama; criados: number } {
  const nos = [...d.nos];
  let criados = 0;
  const pontos = pl.pontos.map((p) => {
    const existente = p.noId ? nos.findIndex((n) => n.id === p.noId) : -1;
    if (existente >= 0) {
      if (p.rotulo) nos[existente] = { ...nos[existente], rotulo: p.rotulo };
      return p;
    }
    const id = novoId();
    nos.push({ id, tipo: p.tipo, rotulo: p.rotulo, x: Math.round(p.x * 900), y: Math.round(p.y * 600) });
    criados++;
    return { ...p, noId: id };
  });
  return { planta: { ...pl, pontos }, diagrama: { ...d, nos }, criados };
}

/**
 * Cabo estimado entre dois aparelhos do diagrama pela planta com escala:
 * linha reta × FATOR_CAMINHO (o cabo contorna paredes e passa por forro/eletroduto) + SOBRA_PONTAS
 * (subida e descida nas pontas e folga para crimpar). É estimativa: ajuste se souber o caminho real.
 * Sem planta com escala que tenha os dois aparelhos, devolve undefined.
 */
export const FATOR_CAMINHO = 1.3;
export const SOBRA_PONTAS = 3;
export function metragemEstimada(plantas: Planta[] | undefined, noA: string, noB: string): number | undefined {
  for (const pl of plantas ?? []) {
    if (!pl.metrosPorPixel) continue;
    const a = pl.pontos.find((p) => p.noId === noA);
    const b = pl.pontos.find((p) => p.noId === noB);
    if (a && b) return Math.ceil(pixels(pl, a, b) * pl.metrosPorPixel * FATOR_CAMINHO + SOBRA_PONTAS);
  }
  return undefined;
}
