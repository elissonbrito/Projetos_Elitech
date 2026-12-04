import { exigir } from "./erros";
import type { ItemCalculado } from "./projeto";

/**
 * Calculadoras técnicas (fórmulas em docs/REA-ferramentas.md, seção 3). Funções puras.
 * Parâmetros (taxas, margens, coberturas) vêm na entrada com padrão editável — nada fixo escondido.
 */
export interface Linha { rotulo: string; valor: string }
export interface ResultadoCalculo { linhas: Linha[]; alertas: string[]; itens: ItemCalculado[] }

const br = (n: number, casas = 2) => n.toLocaleString("pt-BR", { maximumFractionDigits: casas });
const positivo = (n: number, campo: string) => exigir(Number.isFinite(n) && n > 0, "CALCULO_ENTRADA", `Informe ${campo} maior que zero.`);
const naoNegativo = (n: number, campo: string) => exigir(Number.isFinite(n) && n >= 0, "CALCULO_ENTRADA", `Informe ${campo} (zero ou mais).`);
/** Arredonda para cima ignorando o "ruído" do ponto flutuante (180 × 1,1 = 198,00000000000003). */
const teto = (n: number) => Math.ceil(Math.round(n * 1e6) / 1e6);
const proximo = (valor: number, opcoes: number[]) => opcoes.find((o) => o >= valor - 1e-9);

// ---------- 1 e 2 · CFTV: taxa de bits, armazenamento e HDs ----------

/** Mbps de referência em H.264, 15 fps, cena média (estimativa; a taxa configurada na câmera tem prioridade). */
export const TAXA_BASE_MBPS: Record<string, number> = { "1": 2, "2": 4, "4": 6, "5": 8, "8": 12 };
export const FATOR_CODEC: Record<string, number> = { "H.264": 1, "H.265": 0.5, "H.265+": 0.3 };
export const FATOR_CENA: Record<string, number> = { baixa: 0.6, media: 1, alta: 1.6 };

export function taxaEstimada(e: { megapixels: string; codec: string; fps: number; cena: string }): number {
  const base = TAXA_BASE_MBPS[e.megapixels];
  exigir(base !== undefined && FATOR_CODEC[e.codec] !== undefined && FATOR_CENA[e.cena] !== undefined, "CALCULO_ENTRADA", "Resolução, codec ou cena desconhecidos.");
  positivo(e.fps, "o fps");
  return Math.round(base * FATOR_CODEC[e.codec] * (e.fps / 15) * FATOR_CENA[e.cena] * 100) / 100;
}

/**
 * O HD é vendido em TB decimal (10¹² bytes) e o gravador mostra em TB binário (2⁴⁰ bytes, o "TiB"):
 * um HD de 4 TB aparece como 3,64 TB. Use para conferir com a tela do NVR.
 */
export const tbNoGravador = (tbDecimal: number) => (tbDecimal * 1e12) / 2 ** 40;

export const TAMANHOS_HD_TB = [1, 2, 3, 4, 6, 8, 10, 12, 14, 16, 18, 20];

export interface EntradaCftv {
  cameras: { quantidade: number; mbps: number }[];
  horasPorDia: number;
  dias: number;
  percentualGravacao: number; // 100 = contínua
  margem: number; // %
  canaisNvr: number;
  bandaNvrMbps: number;
  baiasNvr: number;
}

export function sugerirHds(tb: number, baias: number): { quantidade: number; tamanho: number } | undefined {
  let melhor: { quantidade: number; tamanho: number } | undefined;
  for (let n = 1; n <= baias; n++) {
    const t = proximo(tb / n, TAMANHOS_HD_TB);
    if (t === undefined) continue;
    if (!melhor || n * t < melhor.quantidade * melhor.tamanho) melhor = { quantidade: n, tamanho: t };
  }
  return melhor;
}

export function calcularCftv(e: EntradaCftv): ResultadoCalculo {
  exigir(e.cameras.length > 0, "CALCULO_ENTRADA", "Inclua ao menos uma câmera.");
  e.cameras.forEach((c) => { positivo(c.quantidade, "a quantidade"); positivo(c.mbps, "a taxa (Mbps)"); });
  exigir(e.horasPorDia > 0 && e.horasPorDia <= 24, "CALCULO_ENTRADA", "Horas por dia entre 1 e 24.");
  positivo(e.dias, "os dias de gravação");
  exigir(e.percentualGravacao > 0 && e.percentualGravacao <= 100, "CALCULO_ENTRADA", "Percentual de gravação entre 1 e 100.");
  naoNegativo(e.margem, "a margem");
  const cameras = e.cameras.reduce((s, c) => s + c.quantidade, 0);
  const banda = e.cameras.reduce((s, c) => s + c.quantidade * c.mbps, 0);
  const gb = (banda * 3600 * e.horasPorDia * e.dias * (e.percentualGravacao / 100)) / 8 / 1000;
  const gbComMargem = gb * (1 + e.margem / 100);
  const tb = gbComMargem / 1000;
  const hds = sugerirHds(tb, Math.max(1, e.baiasNvr));
  const alertas: string[] = [];
  if (cameras > e.canaisNvr) alertas.push(`São ${cameras} câmeras para um gravador de ${e.canaisNvr} canais.`);
  if (banda > e.bandaNvrMbps) alertas.push(`A banda das câmeras (${br(banda)} Mbps) passa da entrada do gravador (${br(e.bandaNvrMbps)} Mbps).`);
  if (!hds) alertas.push(`Não cabe ${br(tb)} TB em ${e.baiasNvr} HD(s) de até 20 TB: reduza dias/taxa ou use gravador maior.`);
  return {
    linhas: [
      { rotulo: "Câmeras", valor: String(cameras) },
      { rotulo: "Banda total", valor: `${br(banda)} Mbps` },
      { rotulo: "Armazenamento", valor: `${br(gb, 1)} GB` },
      { rotulo: `Com margem de ${br(e.margem)}%`, valor: `${br(tb)} TB` },
      { rotulo: "HDs sugeridos", valor: hds ? `${hds.quantidade} × ${hds.tamanho} TB` : "—" },
      { rotulo: "No gravador aparece como", valor: `${br(tbNoGravador(tb))} TB` },
      ...(hds ? [{ rotulo: `Cada HD de ${hds.tamanho} TB aparece como`, valor: `${br(tbNoGravador(hds.tamanho))} TB` }] : []),
    ],
    alertas,
    itens: hds ? [{ chave: "cftv:hd", tipo: "equipamento", descricao: `HD para CFTV ${hds.tamanho} TB`, unidade: "un", quantidade: hds.quantidade, observacao: `${br(tb)} TB para ${e.dias} dias` }] : [],
  };
}

// ---------- 4 · PoE ----------

export const CLASSES_POE = [
  { padrao: "af", fonte: 15.4, aparelho: 12.95 },
  { padrao: "at", fonte: 30, aparelho: 25.5 },
  { padrao: "bt3", fonte: 60, aparelho: 51 },
  { padrao: "bt4", fonte: 90, aparelho: 71.3 },
] as const;
export type PadraoPoe = (typeof CLASSES_POE)[number]["padrao"];

export interface EntradaPoe { dispositivos: { nome: string; quantidade: number; watts: number }[]; orcamentoSwitchW: number; padraoSwitch: PadraoPoe; margemUso: number }

export function calcularPoe(e: EntradaPoe): ResultadoCalculo {
  exigir(e.dispositivos.length > 0, "CALCULO_ENTRADA", "Inclua ao menos um dispositivo.");
  positivo(e.orcamentoSwitchW, "o orçamento PoE do switch");
  const nivelSwitch = CLASSES_POE.findIndex((c) => c.padrao === e.padraoSwitch);
  exigir(nivelSwitch >= 0, "CALCULO_ENTRADA", "Padrão PoE desconhecido.");
  const alertas: string[] = [];
  let total = 0;
  for (const d of e.dispositivos) {
    positivo(d.quantidade, "a quantidade");
    positivo(d.watts, "o consumo (W)");
    total += d.quantidade * d.watts;
    const precisa = CLASSES_POE.findIndex((c) => d.watts <= c.aparelho);
    if (precisa < 0) alertas.push(`${d.nome}: ${br(d.watts)} W passa do limite PoE (71,3 W). Use fonte local.`);
    else if (precisa > nivelSwitch) alertas.push(`${d.nome}: ${br(d.watts)} W precisa de PoE ${CLASSES_POE[precisa].padrao}; o switch é ${e.padraoSwitch}.`);
  }
  const limite = e.orcamentoSwitchW * (e.margemUso / 100);
  if (total > limite) alertas.push(`Consumo de ${br(total)} W passa de ${br(e.margemUso)}% do orçamento do switch (${br(limite)} W).`);
  return {
    linhas: [
      { rotulo: "Consumo total", valor: `${br(total)} W` },
      { rotulo: "Uso do orçamento PoE", valor: `${br((total / e.orcamentoSwitchW) * 100, 0)}%` },
      { rotulo: `Limite seguro (${br(e.margemUso)}%)`, valor: `${br(limite)} W` },
    ],
    alertas,
    itens: [],
  };
}

// ---------- 5 e 6 · Cabeamento ----------

export const LIMITE_ENLACE_M = 90;
export const METROS_POR_CAIXA = 305;

export interface EntradaCabo { trechos: { nome: string; metros: number }[]; folga: number; sobraPorPontaM: number }

export function calcularCabo(e: EntradaCabo): ResultadoCalculo {
  exigir(e.trechos.length > 0, "CALCULO_ENTRADA", "Inclua ao menos um trecho.");
  e.trechos.forEach((t) => positivo(t.metros, "os metros do trecho"));
  naoNegativo(e.folga, "a folga");
  naoNegativo(e.sobraPorPontaM, "a sobra por ponta");
  const alertas = e.trechos
    .filter((t) => t.metros > LIMITE_ENLACE_M)
    .map((t) => `${t.nome}: ${br(t.metros)} m passa de 90 m (norma: 90 m fixos + 10 m de cordões). Use switch no meio, extensor PoE ou fibra.`);
  const soma = e.trechos.reduce((s, t) => s + t.metros, 0);
  const total = teto((soma + e.trechos.length * 2 * e.sobraPorPontaM) * (1 + e.folga / 100));
  const caixas = teto(total / METROS_POR_CAIXA);
  const conectores = teto(e.trechos.length * 2 * 1.1);
  return {
    linhas: [
      { rotulo: "Pontos", valor: String(e.trechos.length) },
      { rotulo: "Soma dos trechos", valor: `${br(soma)} m` },
      { rotulo: `Total com folga de ${br(e.folga)}%`, valor: `${total} m` },
      { rotulo: "Caixas de 305 m", valor: String(caixas) },
      { rotulo: "Conectores RJ45 (+10%)", valor: String(conectores) },
    ],
    alertas,
    itens: [
      { chave: "cabo:caixa", tipo: "material", descricao: "Cabo de rede UTP (caixa 305 m)", unidade: "cx", quantidade: caixas, observacao: `${total} m previstos` },
      { chave: "cabo:rj45", tipo: "material", descricao: "Conector RJ45", unidade: "un", quantidade: conectores },
    ],
  };
}

// ---------- 7 · DORI (densidade de pixels) ----------

export const NIVEIS_DORI = [
  { nome: "Identificação", pxm: 250 },
  { nome: "Reconhecimento", pxm: 125 },
  { nome: "Observação", pxm: 62.5 },
  { nome: "Detecção", pxm: 25 },
];

export interface EntradaDori { resolucaoHorizontal: number; hfovGraus: number; distanciaM: number }

export function calcularDori(e: EntradaDori): ResultadoCalculo {
  positivo(e.resolucaoHorizontal, "a resolução horizontal");
  exigir(e.hfovGraus > 0 && e.hfovGraus < 180, "CALCULO_ENTRADA", "Ângulo de visão entre 1° e 179°.");
  positivo(e.distanciaM, "a distância");
  const largura = 2 * e.distanciaM * Math.tan(((e.hfovGraus / 2) * Math.PI) / 180);
  const pxm = e.resolucaoHorizontal / largura;
  const nivel = NIVEIS_DORI.find((n) => pxm >= n.pxm)?.nome ?? "Abaixo de detecção";
  const distanciaPara = (alvo: number) => e.resolucaoHorizontal / alvo / (2 * Math.tan(((e.hfovGraus / 2) * Math.PI) / 180));
  return {
    linhas: [
      { rotulo: "Largura da cena", valor: `${br(largura)} m` },
      { rotulo: "Densidade", valor: `${br(pxm, 1)} px/m` },
      { rotulo: "Nível", valor: nivel },
      ...NIVEIS_DORI.map((n) => ({ rotulo: `${n.nome} até`, valor: `${br(distanciaPara(n.pxm), 1)} m` })),
    ],
    alertas: pxm < 25 ? ["Nesta distância a câmera não chega nem a detectar. Use lente mais fechada ou mais resolução."] : [],
    itens: [],
  };
}

// ---------- 8 · Nobreak e fonte ----------

export const NOBREAKS_VA = [600, 700, 800, 1000, 1200, 1500, 2000, 3000];
export const FONTES_A = [1, 2, 3, 5, 10, 15, 20, 30];

export interface EntradaEnergia { cargaW: number; fatorPotencia: number; margem: number; bateriaAh: number; bateriaV: number; baterias: number; eficiencia: number; correntes12V: { quantidade: number; amperes: number }[] }

export function calcularEnergia(e: EntradaEnergia): ResultadoCalculo {
  naoNegativo(e.cargaW, "a carga (W)");
  exigir(e.fatorPotencia > 0 && e.fatorPotencia <= 1, "CALCULO_ENTRADA", "Fator de potência entre 0,1 e 1.");
  const linhas: Linha[] = [];
  const alertas: string[] = [];
  const itens: ItemCalculado[] = [];
  if (e.cargaW > 0) {
    const va = (e.cargaW * (1 + e.margem / 100)) / e.fatorPotencia;
    const nobreak = proximo(va, NOBREAKS_VA);
    const horas = (e.bateriaAh * e.bateriaV * e.baterias * (e.eficiencia / 100)) / e.cargaW;
    linhas.push({ rotulo: "Potência aparente com margem", valor: `${br(va, 0)} VA` }, { rotulo: "Nobreak sugerido", valor: nobreak ? `${nobreak} VA` : "acima de 3000 VA" }, { rotulo: "Autonomia estimada", valor: `${br(horas * 60, 0)} min` });
    alertas.push("Autonomia real costuma ficar entre 60% e 70% da calculada (carga alta e bateria envelhecida). Troque a bateria a cada 2 ou 3 anos.");
    if (nobreak) itens.push({ chave: "energia:nobreak", tipo: "equipamento", descricao: `Nobreak ${nobreak} VA`, unidade: "un", quantidade: 1, observacao: `carga ${br(e.cargaW)} W` });
    else alertas.push("Carga alta: dimensione nobreak dedicado ou divida os circuitos.");
  }
  const amperes = e.correntes12V.reduce((s, c) => s + c.quantidade * c.amperes, 0);
  if (amperes > 0) {
    const necessario = amperes * 1.25;
    const fonte = proximo(necessario, FONTES_A);
    linhas.push({ rotulo: "Corrente 12 V (+25%)", valor: `${br(necessario)} A` }, { rotulo: "Fonte 12 V sugerida", valor: fonte ? `${fonte} A` : "dividir em mais fontes" });
    if (fonte) itens.push({ chave: "energia:fonte12v", tipo: "equipamento", descricao: `Fonte 12 V ${fonte} A`, unidade: "un", quantidade: 1 });
  }
  return { linhas, alertas, itens };
}

// ---------- 9 · Wi-Fi (estimativa) ----------

export const COBERTURA_POR_AP_M2: Record<string, number> = { aberto: 150, drywall: 120, alvenaria: 80, concreto: 50 };

export interface EntradaWifi { areaM2: number; paredes: string; clientes: number; clientesPorAp: number }

export function calcularWifi(e: EntradaWifi): ResultadoCalculo {
  positivo(e.areaM2, "a área");
  const cobertura = COBERTURA_POR_AP_M2[e.paredes];
  exigir(cobertura !== undefined, "CALCULO_ENTRADA", "Tipo de parede desconhecido.");
  naoNegativo(e.clientes, "os clientes");
  positivo(e.clientesPorAp, "clientes por AP");
  const porArea = teto(e.areaM2 / cobertura);
  const porClientes = teto(e.clientes / e.clientesPorAp);
  const aps = Math.max(1, porArea, porClientes);
  return {
    linhas: [
      { rotulo: "Pela área", valor: `${porArea} AP(s)` },
      { rotulo: "Pelos clientes", valor: `${porClientes} AP(s)` },
      { rotulo: "Access points", valor: String(aps) },
    ],
    alertas: ["Estimativa: confirme com site survey (medição no local) antes de fechar.", "Use somente APs homologados pela Anatel."],
    itens: [{ chave: "wifi:ap", tipo: "equipamento", descricao: "Access point Wi-Fi", unidade: "un", quantidade: aps, observacao: "estimativa, confirmar com site survey" }],
  };
}

// ---------- 10 · Rack ----------

export const RACKS_U = [4, 5, 6, 8, 10, 12, 16, 20, 24, 32, 36, 40, 44];
export const MM_POR_U = 44.45;

export interface EntradaRack { equipamentos: { nome: string; quantidade: number; alturaU: number }[]; organizadores: number; ventilacaoU: number; folga: number }

export function calcularRack(e: EntradaRack): ResultadoCalculo {
  exigir(e.equipamentos.length > 0, "CALCULO_ENTRADA", "Inclua ao menos um equipamento.");
  e.equipamentos.forEach((q) => { positivo(q.quantidade, "a quantidade"); positivo(q.alturaU, "a altura (U)"); });
  const ocupados = e.equipamentos.reduce((s, q) => s + q.quantidade * q.alturaU, 0) + e.organizadores + e.ventilacaoU;
  const minimo = ocupados / (1 - e.folga / 100);
  const rack = proximo(minimo, RACKS_U);
  return {
    linhas: [
      { rotulo: "U ocupados", valor: `${br(ocupados)} U (${br(ocupados * MM_POR_U, 0)} mm)` },
      { rotulo: `Mínimo com ${br(e.folga)}% livre`, valor: `${br(minimo, 1)} U` },
      { rotulo: "Rack sugerido", valor: rack ? `${rack} U` : "mais de 44 U" },
    ],
    alertas: rack ? [] : ["Passa de 44 U: divida em dois racks."],
    itens: rack ? [{ chave: "rack:rack", tipo: "equipamento", descricao: `Rack ${rack} U`, unidade: "un", quantidade: 1 }, ...(e.organizadores ? [{ chave: "rack:organizador", tipo: "material" as const, descricao: "Organizador de cabos 1 U", unidade: "un", quantidade: e.organizadores }] : [])] : [],
  };
}

// ---------- registro ----------

export const CALCULADORAS = {
  cftv: { nome: "Armazenamento CFTV", calcular: calcularCftv },
  poe: { nome: "PoE do switch", calcular: calcularPoe },
  cabo: { nome: "Cabeamento", calcular: calcularCabo },
  dori: { nome: "Distância da câmera (DORI)", calcular: calcularDori },
  energia: { nome: "Nobreak e fonte", calcular: calcularEnergia },
  wifi: { nome: "Wi-Fi (estimativa)", calcular: calcularWifi },
  rack: { nome: "Rack", calcular: calcularRack },
} as const;
export type TipoCalculo = keyof typeof CALCULADORAS;

export function calcular(tipo: TipoCalculo, entrada: unknown): ResultadoCalculo {
  const c = CALCULADORAS[tipo];
  exigir(!!c, "CALCULO_DESCONHECIDO", "Calculadora desconhecida.");
  return (c.calcular as (e: unknown) => ResultadoCalculo)(entrada);
}
