import { exigir, textoPreenchido } from "./erros";
import type { Diagrama, TipoNo } from "./diagrama";
import type { ItemCalculado } from "./projeto";

/**
 * Montagem de rack (fase 11): rack de parede ou de piso, com os equipamentos em posições de U.
 * A contagem de U segue o padrão EIA-310: U1 é a de baixo.
 * Regras da montagem automática (docs/fases/fase-11.md):
 * - em cima: DIO (chegada da fibra) e roteador;
 * - no meio: patch panel, organizador e switch alternados (patch cords curtos);
 * - depois: gravadores e servidores, com 1U livre acima de cada um para ventilar;
 * - embaixo: nobreak (peso) e a régua de tomadas logo acima;
 * - cerca de 25% livre para crescer.
 */
export type TipoRack = "parede" | "piso";
export const NOMES_TIPO_RACK: Record<TipoRack, string> = { parede: "Rack de parede", piso: "Rack de piso (em pé)" };
export const TAMANHOS_RACK: Record<TipoRack, number[]> = { parede: [4, 5, 6, 8, 10, 12, 16, 20], piso: [20, 24, 28, 32, 36, 40, 44, 47] };
export const PROFUNDIDADES_RACK: Record<TipoRack, number[]> = { parede: [350, 450, 570], piso: [600, 800, 1000] };
export const FOLGA_RACK = 0.25;
export const PORTAS_PATCH_PANEL = 24;
export const MAX_RACKS = 10;
export const MAX_ITENS_RACK = 60;

export type TipoItemRack =
  | "dio" | "roteador" | "patch_panel" | "organizador" | "switch" | "switch_poe"
  | "nvr" | "dvr" | "servidor" | "bandeja" | "regua" | "nobreak" | "outro";

type Zona = "topo" | "rede" | "equipamentos" | "base";
export const TIPOS_ITEM_RACK: Record<TipoItemRack, { nome: string; u: number; zona: Zona; quente?: boolean; consumoW?: number; bandeja?: boolean; cor: string }> = {
  dio: { nome: "DIO (fibra)", u: 1, zona: "topo", cor: "#7a132e" },
  roteador: { nome: "Roteador", u: 1, zona: "topo", consumoW: 15, cor: "#004f99" },
  patch_panel: { nome: "Patch panel 24 portas", u: 1, zona: "rede", cor: "#5a626e" },
  organizador: { nome: "Organizador de cabos", u: 1, zona: "rede", cor: "#a0a7b1" },
  switch: { nome: "Switch", u: 1, zona: "rede", consumoW: 15, cor: "#00285a" },
  switch_poe: { nome: "Switch PoE", u: 1, zona: "rede", consumoW: 130, quente: true, cor: "#00285a" },
  nvr: { nome: "Gravador NVR", u: 2, zona: "equipamentos", consumoW: 25, quente: true, bandeja: true, cor: "#7a132e" },
  dvr: { nome: "Gravador DVR", u: 2, zona: "equipamentos", consumoW: 25, quente: true, bandeja: true, cor: "#9c4a1a" },
  servidor: { nome: "Servidor", u: 2, zona: "equipamentos", consumoW: 250, quente: true, cor: "#00285a" },
  bandeja: { nome: "Bandeja", u: 1, zona: "equipamentos", cor: "#a0a7b1" },
  outro: { nome: "Outro", u: 1, zona: "equipamentos", cor: "#5a626e" },
  regua: { nome: "Régua de tomadas", u: 1, zona: "base", cor: "#8a5a00" },
  nobreak: { nome: "Nobreak", u: 2, zona: "base", cor: "#8a5a00" },
};

/** Aparelhos do diagrama que vão para o rack. */
const DO_DIAGRAMA: Partial<Record<TipoNo, TipoItemRack>> = {
  roteador: "roteador", switch: "switch", switch_poe: "switch_poe", nvr: "nvr", dvr: "dvr", servidor: "servidor", nobreak: "nobreak",
};

export interface ItemRack {
  id: string;
  tipo: TipoItemRack;
  nome: string;
  u: number;
  /** U de baixo que o item ocupa (ocupa de posicao até posicao + u - 1). */
  posicao: number;
  consumoW?: number;
  /** Só nobreak: potência em W (não VA), para conferir o consumo. */
  potenciaW?: number;
  /** Equipamento de mesa apoiado numa bandeja (a bandeja conta 1U da altura). */
  bandeja?: boolean;
  nota?: string;
  /** Aparelho do diagrama que este item representa. */
  noId?: string;
  /** Acessório posto pela montagem automática (organizador, régua): a próxima montagem refaz. */
  automatico?: boolean;
}

export interface Rack {
  id: string;
  nome: string;
  tipo: TipoRack;
  alturaU: number;
  profundidadeMm: number;
  /** Cabos que chegam ao patch panel (pontos de rede); vira patch cords no orçamento. */
  cabos?: number;
  itens: ItemRack[];
}

const topoDe = (i: Pick<ItemRack, "posicao" | "u">) => i.posicao + i.u - 1;
export const usados = (r: Rack) => r.itens.reduce((s, i) => s + i.u, 0);
export const consumoTotal = (r: Rack) => r.itens.filter((i) => i.tipo !== "nobreak").reduce((s, i) => s + (i.consumoW ?? 0), 0);

export function novoRack(d: { id: string; nome: string; tipo: TipoRack; alturaU?: number; profundidadeMm?: number }, quantosJa: number): Rack {
  exigir(quantosJa < MAX_RACKS, "RACK_LIMITE", `No máximo ${MAX_RACKS} racks por projeto.`);
  exigir(d.tipo in NOMES_TIPO_RACK, "RACK_INVALIDO", "Escolha rack de parede ou de piso.");
  const rack: Rack = {
    id: d.id,
    nome: d.nome.trim() || `Rack ${quantosJa + 1}`,
    tipo: d.tipo,
    alturaU: d.alturaU ?? (d.tipo === "parede" ? 12 : 24),
    profundidadeMm: d.profundidadeMm ?? (d.tipo === "parede" ? 450 : 600),
    itens: [],
  };
  validarRack(rack);
  return rack;
}

export function validarRack(r: Rack): void {
  exigir(textoPreenchido(r.nome) && r.nome.length <= 60, "RACK_INVALIDO", "Dê um nome ao rack (até 60 letras).");
  exigir(r.tipo in NOMES_TIPO_RACK, "RACK_INVALIDO", "Escolha rack de parede ou de piso.");
  exigir(Number.isInteger(r.alturaU) && r.alturaU >= 2 && r.alturaU <= 52, "RACK_ALTURA", "Altura do rack de 2 a 52 U.");
  exigir(Number.isFinite(r.profundidadeMm) && r.profundidadeMm >= 200 && r.profundidadeMm <= 1200, "RACK_INVALIDO", "Profundidade de 200 a 1200 mm.");
  if (r.cabos !== undefined) exigir(Number.isInteger(r.cabos) && r.cabos >= 0 && r.cabos <= 1000, "RACK_INVALIDO", "Número de cabos inválido.");
  exigir(r.itens.length <= MAX_ITENS_RACK, "RACK_INVALIDO", `No máximo ${MAX_ITENS_RACK} itens por rack.`);
  const ocupado = new Map<number, string>();
  for (const i of r.itens) {
    exigir(i.tipo in TIPOS_ITEM_RACK, "RACK_INVALIDO", "Tipo de item desconhecido.");
    exigir(textoPreenchido(i.nome) && i.nome.length <= 80, "RACK_INVALIDO", "Item sem nome (ou nome longo demais).");
    exigir(Number.isInteger(i.u) && i.u >= 1 && i.u <= 10, "RACK_INVALIDO", `${i.nome}: altura de 1 a 10 U.`);
    exigir(Number.isInteger(i.posicao) && i.posicao >= 1 && topoDe(i) <= r.alturaU, "RACK_NAO_CABE", `${i.nome} não cabe no rack de ${r.alturaU}U.`);
    for (const n of [i.consumoW, i.potenciaW]) if (n !== undefined) exigir(Number.isFinite(n) && n >= 0 && n <= 20000, "RACK_INVALIDO", `${i.nome}: potência inválida.`);
    for (let u = i.posicao; u <= topoDe(i); u++) {
      exigir(!ocupado.has(u), "RACK_SOBREPOSTO", `${i.nome} e ${ocupado.get(u)} estão na mesma posição (U${u}).`);
      ocupado.set(u, i.nome);
    }
  }
}

const padraoDoItem = (tipo: TipoItemRack, id: string, nome?: string, noId?: string): ItemRack => {
  const t = TIPOS_ITEM_RACK[tipo];
  return {
    id, tipo, nome: (nome ?? "").trim() || t.nome, u: t.u, posicao: 0,
    ...(t.consumoW !== undefined ? { consumoW: t.consumoW } : {}),
    ...(t.bandeja ? { bandeja: true } : {}),
    ...(noId ? { noId } : {}),
  };
};

/** Primeiro espaço livre de cima para baixo que comporte `u`. */
function espacoLivre(r: Rack, u: number, ignorar?: string): number | undefined {
  const livre = (pos: number) => r.itens.every((i) => i.id === ignorar || topoDe(i) < pos || i.posicao > pos + u - 1);
  for (let pos = r.alturaU - u + 1; pos >= 1; pos--) if (livre(pos)) return pos;
  return undefined;
}

export function adicionarItem(r: Rack, d: { id: string; tipo: TipoItemRack; nome?: string; u?: number }): Rack {
  const item = { ...padraoDoItem(d.tipo, d.id, d.nome), ...(d.u ? { u: d.u } : {}) };
  const pos = espacoLivre(r, item.u);
  exigir(pos !== undefined, "RACK_SEM_ESPACO", `Não há ${item.u}U livres em sequência. Use "Montar automaticamente" ou um rack maior.`);
  const novo = { ...r, itens: [...r.itens, { ...item, posicao: pos! }] };
  validarRack(novo);
  return novo;
}

export function alterarItem(r: Rack, id: string, d: Partial<Pick<ItemRack, "nome" | "u" | "consumoW" | "potenciaW" | "bandeja" | "nota">>): Rack {
  const atual = r.itens.find((i) => i.id === id);
  exigir(!!atual, "RACK_ITEM_INEXISTENTE", "Item não encontrado.");
  let item: ItemRack = { ...atual!, ...d, automatico: undefined };
  if (d.nota !== undefined) item.nota = d.nota.trim().slice(0, 200) || undefined;
  if (d.u !== undefined && d.u !== atual!.u) {
    // Mudou a altura: tenta manter o lugar; se não couber, procura outro.
    const outros = { ...r, itens: r.itens.filter((i) => i.id !== id) };
    const cabeAqui = topoDe(item) <= r.alturaU && outros.itens.every((i) => topoDe(i) < item.posicao || i.posicao > topoDe(item));
    const pos = cabeAqui ? item.posicao : espacoLivre(outros, item.u);
    exigir(pos !== undefined, "RACK_SEM_ESPACO", `Não há ${item.u}U livres para ${item.nome}.`);
    item = { ...item, posicao: pos! };
  }
  const novo = { ...r, itens: r.itens.map((i) => (i.id === id ? limparItem(item) : i)) };
  validarRack(novo);
  return novo;
}

const limparItem = (i: ItemRack): ItemRack => Object.fromEntries(Object.entries(i).filter(([, v]) => v !== undefined)) as unknown as ItemRack;

export const removerItem = (r: Rack, id: string): Rack => ({ ...r, itens: r.itens.filter((i) => i.id !== id) });

/** Sobe (+1) ou desce (-1) um U; se encostar em outro item, troca de lugar com ele. */
export function moverItem(r: Rack, id: string, direcao: 1 | -1): Rack {
  const item = r.itens.find((i) => i.id === id);
  exigir(!!item, "RACK_ITEM_INEXISTENTE", "Item não encontrado.");
  const it = item!;
  const alvo = direcao === 1 ? topoDe(it) + 1 : it.posicao - 1;
  exigir(alvo >= 1 && alvo <= r.alturaU, "RACK_LIMITE_POSICAO", direcao === 1 ? `${it.nome} já está no topo.` : `${it.nome} já está na base.`);
  const vizinho = r.itens.find((i) => i.id !== id && i.posicao <= alvo && topoDe(i) >= alvo);
  const pos = new Map<string, number>();
  if (!vizinho) pos.set(id, it.posicao + direcao);
  else if (direcao === 1) {
    pos.set(vizinho.id, it.posicao);
    pos.set(id, it.posicao + vizinho.u);
  } else {
    pos.set(id, vizinho.posicao);
    pos.set(vizinho.id, vizinho.posicao + it.u);
  }
  return { ...r, itens: r.itens.map((i) => (pos.has(i.id) ? { ...i, posicao: pos.get(i.id)! } : i)) };
}

/** Menor rack padrão do tipo que comporta `u` com a folga. */
export function tamanhoSugerido(tipo: TipoRack, u: number): number | undefined {
  const preciso = Math.ceil(u * (1 + FOLGA_RACK));
  return TAMANHOS_RACK[tipo].find((t) => t >= preciso);
}

/**
 * Montagem automática: refaz organizadores e régua postos antes por ela, ordena por zona e devolve
 * o rack arrumado. Se não couber, troca a altura pelo tamanho sugerido (ou o maior do tipo).
 */
export function montarAutomatico(r: Rack, novoId: () => string): { rack: Rack; espacos: number; trocouAltura?: { de: number; para: number } } {
  const base = r.itens.filter((i) => !i.automatico);
  const de = (t: TipoItemRack) => base.filter((i) => i.tipo === t);
  const pps = de("patch_panel");
  const sws = [...de("switch"), ...de("switch_poe")];
  const orgsManuais = de("organizador");
  const orgsAuto = Array.from({ length: Math.max(0, pps.length - orgsManuais.length) }, () => ({ ...padraoDoItem("organizador", novoId()), automatico: true }));
  const organizadores = [...orgsManuais, ...orgsAuto];
  const reguas = de("regua").length ? de("regua") : [{ ...padraoDoItem("regua", novoId()), automatico: true }];

  // Sequência de cima para baixo; null = 1U livre para ventilar.
  const deCima: (ItemRack | null)[] = [...de("dio"), ...de("roteador")];
  for (let i = 0; i < Math.max(pps.length, sws.length); i++) {
    if (pps[i]) deCima.push(pps[i]);
    if (organizadores[i]) deCima.push(organizadores[i]);
    if (sws[i]) deCima.push(sws[i]);
  }
  deCima.push(...organizadores.slice(Math.max(pps.length, sws.length)));
  // Calor sobe: o U livre fica acima de cada gravador/servidor.
  for (const i of [...de("nvr"), ...de("dvr"), ...de("servidor")]) deCima.push(null, i);
  deCima.push(...de("bandeja"), ...de("outro"));
  while (deCima[0] === null) deCima.shift();
  const deBaixo: ItemRack[] = [...de("nobreak"), ...reguas];

  const espacos = deCima.filter((x) => x === null).length;
  const necessario = [...deCima, ...deBaixo].reduce((s, i) => s + (i ? i.u : 1), 0);
  let alturaU = r.alturaU;
  let trocouAltura: { de: number; para: number } | undefined;
  if (necessario > alturaU) {
    const para = tamanhoSugerido(r.tipo, necessario) ?? Math.max(...TAMANHOS_RACK[r.tipo]);
    exigir(para >= necessario, "RACK_NAO_CABE", `São ${necessario}U de equipamentos: passa do maior ${NOMES_TIPO_RACK[r.tipo].toLowerCase()} (${para}U). Divida em dois racks.`);
    trocouAltura = { de: alturaU, para };
    alturaU = para;
  }
  const itens: ItemRack[] = [];
  let topo = alturaU;
  for (const i of deCima) {
    const u = i ? i.u : 1;
    if (i) itens.push({ ...i, posicao: topo - u + 1 });
    topo -= u;
  }
  let chao = 1;
  for (const i of deBaixo) {
    itens.push({ ...i, posicao: chao });
    chao += i.u;
  }
  const rack = { ...r, alturaU, itens };
  validarRack(rack);
  return { rack, espacos, ...(trocouAltura ? { trocouAltura } : {}) };
}

/**
 * Traz do diagrama os aparelhos de rack que ainda não estão em nenhum rack, conta os cabos UTP
 * que saem deles para fora do rack e completa os patch panels (24 portas cada).
 */
export function puxarDoDiagrama(r: Rack, d: Diagrama, outrosRacks: Rack[], novoId: () => string): { rack: Rack; adicionados: number; cabos: number } {
  const jaEmRack = new Set([...outrosRacks, r].flatMap((x) => x.itens.map((i) => i.noId).filter(Boolean)));
  const novos = d.nos.filter((n) => DO_DIAGRAMA[n.tipo] && !jaEmRack.has(n.id))
    .map((n) => padraoDoItem(DO_DIAGRAMA[n.tipo]!, novoId(), n.rotulo, n.id));
  const itens = [...r.itens, ...novos];
  const noRack = new Set(itens.map((i) => i.noId).filter(Boolean) as string[]);
  const saem = d.ligacoes.filter((l) => noRack.has(l.origem) !== noRack.has(l.destino));
  const cabos = saem.filter((l) => l.tipo === "utp").length;
  const faltamPps = Math.max(0, Math.ceil(cabos / PORTAS_PATCH_PANEL) - itens.filter((i) => i.tipo === "patch_panel").length);
  for (let k = 0; k < faltamPps; k++) itens.push(padraoDoItem("patch_panel", novoId()));
  if (saem.some((l) => l.tipo === "fibra") && !itens.some((i) => i.tipo === "dio")) itens.push(padraoDoItem("dio", novoId()));
  const adicionados = itens.length - r.itens.length;
  // Posição provisória (0); a montagem automática arruma em seguida.
  return { rack: { ...r, itens, cabos }, adicionados, cabos };
}

/** Conferências (não impedem salvar). */
export function conferirRack(r: Rack): string[] {
  const alertas: string[] = [];
  const u = usados(r);
  if (u > r.alturaU * (1 - FOLGA_RACK) + 1e-9) alertas.push(`Pouca folga para crescer: ${u} de ${r.alturaU}U ocupados. O ideal é deixar uns 25% livres.`);
  const ocupante = (pos: number) => r.itens.find((i) => i.posicao <= pos && topoDe(i) >= pos);
  for (const i of r.itens) {
    if (!TIPOS_ITEM_RACK[i.tipo].quente) continue;
    const acima = ocupante(topoDe(i) + 1);
    if (acima && acima.tipo !== "organizador" && i.tipo !== "switch_poe") alertas.push(`${i.nome}: deixe 1U livre acima para ventilar (está encostado em ${acima.nome}).`);
  }
  const nobreaks = r.itens.filter((i) => i.tipo === "nobreak");
  for (const n of nobreaks) {
    const abaixo = r.itens.filter((i) => topoDe(i) < n.posicao && i.tipo !== "nobreak");
    if (abaixo.length) alertas.push(`${n.nome} é pesado: o lugar dele é na base do rack.`);
  }
  const consumo = consumoTotal(r);
  const potencia = nobreaks.reduce((s, n) => s + (n.potenciaW ?? 0), 0);
  if (nobreaks.length && nobreaks.some((n) => !n.potenciaW)) alertas.push("Informe a potência do nobreak em W (não em VA) para conferir o consumo.");
  else if (nobreaks.length && consumo > potencia * 0.8) alertas.push(`Consumo estimado de ${consumo} W passa de 80% do nobreak (${potencia} W).`);
  if (!nobreaks.length && consumo > 0) alertas.push(`Sem nobreak: uma queda de energia desliga tudo (consumo estimado ${consumo} W).`);
  if (r.tipo === "parede" && r.itens.some((i) => i.tipo === "servidor")) alertas.push("Servidor de rack costuma pedir rack de piso (600 mm de profundidade ou mais). Confira a medida do servidor.");
  const pps = r.itens.filter((i) => i.tipo === "patch_panel").length;
  if (r.cabos && r.cabos > pps * PORTAS_PATCH_PANEL) alertas.push(`${r.cabos} cabos para ${pps * PORTAS_PATCH_PANEL} portas de patch panel.`);
  return alertas;
}

/** Itens do orçamento (origem "diagrama", chave "rack:"): racks, acessórios e equipamentos só lançados no rack. */
export function itensDosRacks(racks: Rack[]): ItemCalculado[] {
  const itens: ItemCalculado[] = [];
  const somar = (chave: string, tipo: ItemCalculado["tipo"], descricao: string, unidade: string, quantidade: number, observacao?: string) => {
    if (quantidade <= 0) return;
    const ja = itens.find((i) => i.chave === chave);
    if (ja) ja.quantidade += quantidade;
    else itens.push({ chave, tipo, descricao, unidade, quantidade, ...(observacao ? { observacao } : {}) });
  };
  for (const r of racks) {
    somar(`rack:modelo:${r.tipo}-${r.alturaU}-${r.profundidadeMm}`, "equipamento", `${NOMES_TIPO_RACK[r.tipo]} ${r.alturaU}U, ${r.profundidadeMm} mm de profundidade`, "un", 1);
    const conta = (t: TipoItemRack) => r.itens.filter((i) => i.tipo === t).length;
    somar("rack:patch_panel", "material", "Patch panel 24 portas", "un", conta("patch_panel"));
    somar("rack:organizador", "material", "Organizador de cabos horizontal 1U", "un", conta("organizador"));
    somar("rack:regua", "material", "Régua de tomadas para rack", "un", conta("regua"));
    somar("rack:bandeja", "material", "Bandeja para rack", "un", conta("bandeja") + r.itens.filter((i) => i.bandeja).length);
    somar("rack:dio", "material", "DIO (distribuidor interno óptico)", "un", conta("dio"));
    somar("rack:porca", "material", "Porca gaiola com parafuso", "un", 4 * r.itens.reduce((s, i) => s + (i.bandeja ? 1 : i.u), 0), "4 por U fixado");
    somar("rack:patch_cord", "material", "Patch cord curto (até 1 m)", "un", r.cabos ?? 0, "um por cabo no patch panel");
    for (const i of r.itens.filter((x) => !x.noId)) {
      const tipoNo = (Object.entries(DO_DIAGRAMA) as [TipoNo, TipoItemRack][]).find(([, t]) => t === i.tipo)?.[0];
      if (tipoNo) somar(`rack:equip:${i.tipo}`, "equipamento", TIPOS_ITEM_RACK[i.tipo].nome, "un", 1, "lançado só no rack");
    }
  }
  return itens;
}

/** De cima para baixo, com os espaços livres: a folha de montagem e o desenho. */
export function elevacao(r: Rack): { de: number; ate: number; item?: ItemRack }[] {
  const linhas: { de: number; ate: number; item?: ItemRack }[] = [];
  let u = r.alturaU;
  while (u >= 1) {
    const item = r.itens.find((i) => i.posicao <= u && topoDe(i) >= u);
    if (item) {
      linhas.push({ de: topoDe(item), ate: item.posicao, item });
      u = item.posicao - 1;
    } else {
      const inicio = u;
      while (u >= 1 && !r.itens.some((i) => i.posicao <= u && topoDe(i) >= u)) u--;
      linhas.push({ de: inicio, ate: u + 1 });
    }
  }
  return linhas;
}
