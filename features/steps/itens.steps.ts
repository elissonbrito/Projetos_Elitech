import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import type { TipoItem } from "../../src/domain/projeto";
import type { Mundo } from "../support/mundo";

const incluir = (m: Mundo, tipo: string, descricao: string, quantidade: number, unidade: string) =>
  m.servicos.projetos.incluirItem(m.projetoId, { tipo: tipo as TipoItem, descricao, quantidade, unidade });

When("incluo o item {string} {string} com {numero} {string}", async function (this: Mundo, t: string, d: string, q: number, u: string) {
  await this.tentar(() => incluir(this, t, d, q, u));
});

Given("que incluí o item {string} {string} com {numero} {string}", async function (this: Mundo, t: string, d: string, q: number, u: string) {
  await incluir(this, t, d, q, u);
});

When(
  "incluo o equipamento {string} do fabricante {string} código {string} com {numero} {string}",
  async function (this: Mundo, d: string, fabricante: string, codigo: string, q: number, u: string) {
    await this.servicos.projetos.incluirItem(this.projetoId, { tipo: "equipamento", descricao: d, fabricante, codigo, quantidade: q, unidade: u });
  },
);

const item = async (m: Mundo, descricao: string) => {
  const i = (await m.projeto()).itens.find((x) => x.descricao === descricao);
  assert.ok(i, `Item "${descricao}" não encontrado`);
  return i;
};

Then("o projeto deve ter {int} itens", async function (this: Mundo, n: number) {
  assert.equal((await this.projeto()).itens.length, n);
});

Then("o projeto deve ter {int} item do tipo {string}", async function (this: Mundo, n: number, tipo: string) {
  assert.equal((await this.projeto()).itens.filter((i) => i.tipo === tipo).length, n);
});

Then("o item {string} deve ter o fabricante {string} e o código {string}", async function (this: Mundo, d: string, f: string, c: string) {
  const i = await item(this, d);
  assert.equal(i.fabricante, f);
  assert.equal(i.codigo, c);
});

When("removo o item {string}", async function (this: Mundo, d: string) {
  await this.servicos.projetos.removerItem(this.projetoId, (await item(this, d)).id);
});

When("defino a quantidade de {string} para {int}", async function (this: Mundo, d: string, q: number) {
  await this.tentar(async () => this.servicos.projetos.editarItem(this.projetoId, (await item(this, d)).id, { quantidade: q }));
});

const calcular = (m: Mundo, t: string, d: string, q: number, u: string) =>
  m.servicos.projetos.aplicarItensCalculados(m.projetoId, "calculadora", [{ chave: d, tipo: t as TipoItem, descricao: d, quantidade: q, unidade: u }]);

Given("que uma calculadora gerou o item {string} {string} com {numero} {string}", async function (this: Mundo, t: string, d: string, q: number, u: string) {
  await calcular(this, t, d, q, u);
});

When("a calculadora recalcula o item {string} {string} com {numero} {string}", async function (this: Mundo, t: string, d: string, q: number, u: string) {
  await calcular(this, t, d, q, u);
});

Then("o item {string} deve ter quantidade {int}", async function (this: Mundo, d: string, q: number) {
  assert.equal((await item(this, d)).quantidade, q);
});

Then("o item {string} deve ter a origem {string}", async function (this: Mundo, d: string, origem: string) {
  assert.equal((await item(this, d)).origem, origem);
});
