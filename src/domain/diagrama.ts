import { exigir } from "./erros";
import type { ItemCalculado, TipoItem } from "./projeto";

/** Diagrama de topologia do projeto: aparelhos (nós) e ligações com metragem. */
export type TipoNo =
  | "internet" | "roteador" | "switch" | "switch_poe" | "ap" | "camera" | "nvr" | "camera_analogica" | "dvr"
  | "computador" | "servidor" | "impressora" | "nobreak" | "alarme" | "portao" | "outro";

export const TIPOS_NO: Record<TipoNo, { nome: string; icone: string; cor: string; portas?: number; item?: { tipo: TipoItem; descricao: string } }> = {
  internet: { nome: "Internet", icone: "☁", cor: "#5a626e" },
  roteador: { nome: "Roteador", icone: "⇄", cor: "#004f99", item: { tipo: "equipamento", descricao: "Roteador" } },
  switch: { nome: "Switch", icone: "▤", cor: "#00285a", portas: 8, item: { tipo: "equipamento", descricao: "Switch" } },
  switch_poe: { nome: "Switch PoE", icone: "▤", cor: "#00285a", portas: 8, item: { tipo: "equipamento", descricao: "Switch PoE" } },
  ap: { nome: "Access point", icone: "◉", cor: "#004f99", item: { tipo: "equipamento", descricao: "Access point Wi-Fi" } },
  camera: { nome: "Câmera IP", icone: "◎", cor: "#7a132e", item: { tipo: "equipamento", descricao: "Câmera IP" } },
  nvr: { nome: "Gravador (NVR)", icone: "▣", cor: "#7a132e", portas: 8, item: { tipo: "equipamento", descricao: "Gravador NVR" } },
  camera_analogica: { nome: "Câmera analógica (HD)", icone: "◍", cor: "#9c4a1a", item: { tipo: "equipamento", descricao: "Câmera analógica HD (HDCVI/AHD/TVI)" } },
  dvr: { nome: "Gravador (DVR)", icone: "▣", cor: "#9c4a1a", portas: 8, item: { tipo: "equipamento", descricao: "Gravador DVR" } },
  computador: { nome: "Computador", icone: "▭", cor: "#5a626e" },
  servidor: { nome: "Servidor", icone: "▥", cor: "#00285a", item: { tipo: "equipamento", descricao: "Servidor" } },
  impressora: { nome: "Impressora", icone: "▦", cor: "#5a626e" },
  nobreak: { nome: "Nobreak", icone: "⚡", cor: "#8a5a00", item: { tipo: "equipamento", descricao: "Nobreak" } },
  alarme: { nome: "Central de alarme", icone: "⚠", cor: "#b3261e", item: { tipo: "equipamento", descricao: "Central de alarme" } },
  portao: { nome: "Motor de portão", icone: "⇆", cor: "#5a626e", item: { tipo: "equipamento", descricao: "Motor de portão" } },
  outro: { nome: "Outro", icone: "◇", cor: "#5a626e" },
};

export type TipoLigacao = "utp" | "fibra" | "wifi" | "coaxial";
export const TIPOS_LIGACAO: Record<TipoLigacao, string> = { utp: "Cabo UTP", fibra: "Fibra óptica", wifi: "Wi-Fi", coaxial: "Cabo coaxial" };
export const COR_LIGACAO: Record<TipoLigacao, string> = { utp: "#004f99", fibra: "#7a132e", wifi: "#004f99", coaxial: "#9c4a1a" };

export interface No { id: string; tipo: TipoNo; rotulo: string; x: number; y: number; portas?: number }
export interface Ligacao { id: string; origem: string; destino: string; tipo: TipoLigacao; metros: number }
export interface Diagrama { nos: No[]; ligacoes: Ligacao[] }

export const diagramaVazio = (): Diagrama => ({ nos: [], ligacoes: [] });

export function validarEstrutura(d: Diagrama): void {
  const ids = new Set(d.nos.map((n) => n.id));
  exigir(ids.size === d.nos.length, "DIAGRAMA_INVALIDO", "Há aparelhos repetidos no diagrama.");
  for (const n of d.nos) exigir(n.tipo in TIPOS_NO, "DIAGRAMA_INVALIDO", "Tipo de aparelho desconhecido.");
  for (const l of d.ligacoes) {
    exigir(ids.has(l.origem) && ids.has(l.destino) && l.origem !== l.destino, "DIAGRAMA_INVALIDO", "Ligação com aparelho inexistente.");
    exigir(l.tipo in TIPOS_LIGACAO, "DIAGRAMA_INVALIDO", "Tipo de ligação desconhecido.");
    exigir(Number.isFinite(l.metros) && l.metros >= 0, "DIAGRAMA_INVALIDO", "Metragem inválida.");
  }
}

const nome = (n: No) => n.rotulo || TIPOS_NO[n.tipo].nome;

/** Conferências do desenho (não impedem salvar). */
export function conferirDiagrama(d: Diagrama): string[] {
  const alertas: string[] = [];
  const porId = new Map(d.nos.map((n) => [n.id, n]));
  const ligacoesDe = (id: string) => d.ligacoes.filter((l) => l.origem === id || l.destino === id);
  const vizinho = (l: Ligacao, id: string) => porId.get(l.origem === id ? l.destino : l.origem)!;
  for (const l of d.ligacoes) {
    if (l.tipo === "utp" && l.metros > 90) alertas.push(`${nome(porId.get(l.origem)!)} ↔ ${nome(porId.get(l.destino)!)}: ${l.metros} m de UTP passa de 90 m.`);
  }
  for (const n of d.nos) {
    const ls = ligacoesDe(n.id);
    if (ls.length === 0) alertas.push(`${nome(n)} está sem ligação.`);
    const portas = n.portas ?? TIPOS_NO[n.tipo].portas;
    const cabeadas = ls.filter((l) => l.tipo !== "wifi").length;
    if (portas && cabeadas > portas) alertas.push(`${nome(n)}: ${cabeadas} cabos para ${portas} portas.`);
    if (n.tipo === "camera_analogica" && ls.length > 0) {
      if (!ls.some((l) => vizinho(l, n.id).tipo === "dvr")) alertas.push(`${nome(n)}: câmera analógica vai direto ao DVR (coaxial ou UTP com balun).`);
      if (ls.some((l) => l.tipo === "fibra" || l.tipo === "wifi")) alertas.push(`${nome(n)}: câmera analógica não usa fibra nem Wi-Fi.`);
    }
    if (n.tipo !== "camera_analogica" && ls.some((l) => l.tipo === "coaxial") && !["dvr", "outro"].includes(n.tipo))
      alertas.push(`${nome(n)}: cabo coaxial só liga câmera analógica ao DVR.`);
    if ((n.tipo === "camera" || n.tipo === "ap") && ls.length > 0) {
      const alimentado = ls.some((l) => l.tipo === "utp" && ["switch_poe", "nvr"].includes(vizinho(l, n.id).tipo));
      if (!alimentado) alertas.push(`${nome(n)} não está ligado por UTP a um switch PoE ou ao gravador: vai precisar de fonte.`);
    }
  }
  return alertas;
}

const teto = (n: number) => Math.ceil(Math.round(n * 1e6) / 1e6);

/** Itens para o orçamento contados no desenho (origem "diagrama"). */
export function itensDoDiagrama(d: Diagrama, folgaCabo = 10): ItemCalculado[] {
  const itens: ItemCalculado[] = [];
  const contagem = new Map<TipoNo, number>();
  for (const n of d.nos) if (TIPOS_NO[n.tipo].item) contagem.set(n.tipo, (contagem.get(n.tipo) ?? 0) + 1);
  for (const [tipo, quantidade] of contagem) {
    const it = TIPOS_NO[tipo].item!;
    itens.push({ chave: `diagrama:${tipo}`, tipo: it.tipo, descricao: it.descricao, unidade: "un", quantidade });
  }
  const utp = d.ligacoes.filter((l) => l.tipo === "utp");
  const metrosUtp = utp.reduce((s, l) => s + l.metros, 0);
  if (metrosUtp > 0) {
    const total = teto(metrosUtp * (1 + folgaCabo / 100));
    itens.push({ chave: "diagrama:utp", tipo: "material", descricao: "Cabo de rede UTP (caixa 305 m)", unidade: "cx", quantidade: teto(total / 305), observacao: `${total} m previstos no diagrama` });
  }
  if (utp.length > 0) itens.push({ chave: "diagrama:rj45", tipo: "material", descricao: "Conector RJ45", unidade: "un", quantidade: teto(utp.length * 2 * 1.1) });
  const coaxiais = d.ligacoes.filter((l) => l.tipo === "coaxial");
  const metrosCoaxial = coaxiais.reduce((s, l) => s + l.metros, 0);
  if (metrosCoaxial > 0) {
    const total = teto(metrosCoaxial * (1 + folgaCabo / 100));
    itens.push({ chave: "diagrama:coaxial", tipo: "material", descricao: "Cabo coaxial bipolar 4 mm (rolo 100 m)", unidade: "rl", quantidade: teto(total / 100), observacao: `${total} m previstos no diagrama` });
  }
  if (coaxiais.length > 0) itens.push({ chave: "diagrama:bnc", tipo: "material", descricao: "Conector BNC", unidade: "un", quantidade: teto(coaxiais.length * 2 * 1.1) });
  const porId = new Map(d.nos.map((n) => [n.id, n]));
  const analogicaPorUtp = utp.filter((l) => [l.origem, l.destino].some((id) => porId.get(id)?.tipo === "camera_analogica"));
  if (analogicaPorUtp.length > 0) itens.push({ chave: "diagrama:balun", tipo: "material", descricao: "Balun (par)", unidade: "par", quantidade: analogicaPorUtp.length });
  const analogicas = d.nos.filter((n) => n.tipo === "camera_analogica").length;
  if (analogicas > 0) {
    itens.push({ chave: "diagrama:p4", tipo: "material", descricao: "Conector P4 (alimentação)", unidade: "un", quantidade: analogicas });
    itens.push({ chave: "diagrama:fonte12", tipo: "equipamento", descricao: "Fonte 12 V para câmera", unidade: "un", quantidade: analogicas, observacao: "ou uma fonte central (colmeia) com a soma das câmeras" });
  }
  const metrosFibra = d.ligacoes.filter((l) => l.tipo === "fibra").reduce((s, l) => s + l.metros, 0);
  if (metrosFibra > 0) itens.push({ chave: "diagrama:fibra", tipo: "material", descricao: "Cabo de fibra óptica", unidade: "m", quantidade: teto(metrosFibra * (1 + folgaCabo / 100)) });
  return itens;
}

const xml = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Arquivo .drawio (XML mxGraph sem compressão): abre no draw.io e de lá vai para PNG, PDF ou Visio. */
export function paraDrawio(d: Diagrama, titulo: string): string {
  const celulas = [
    '<mxCell id="0"/>',
    '<mxCell id="1" parent="0"/>',
    ...d.nos.map((n) => {
      const t = TIPOS_NO[n.tipo];
      const estilo = `rounded=1;whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=${t.cor};fontColor=#1e2430;strokeWidth=2;`;
      return `<mxCell id="${xml(n.id)}" value="${xml(`${nome(n)}\n(${t.nome})`)}" style="${estilo}" vertex="1" parent="1"><mxGeometry x="${Math.round(n.x)}" y="${Math.round(n.y)}" width="140" height="60" as="geometry"/></mxCell>`;
    }),
    ...d.ligacoes.map((l) => {
      const estilo = `endArrow=none;html=1;strokeWidth=2;strokeColor=${COR_LIGACAO[l.tipo]};${l.tipo === "wifi" ? "dashed=1;" : ""}`;
      const rotulo = l.tipo === "wifi" ? "Wi-Fi" : `${TIPOS_LIGACAO[l.tipo]} ${l.metros} m`;
      return `<mxCell id="${xml(l.id)}" value="${xml(rotulo)}" style="${estilo}" edge="1" parent="1" source="${xml(l.origem)}" target="${xml(l.destino)}"><mxGeometry relative="1" as="geometry"/></mxCell>`;
    }),
  ];
  return `<mxfile host="Elitech Projetos"><diagram id="topologia" name="${xml(titulo)}"><mxGraphModel><root>${celulas.join("")}</root></mxGraphModel></diagram></mxfile>\n`;
}

// ---------- importar .drawio (fase 10) ----------

const entidades = (t: string) =>
  t.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCharCode(parseInt(n, 16)))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
const atributos = (tag: string) => {
  const a: Record<string, string> = {};
  for (const m of tag.matchAll(/([\w:-]+)="([^"]*)"/g)) a[m[1]] = entidades(m[2]);
  return a;
};
/** Rótulo do draw.io pode ser HTML ("Câmera<br>(Câmera IP)"): vira texto com quebras de linha. */
const textoDoRotulo = (v: string) =>
  entidades(v.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(div|p)>/gi, "\n").replace(/<[^>]+>/g, ""))
    .split("\n").map((l) => l.trim()).filter(Boolean).join("\n");

const PALAVRAS_TIPO: [RegExp, TipoNo][] = [
  [/switch.*poe|poe.*switch/, "switch_poe"],
  [/\b(dvr|xvr|mhdx)\b/, "dvr"],
  [/\b(nvr|gravador|recorder)\b/, "nvr"],
  [/anal[oó]gic|hdcvi|\bahd\b|\btvi\b|\bvhd\b/, "camera_analogica"],
  [/c[aâ]mera|camera|\bcam\b|\bipc\b/, "camera"],
  [/\bswitch\b|\bsw\b/, "switch"],
  [/access ?point|\bap\b|wi-?fi|wireless/, "ap"],
  [/roteador|router|mikrotik|firewall|gateway/, "roteador"],
  [/internet|cloud|nuvem|\bwan\b|provedor/, "internet"],
  [/servidor|server|\bnas\b/, "servidor"],
  [/impressora|printer/, "impressora"],
  [/nobreak|\bups\b/, "nobreak"],
  [/alarme|alarm/, "alarme"],
  [/port[aã]o|\bgate\b/, "portao"],
  [/computador|\bpc\b|desktop|notebook|laptop|workstation/, "computador"],
];
const NOME_PARA_TIPO = new Map(Object.entries(TIPOS_NO).map(([k, v]) => [v.nome.toLowerCase(), k as TipoNo]));

function tipoDoAparelho(rotulo: string, estilo: string): { tipo: TipoNo; rotulo: string } {
  const linhas = rotulo.split("\n");
  // Arquivo gerado por nós: a última linha é "(Nome do tipo)".
  const ultima = /^\((.+)\)$/.exec(linhas[linhas.length - 1] ?? "")?.[1]?.toLowerCase();
  if (ultima && NOME_PARA_TIPO.has(ultima)) return { tipo: NOME_PARA_TIPO.get(ultima)!, rotulo: linhas.slice(0, -1).join(" ") };
  const texto = `${rotulo} ${estilo.replace(/mxgraph\./g, " ").replace(/[._;=]/g, " ")}`.toLowerCase();
  const achado = PALAVRAS_TIPO.find(([re]) => re.test(texto));
  return { tipo: achado ? achado[1] : "outro", rotulo: linhas.join(" ") };
}

function ligacaoDoRotulo(rotulo: string, estilo: string): { tipo: TipoLigacao; metros: number } {
  const t = `${rotulo} ${estilo}`.toLowerCase();
  const tipo: TipoLigacao = /fibra|fiber|\bfo\b|optic/.test(t) ? "fibra" : /coax|rg-?59|rg-?6\b|\bbnc\b/.test(t) ? "coaxial" : /wi-?fi|wireless|sem fio/.test(t) || /dashed=1/.test(estilo) ? "wifi" : "utp";
  const m = /(\d+(?:[.,]\d+)?)\s*m\b/.exec(rotulo.toLowerCase());
  return { tipo, metros: tipo === "wifi" || !m ? 0 : Number(m[1].replace(",", ".")) };
}

/** XML do diagrama: aceita o formato aberto e o compactado (deflate + base64) que o draw.io grava por padrão. */
async function xmlDoModelo(arquivo: string): Promise<string> {
  exigir(/<mxfile[\s>]|<mxGraphModel[\s>]/.test(arquivo), "DRAWIO_INVALIDO", "Este arquivo não é um diagrama do draw.io (.drawio).");
  const pagina = /<diagram\b[^>]*>([\s\S]*?)<\/diagram>/.exec(arquivo);
  if (!pagina || /<mxGraphModel[\s>]/.test(pagina[1])) return pagina ? pagina[1] : arquivo;
  try {
    const bytes = Uint8Array.from(atob(pagina[1].trim()), (c) => c.charCodeAt(0));
    const fluxo = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    return decodeURIComponent(await new Response(fluxo).text());
  } catch {
    exigir(false, "DRAWIO_INVALIDO", "Não consegui abrir a página compactada deste .drawio. No draw.io, use Arquivo → Propriedades → desmarque Compactado e salve de novo.");
    return "";
  }
}

export interface ResultadoDrawio { diagrama: Diagrama; ignorados: number }

/**
 * Lê um .drawio (1ª página): caixas viram aparelhos (o tipo vem do texto ou da forma), linhas entre
 * duas caixas viram ligações ("Cat6 35 m", "fibra 120 m", tracejada = Wi-Fi). Textos soltos e
 * linhas sem as duas pontas ficam de fora (contados em `ignorados`).
 */
export async function lerDrawio(arquivo: string, novoId: () => string): Promise<ResultadoDrawio> {
  const modelo = await xmlDoModelo(arquivo);
  type Celula = { id: string; valor: string; estilo: string; vertice: boolean; aresta: boolean; pai: string; origem?: string; destino?: string; x: number; y: number };
  const celulas: Celula[] = [];
  const blocos = modelo.match(/<(object|UserObject)\b[^>]*>[\s\S]*?<\/\1>|<mxCell\b[^>]*\/>|<mxCell\b[^>]*>[\s\S]*?<\/mxCell>/g) ?? [];
  for (const b of blocos) {
    const externo = atributos(/^<[^>]+>/.exec(b)![0]);
    const celula = b.startsWith("<mxCell") ? externo : atributos(/<mxCell\b[^>]*>/.exec(b)?.[0] ?? "");
    const geo = atributos(/<mxGeometry\b[^>]*>/.exec(b)?.[0] ?? "");
    celulas.push({
      id: externo.id ?? celula.id ?? "",
      valor: externo.label ?? celula.value ?? "",
      estilo: celula.style ?? "",
      vertice: celula.vertex === "1",
      aresta: celula.edge === "1",
      pai: celula.parent ?? "",
      origem: celula.source,
      destino: celula.target,
      x: Number(geo.x ?? 0) || 0,
      y: Number(geo.y ?? 0) || 0,
    });
  }
  const porId = new Map(celulas.map((c) => [c.id, c]));
  const posicao = (c: Celula, nivel = 0): { x: number; y: number } => {
    const pai = porId.get(c.pai);
    if (!pai || !pai.vertice || nivel > 10) return { x: c.x, y: c.y };
    const p = posicao(pai, nivel + 1);
    return { x: p.x + c.x, y: p.y + c.y };
  };
  const rotulosDeAresta = new Map<string, string>();
  for (const c of celulas) if (c.vertice && porId.get(c.pai)?.aresta) rotulosDeAresta.set(c.pai, `${rotulosDeAresta.get(c.pai) ?? ""} ${textoDoRotulo(c.valor)}`);

  const novoDe = new Map<string, string>();
  const nos: No[] = [];
  let ignorados = 0;
  for (const c of celulas.filter((x) => x.vertice && !porId.get(x.pai)?.aresta)) {
    const rotulo = textoDoRotulo(c.valor);
    const soTexto = /(^|;)text;|(^|;)(group|swimlane)(;|$)|shape=(table|partialRectangle)/.test(c.estilo);
    if (soTexto || (!rotulo && !/mxgraph/.test(c.estilo))) { ignorados++; continue; }
    const id = novoId();
    novoDe.set(c.id, id);
    const { tipo, rotulo: nome } = tipoDoAparelho(rotulo, c.estilo);
    const p = posicao(c);
    nos.push({ id, tipo, rotulo: nome.slice(0, 80), x: Math.round(p.x), y: Math.round(p.y) });
  }
  const ligacoes: Ligacao[] = [];
  for (const c of celulas.filter((x) => x.aresta)) {
    const origem = c.origem && novoDe.get(c.origem);
    const destino = c.destino && novoDe.get(c.destino);
    if (!origem || !destino || origem === destino) { ignorados++; continue; }
    ligacoes.push({ id: novoId(), origem, destino, ...ligacaoDoRotulo(`${textoDoRotulo(c.valor)} ${rotulosDeAresta.get(c.id) ?? ""}`, c.estilo) });
  }
  exigir(nos.length > 0, "DRAWIO_VAZIO", "Não achei aparelhos neste diagrama.");
  const diagrama = { nos, ligacoes };
  validarEstrutura(diagrama);
  return { diagrama, ignorados };
}

/** Junta o importado ao desenho atual, abaixo do que já existe (nada é apagado). */
export function acrescentarAoDiagrama(atual: Diagrama, novo: Diagrama): Diagrama {
  const base = atual.nos.length ? Math.max(...atual.nos.map((n) => n.y)) + 160 : 0;
  const topo = novo.nos.length ? Math.min(...novo.nos.map((n) => n.y)) : 0;
  return { nos: [...atual.nos, ...novo.nos.map((n) => ({ ...n, y: n.y - topo + base }))], ligacoes: [...atual.ligacoes, ...novo.ligacoes] };
}
