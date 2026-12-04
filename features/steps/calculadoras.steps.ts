import assert from "node:assert/strict";
import { Then, When } from "@cucumber/cucumber";
import { calcular, taxaEstimada, type EntradaCftv, type PadraoPoe, type ResultadoCalculo, type TipoCalculo } from "../../src/domain/calculos";
import type { Mundo } from "../support/mundo";

let r: ResultadoCalculo | undefined;
const rodar = async (m: Mundo, tipo: TipoCalculo, entrada: unknown) => {
  r = undefined;
  await m.tentar(async () => { r = calcular(tipo, entrada); });
};
const cftv = (cams: number, mbps: number, horas: number, dias: number, perc: number, margem: number, canais = 64, banda = 1000, baias = 1): EntradaCftv => ({
  cameras: [{ quantidade: cams, mbps }], horasPorDia: horas, dias, percentualGravacao: perc, margem, canaisNvr: canais, bandaNvrMbps: banda, baiasNvr: baias,
});
const trechos = (lista: number[]) => lista.map((metros, i) => ({ nome: `Ponto ${i + 1}`, metros }));

When("calculo o CFTV com {int} câmeras de {numero} Mbps, {int} h por dia, {int} dias, {int}% de gravação e margem de {int}%", async function (this: Mundo, c: number, m: number, h: number, d: number, p: number, mg: number) {
  await rodar(this, "cftv", cftv(c, m, h, d, p, mg));
});
When("calculo o CFTV com {int} câmeras de {numero} Mbps, {int} h por dia, {int} dias, {int}% de gravação e margem de {int}% num gravador de {int} canais, {int} Mbps e {int} baias", async function (this: Mundo, c: number, m: number, h: number, d: number, p: number, mg: number, can: number, b: number, bai: number) {
  await rodar(this, "cftv", cftv(c, m, h, d, p, mg, can, b, bai));
});
When("calculo o PoE de {int} câmeras de {numero} W num switch {string} de {int} W com margem de {int}%", async function (this: Mundo, q: number, w: number, pad: string, orc: number, mg: number) {
  await rodar(this, "poe", { dispositivos: [{ nome: "Câmera", quantidade: q, watts: w }], orcamentoSwitchW: orc, padraoSwitch: pad as PadraoPoe, margemUso: mg });
});
When("calculo o PoE de {int} câmeras de {numero} W e {int} {string} de {numero} W num switch {string} de {int} W com margem de {int}%", async function (this: Mundo, q: number, w: number, q2: number, nome: string, w2: number, pad: string, orc: number, mg: number) {
  await rodar(this, "poe", { dispositivos: [{ nome: "Câmera", quantidade: q, watts: w }, { nome, quantidade: q2, watts: w2 }], orcamentoSwitchW: orc, padraoSwitch: pad as PadraoPoe, margemUso: mg });
});
When("calculo o cabeamento com os trechos {int}, {int} e {int} m, folga de {int}% e {int} m de sobra por ponta", async function (this: Mundo, a: number, b: number, c: number, f: number, s: number) {
  await rodar(this, "cabo", { trechos: trechos([a, b, c]), folga: f, sobraPorPontaM: s });
});
When("calculo o cabeamento com os trechos {int} m, folga de {int}% e {int} m de sobra por ponta", async function (this: Mundo, a: number, f: number, s: number) {
  await rodar(this, "cabo", { trechos: trechos([a]), folga: f, sobraPorPontaM: s });
});
When("calculo o DORI de uma câmera de {int} px, ângulo de {int}° a {numero} m", async function (this: Mundo, px: number, hfov: number, d: number) {
  await rodar(this, "dori", { resolucaoHorizontal: px, hfovGraus: hfov, distanciaM: d });
});
When("calculo a energia de {int} W com fator {numero}, margem de {int}%, {int} bateria de {int} Ah {int} V, eficiência de {int}% e {int} câmeras de {numero} A em 12 V", async function (this: Mundo, w: number, fp: number, mg: number, n: number, ah: number, v: number, ef: number, q: number, a: number) {
  await rodar(this, "energia", { cargaW: w, fatorPotencia: fp, margem: mg, bateriaAh: ah, bateriaV: v, baterias: n, eficiencia: ef, correntes12V: [{ quantidade: q, amperes: a }] });
});
When("calculo o Wi-Fi de {int} m² com paredes {string} e {int} clientes, {int} por AP", async function (this: Mundo, area: number, paredes: string, cli: number, por: number) {
  await rodar(this, "wifi", { areaM2: area, paredes, clientes: cli, clientesPorAp: por });
});
When("calculo o rack com switch {int} U, gravador {int} U, patch panel {int} U e nobreak {int} U, {int} organizadores, {int} U de ventilação e {int}% de folga", async function (this: Mundo, a: number, b: number, c: number, d: number, org: number, vent: number, f: number) {
  const eq = [["Switch", a], ["Gravador", b], ["Patch panel", c], ["Nobreak", d]].map(([nome, u]) => ({ nome: String(nome), quantidade: 1, alturaU: Number(u) }));
  await rodar(this, "rack", { equipamentos: eq, organizadores: org, ventilacaoU: vent, folga: f });
});

Then("o resultado {string} deve ser {string}", function (rotulo: string, valor: string) {
  assert.equal(r?.linhas.find((l) => l.rotulo === rotulo)?.valor, valor, JSON.stringify(r?.linhas));
});
Then("deve haver o alerta {string}", function (trecho: string) {
  assert.ok(r?.alertas.some((a) => a.includes(trecho)), JSON.stringify(r?.alertas));
});
Then("não deve haver alertas", function () {
  assert.deepEqual(r?.alertas, []);
});
Then("deve sugerir o item {string} com quantidade {int}", function (desc: string, q: number) {
  assert.equal(r?.itens.find((i) => i.descricao === desc)?.quantidade, q);
});
Then("a taxa estimada de uma câmera de {int} MP em {string}, {int} fps, cena {string} deve ser {numero} Mbps", function (mp: number, codec: string, fps: number, cena: string, esperado: number) {
  assert.equal(taxaEstimada({ megapixels: String(mp), codec, fps, cena }), esperado);
});

// ---------- no projeto ----------

When("aplico ao projeto o cálculo de CFTV com {int} câmeras de {numero} Mbps por {int} dias", async function (this: Mundo, c: number, m: number, d: number) {
  await this.servicos.projetos.aplicarCalculo(this.projetoId, "cftv", cftv(c, m, 24, d, 100, 0));
});
When("aplico ao projeto o cálculo de cabeamento com os trechos {int}, {int} e {int} m", async function (this: Mundo, a: number, b: number, c: number) {
  await this.servicos.projetos.aplicarCalculo(this.projetoId, "cabo", { trechos: trechos([a, b, c]), folga: 10, sobraPorPontaM: 0 });
});
When("ajusto à mão a quantidade do item {string} para {int}", async function (this: Mundo, desc: string, q: number) {
  const item = (await this.projeto()).itens.find((i) => i.descricao === desc)!;
  await this.servicos.projetos.editarItem(this.projetoId, item.id, { tipo: item.tipo, descricao: item.descricao, unidade: item.unidade, quantidade: q });
});
Then("o projeto deve ter o item {string} com quantidade {int}", async function (this: Mundo, desc: string, q: number) {
  assert.equal((await this.projeto()).itens.find((i) => i.descricao === desc)?.quantidade, q);
});
Then("o projeto não deve ter o item {string}", async function (this: Mundo, desc: string) {
  assert.ok(!(await this.projeto()).itens.some((i) => i.descricao === desc));
});
Then("o projeto deve guardar a última entrada do cálculo {string}", async function (this: Mundo, tipo: string) {
  const c = (await this.projeto()).calculos?.[tipo];
  assert.equal((c?.entrada as EntradaCftv).dias, 60);
});
