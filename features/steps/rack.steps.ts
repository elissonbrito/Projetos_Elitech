import assert from "node:assert/strict";
import { DataTable, Given, Then, When } from "@cucumber/cucumber";
import { documentoDaVersao } from "../../src/domain/projeto";
import { conferirRack, elevacao, moverItem, type Rack, type TipoRack } from "../../src/domain/rack";
import type { Mundo } from "../support/mundo";

const TIPO: Record<string, TipoRack> = { parede: "parede", piso: "piso" };
const rack = async (m: Mundo, nome: string): Promise<Rack> => {
  const r = (await m.projeto()).racks?.find((x) => x.nome === nome);
  assert.ok(r, `rack ${nome} não existe`);
  return r;
};
const item = (r: Rack, nome: string) => {
  const i = r.itens.find((x) => x.nome === nome);
  assert.ok(i, `${nome} não está em ${r.nome}: ${r.itens.map((x) => x.nome).join(", ")}`);
  return i;
};
const faixa = (de: number, ate: number) => (de === ate ? `U${de}` : `U${ate}-U${de}`);
let trocou: { de: number; para: number } | undefined;

Given("que criei o {string} de {word} com {int}U", async function (this: Mundo, nome: string, tipo: string, u: number) {
  await this.servicos.racks.criar(this.projetoId, { nome, tipo: TIPO[tipo], alturaU: u });
});
When("tento criar o {string} de {word} com {int}U", async function (this: Mundo, nome: string, tipo: string, u: number) {
  await this.tentar(() => this.servicos.racks.criar(this.projetoId, { nome, tipo: TIPO[tipo], alturaU: u }));
});
When("monto o {string} pelo diagrama", async function (this: Mundo, nome: string) {
  trocou = (await this.servicos.racks.montar(this.projetoId, (await rack(this, nome)).id)).trocouAltura;
});
When("subo o {string} no {string}", async function (this: Mundo, it: string, nome: string) {
  const r = await rack(this, nome);
  await this.servicos.racks.salvar(this.projetoId, moverItem(r, item(r, it).id, 1));
});
When("informo {int} W de potência no {string}", async function (this: Mundo, w: number, it: string) {
  const r = (await this.projeto()).racks![0];
  await this.servicos.racks.salvar(this.projetoId, { ...r, itens: r.itens.map((i) => (i.nome === it ? { ...i, potenciaW: w } : i)) });
});
When("tento salvar o {string} com dois itens na U5", async function (this: Mundo, nome: string) {
  const r = await rack(this, nome);
  const doisNaU5: Rack = { ...r, itens: [
    { id: "a", tipo: "switch", nome: "Switch A", u: 1, posicao: 5 },
    { id: "b", tipo: "patch_panel", nome: "Patch B", u: 1, posicao: 5 },
  ] };
  await this.tentar(() => this.servicos.racks.salvar(this.projetoId, doisNaU5));
});
When("gero os itens do rack", async function (this: Mundo) {
  await this.servicos.racks.aplicarItens(this.projetoId);
});
Given("que o projeto tem itens e escopo para emitir", async function (this: Mundo) {
  await this.servicos.projetos.definirEscopo(this.projetoId, "Câmeras e rack do salão.");
  await this.servicos.projetos.incluirItem(this.projetoId, { tipo: "equipamento", descricao: "Câmera IP", quantidade: 3, unidade: "un", fabricante: "", codigo: "" });
});

Then("o {string} deve ter de cima para baixo:", async function (this: Mundo, nome: string, t: DataTable) {
  const r = await rack(this, nome);
  const real = elevacao(r).map((l) => ({ posicao: faixa(l.de, l.ate), item: l.item?.nome ?? "livre" }));
  assert.deepEqual(real, t.hashes());
});
Then("o {string} deve ter {int} cabos no patch panel", async function (this: Mundo, nome: string, n: number) {
  assert.equal((await rack(this, nome)).cabos, n);
});
Then("o {string} deve ter passado de {int}U para {int}U", async function (this: Mundo, nome: string, de: number, para: number) {
  assert.deepEqual(trocou, { de, para });
  assert.equal((await rack(this, nome)).alturaU, para);
});
Then("o {string} deve ter {int}U", async function (this: Mundo, nome: string, u: number) {
  assert.equal((await rack(this, nome)).alturaU, u);
});
Then("o {string} deve ocupar {string}", async function (this: Mundo, it: string, pos: string) {
  const r = (await this.projeto()).racks!.find((x) => x.itens.some((i) => i.nome === it))!;
  const i = item(r, it);
  assert.equal(faixa(i.posicao + i.u - 1, i.posicao), pos);
});
Then("o {string} deve ter o alerta {string}", async function (this: Mundo, nome: string, trecho: string) {
  const a = conferirRack(await rack(this, nome));
  assert.ok(a.some((x) => x.includes(trecho)), a.join(" | "));
});
Then("o {string} não deve ter o alerta {string}", async function (this: Mundo, nome: string, trecho: string) {
  const a = conferirRack(await rack(this, nome));
  assert.ok(!a.some((x) => x.toLowerCase().includes(trecho.toLowerCase())), a.join(" | "));
});
Then("o {string} deve ter o item {string}", async function (this: Mundo, nome: string, it: string) {
  item(await rack(this, nome), it);
});
Then("o {string} não deve ter o item {string}", async function (this: Mundo, nome: string, it: string) {
  assert.ok(!(await rack(this, nome)).itens.some((i) => i.nome === it));
});
Then("o documento versão {int} deve ter o {string} em {string}", async function (this: Mundo, v: number, it: string, pos: string) {
  const r = documentoDaVersao(await this.projeto(), v)!.racks![0];
  const i = item(r, it);
  assert.equal(faixa(i.posicao + i.u - 1, i.posicao), pos);
});
