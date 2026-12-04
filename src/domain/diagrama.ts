import { exigir } from "./erros";
import type { ItemCalculado, TipoItem } from "./projeto";

/** Diagrama de topologia do projeto: aparelhos (nós) e ligações com metragem. */
export type TipoNo =
  | "internet" | "roteador" | "switch" | "switch_poe" | "ap" | "camera" | "nvr"
  | "computador" | "servidor" | "impressora" | "nobreak" | "alarme" | "portao" | "outro";

export const TIPOS_NO: Record<TipoNo, { nome: string; icone: string; cor: string; portas?: number; item?: { tipo: TipoItem; descricao: string } }> = {
  internet: { nome: "Internet", icone: "☁", cor: "#5a626e" },
  roteador: { nome: "Roteador", icone: "⇄", cor: "#004f99", item: { tipo: "equipamento", descricao: "Roteador" } },
  switch: { nome: "Switch", icone: "▤", cor: "#00285a", portas: 8, item: { tipo: "equipamento", descricao: "Switch" } },
  switch_poe: { nome: "Switch PoE", icone: "▤", cor: "#00285a", portas: 8, item: { tipo: "equipamento", descricao: "Switch PoE" } },
  ap: { nome: "Access point", icone: "◉", cor: "#004f99", item: { tipo: "equipamento", descricao: "Access point Wi-Fi" } },
  camera: { nome: "Câmera IP", icone: "◎", cor: "#7a132e", item: { tipo: "equipamento", descricao: "Câmera IP" } },
  nvr: { nome: "Gravador (NVR)", icone: "▣", cor: "#7a132e", portas: 8, item: { tipo: "equipamento", descricao: "Gravador NVR" } },
  computador: { nome: "Computador", icone: "▭", cor: "#5a626e" },
  servidor: { nome: "Servidor", icone: "▥", cor: "#00285a", item: { tipo: "equipamento", descricao: "Servidor" } },
  impressora: { nome: "Impressora", icone: "▦", cor: "#5a626e" },
  nobreak: { nome: "Nobreak", icone: "⚡", cor: "#8a5a00", item: { tipo: "equipamento", descricao: "Nobreak" } },
  alarme: { nome: "Central de alarme", icone: "⚠", cor: "#b3261e", item: { tipo: "equipamento", descricao: "Central de alarme" } },
  portao: { nome: "Motor de portão", icone: "⇆", cor: "#5a626e", item: { tipo: "equipamento", descricao: "Motor de portão" } },
  outro: { nome: "Outro", icone: "◇", cor: "#5a626e" },
};

export type TipoLigacao = "utp" | "fibra" | "wifi";
export const TIPOS_LIGACAO: Record<TipoLigacao, string> = { utp: "Cabo UTP", fibra: "Fibra óptica", wifi: "Wi-Fi" };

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
      const estilo = `endArrow=none;html=1;strokeWidth=2;strokeColor=${l.tipo === "fibra" ? "#7a132e" : "#004f99"};${l.tipo === "wifi" ? "dashed=1;" : ""}`;
      const rotulo = l.tipo === "wifi" ? "Wi-Fi" : `${TIPOS_LIGACAO[l.tipo]} ${l.metros} m`;
      return `<mxCell id="${xml(l.id)}" value="${xml(rotulo)}" style="${estilo}" edge="1" parent="1" source="${xml(l.origem)}" target="${xml(l.destino)}"><mxGeometry relative="1" as="geometry"/></mxCell>`;
    }),
  ];
  return `<mxfile host="Elitech Projetos"><diagram id="topologia" name="${xml(titulo)}"><mxGraphModel><root>${celulas.join("")}</root></mxGraphModel></diagram></mxfile>\n`;
}
