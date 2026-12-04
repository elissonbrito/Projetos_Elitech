import { exigir } from "./erros";

/**
 * Leitor de DXF em texto (LibreCAD, AutoCAD, QCAD), código próprio, sem biblioteca de terceiros.
 * Converte o desenho em linhas e textos no plano, já com os blocos (INSERT) aplicados, e lê a unidade
 * ($INSUNITS) para a planta já entrar com escala real.
 * Entidades: LINE, LWPOLYLINE, POLYLINE/VERTEX, CIRCLE, ARC, ELLIPSE, SPLINE, TEXT, MTEXT, INSERT.
 * Hachuras, cotas e imagens embutidas ficam de fora (não ajudam a marcar pontos).
 */
export interface PontoDxf { x: number; y: number }
export interface TextoDxf { x: number; y: number; altura: number; rotacao: number; texto: string }
export interface DesenhoDxf {
  /** Metros por unidade do desenho (mm = 0,001). Sem unidade no arquivo: undefined (calibre à mão). */
  metrosPorUnidade?: number;
  linhas: PontoDxf[][];
  textos: TextoDxf[];
  limites: { minX: number; minY: number; maxX: number; maxY: number };
}

/** Código $INSUNITS → metros. */
const UNIDADES: Record<number, number> = { 1: 0.0254, 2: 0.3048, 4: 0.001, 5: 0.01, 6: 1, 14: 0.1 };
export const MAX_SEGMENTOS = 300_000;
const PROFUNDIDADE_BLOCOS = 8;

type Par = [number, string];
interface Entidade { tipo: string; pares: Par[]; vertices?: Entidade[] }

function lerPares(texto: string): Par[] {
  exigir(!texto.startsWith("AutoCAD Binary DXF"), "DXF_BINARIO", "DXF binário não é aceito. No CAD, salve como DXF em texto (ASCII).");
  const linhas = texto.split(/\r?\n/);
  const pares: Par[] = [];
  for (let i = 0; i + 1 < linhas.length; i += 2) {
    const codigo = Number(linhas[i].trim());
    if (!Number.isInteger(codigo)) continue;
    pares.push([codigo, linhas[i + 1].trim()]);
  }
  exigir(pares.some(([c, v]) => c === 0 && v === "SECTION"), "DXF_INVALIDO", "Este arquivo não parece um DXF.");
  return pares;
}

/** Agrupa os pares em entidades (cada uma começa no código 0). POLYLINE junta seus VERTEX. */
function entidadesDe(pares: Par[]): Entidade[] {
  const lista: Entidade[] = [];
  let atual: Entidade | undefined;
  for (const p of pares) {
    if (p[0] === 0) {
      atual = { tipo: p[1], pares: [] };
      lista.push(atual);
    } else atual?.pares.push(p);
  }
  const saida: Entidade[] = [];
  for (let i = 0; i < lista.length; i++) {
    const e = lista[i];
    if (e.tipo === "POLYLINE") {
      e.vertices = [];
      while (i + 1 < lista.length && lista[i + 1].tipo === "VERTEX") e.vertices.push(lista[++i]);
      if (lista[i + 1]?.tipo === "SEQEND") i++;
    }
    saida.push(e);
  }
  return saida;
}

const num = (e: Entidade, codigo: number, padrao = 0) => {
  const v = e.pares.find(([c]) => c === codigo)?.[1];
  const n = v === undefined ? NaN : Number(v);
  return Number.isFinite(n) ? n : padrao;
};
const txt = (e: Entidade, codigo: number) => e.pares.find(([c]) => c === codigo)?.[1] ?? "";
const todos = (e: Entidade, codigo: number) => e.pares.filter(([c]) => c === codigo).map(([, v]) => Number(v));

function secoes(pares: Par[]): Map<string, Par[]> {
  const mapa = new Map<string, Par[]>();
  for (let i = 0; i < pares.length; i++) {
    if (pares[i][0] === 0 && pares[i][1] === "SECTION" && pares[i + 1]?.[0] === 2) {
      const nome = pares[i + 1][1];
      const inicio = i + 2;
      let fim = inicio;
      while (fim < pares.length && !(pares[fim][0] === 0 && pares[fim][1] === "ENDSEC")) fim++;
      mapa.set(nome, pares.slice(inicio, fim));
      i = fim;
    }
  }
  return mapa;
}

function arco(cx: number, cy: number, r: number, ini: number, fim: number): PontoDxf[] {
  let varredura = fim - ini;
  while (varredura <= 0) varredura += 2 * Math.PI;
  const passos = Math.max(8, Math.ceil((varredura / (2 * Math.PI)) * 64));
  return Array.from({ length: passos + 1 }, (_, k) => {
    const a = ini + (varredura * k) / passos;
    return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
  });
}

const textoMtext = (e: Entidade) =>
  (txt(e, 3) ? e.pares.filter(([c]) => c === 3).map(([, v]) => v).join("") : "") + txt(e, 1);
const limparMtext = (t: string) =>
  t.replace(/\\P/g, " ").replace(/\\[A-Za-z][^;\\]*;/g, "").replace(/[{}]/g, "").replace(/\\\\/g, "\\").trim();

type Transformar = (p: PontoDxf) => PontoDxf;

export function lerDxf(texto: string): DesenhoDxf {
  const pares = lerPares(texto);
  const sec = secoes(pares);
  const cabecalho = sec.get("HEADER") ?? [];
  const iUn = cabecalho.findIndex(([c, v]) => c === 9 && v === "$INSUNITS");
  const unidade = iUn >= 0 ? Number(cabecalho[iUn + 1]?.[1]) : 0;

  const blocos = new Map<string, { base: PontoDxf; entidades: Entidade[] }>();
  const doBloco = entidadesDe(sec.get("BLOCKS") ?? []);
  for (let i = 0; i < doBloco.length; i++) {
    if (doBloco[i].tipo !== "BLOCK") continue;
    const b = doBloco[i];
    const ents: Entidade[] = [];
    while (i + 1 < doBloco.length && doBloco[i + 1].tipo !== "ENDBLK") ents.push(doBloco[++i]);
    blocos.set(txt(b, 2), { base: { x: num(b, 10), y: num(b, 20) }, entidades: ents });
  }

  const linhas: PontoDxf[][] = [];
  const textos: TextoDxf[] = [];
  let segmentos = 0;
  const addLinha = (pts: PontoDxf[], t: Transformar) => {
    if (pts.length < 2) return;
    segmentos += pts.length - 1;
    exigir(segmentos <= MAX_SEGMENTOS, "DXF_PESADO", "Desenho pesado demais para o celular. No CAD, deixe só as camadas de paredes e salve de novo.");
    linhas.push(pts.map(t));
  };

  const desenhar = (ents: Entidade[], t: Transformar, escala: number, rot: number, nivel: number) => {
    for (const e of ents) {
      switch (e.tipo) {
        case "LINE":
          addLinha([{ x: num(e, 10), y: num(e, 20) }, { x: num(e, 11), y: num(e, 21) }], t);
          break;
        case "LWPOLYLINE": {
          const xs = todos(e, 10);
          const ys = todos(e, 20);
          const pts = xs.map((x, k) => ({ x, y: ys[k] ?? 0 }));
          if (num(e, 70) & 1 && pts.length > 2) pts.push(pts[0]);
          addLinha(pts, t);
          break;
        }
        case "POLYLINE": {
          const pts = (e.vertices ?? []).map((v) => ({ x: num(v, 10), y: num(v, 20) }));
          if (num(e, 70) & 1 && pts.length > 2) pts.push(pts[0]);
          addLinha(pts, t);
          break;
        }
        case "CIRCLE":
          addLinha(arco(num(e, 10), num(e, 20), num(e, 40), 0, 2 * Math.PI), t);
          break;
        case "ARC":
          addLinha(arco(num(e, 10), num(e, 20), num(e, 40), (num(e, 50) * Math.PI) / 180, (num(e, 51) * Math.PI) / 180), t);
          break;
        case "ELLIPSE": {
          const [cx, cy, mx, my, razao] = [num(e, 10), num(e, 20), num(e, 11), num(e, 21), num(e, 40, 1)];
          const [ini, fim] = [num(e, 41, 0), num(e, 42, 2 * Math.PI)];
          const ang = Math.atan2(my, mx);
          const a = Math.hypot(mx, my);
          const b = a * razao;
          const passos = 64;
          let varr = fim - ini;
          if (varr <= 0) varr += 2 * Math.PI;
          addLinha(Array.from({ length: passos + 1 }, (_, k) => {
            const u = ini + (varr * k) / passos;
            const [px, py] = [a * Math.cos(u), b * Math.sin(u)];
            return { x: cx + px * Math.cos(ang) - py * Math.sin(ang), y: cy + px * Math.sin(ang) + py * Math.cos(ang) };
          }), t);
          break;
        }
        case "SPLINE": {
          // Aproximação: passa pelos pontos de ajuste (11/21) ou, sem eles, pelos de controle (10/20).
          const [fx, fy] = [todos(e, 11), todos(e, 21)];
          const [cx, cy] = [todos(e, 10), todos(e, 20)];
          const usar = fx.length >= 2 ? fx.map((x, k) => ({ x, y: fy[k] ?? 0 })) : cx.map((x, k) => ({ x, y: cy[k] ?? 0 }));
          addLinha(usar, t);
          break;
        }
        case "TEXT":
        case "MTEXT": {
          const conteudo = e.tipo === "MTEXT" ? limparMtext(textoMtext(e)) : txt(e, 1).trim();
          if (!conteudo) break;
          const p = t({ x: num(e, 10), y: num(e, 20) });
          textos.push({ ...p, altura: num(e, 40, 1) * escala, rotacao: num(e, 50) + rot, texto: conteudo.slice(0, 120) });
          break;
        }
        case "INSERT": {
          const bloco = blocos.get(txt(e, 2));
          if (!bloco || nivel >= PROFUNDIDADE_BLOCOS) break;
          const [ix, iy, sx, sy, r] = [num(e, 10), num(e, 20), num(e, 41, 1), num(e, 42, 1), num(e, 50)];
          const rad = (r * Math.PI) / 180;
          const [cos, sin] = [Math.cos(rad), Math.sin(rad)];
          const local: Transformar = (p) => {
            const x = (p.x - bloco.base.x) * sx;
            const y = (p.y - bloco.base.y) * sy;
            return t({ x: ix + x * cos - y * sin, y: iy + x * sin + y * cos });
          };
          desenhar(bloco.entidades, local, escala * Math.abs(sy), rot + r, nivel + 1);
          break;
        }
      }
    }
  };
  desenhar(entidadesDe(sec.get("ENTITIES") ?? []), (p) => p, 1, 0, 0);
  exigir(linhas.length > 0, "DXF_VAZIO", "Não achei linhas neste DXF.");

  // Laço simples: Math.min(...lista) estoura a pilha com centenas de milhares de pontos.
  const limites = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const incluir = (p: PontoDxf) => {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
    if (p.x < limites.minX) limites.minX = p.x;
    if (p.y < limites.minY) limites.minY = p.y;
    if (p.x > limites.maxX) limites.maxX = p.x;
    if (p.y > limites.maxY) limites.maxY = p.y;
  };
  for (const l of linhas) for (const p of l) incluir(p);
  for (const t of textos) incluir(t);
  exigir(limites.maxX > limites.minX && limites.maxY > limites.minY, "DXF_VAZIO", "O desenho não tem largura e altura.");
  return { ...(UNIDADES[unidade] ? { metrosPorUnidade: UNIDADES[unidade] } : {}), linhas, textos, limites };
}

/** Tamanho da imagem e escala: o lado maior vira `maxPx`; com unidade conhecida, sai metros por pixel. */
export function enquadrar(d: DesenhoDxf, maxPx = 2400) {
  const larguraU = d.limites.maxX - d.limites.minX;
  const alturaU = d.limites.maxY - d.limites.minY;
  const margem = 0.02;
  const pxPorUnidade = (maxPx * (1 - 2 * margem)) / Math.max(larguraU, alturaU);
  const largura = Math.max(1, Math.round(larguraU * pxPorUnidade / (1 - 2 * margem)));
  const altura = Math.max(1, Math.round(alturaU * pxPorUnidade / (1 - 2 * margem)));
  const offX = (largura - larguraU * pxPorUnidade) / 2;
  const offY = (altura - alturaU * pxPorUnidade) / 2;
  /** Coordenada do desenho → pixel (y para baixo). */
  const paraPixel = (p: PontoDxf) => ({ x: offX + (p.x - d.limites.minX) * pxPorUnidade, y: altura - offY - (p.y - d.limites.minY) * pxPorUnidade });
  return { largura, altura, pxPorUnidade, paraPixel, ...(d.metrosPorUnidade ? { metrosPorPixel: d.metrosPorUnidade / pxPorUnidade } : {}) };
}
