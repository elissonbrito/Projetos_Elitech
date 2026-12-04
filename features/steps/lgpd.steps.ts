import assert from "node:assert/strict";
import { Then, When } from "@cucumber/cucumber";
import type { BaseLegal } from "../../src/domain/cliente";
import type { Mundo } from "../support/mundo";
import { ENDERECO_PADRAO } from "./comuns.steps";

let exportacao: { cliente: unknown; locais: unknown[]; projetos: unknown[] } | undefined;

When("tento cadastrar o cliente {string} sem base legal", async function (this: Mundo, nome: string) {
  await this.tentar(() => this.servicos.clientes.cadastrar({ nome }));
});

When("cadastro o cliente {string} com base legal {string}", async function (this: Mundo, nome: string, base: string) {
  const c = await this.servicos.clientes.cadastrar({ nome, baseLegal: base as BaseLegal, canal: "whatsapp" });
  this.clientes.set(nome, c.id);
});

Then("o cliente {string} deve ter a base legal {string} com finalidade, canal e data", async function (this: Mundo, nome: string, base: string) {
  const c = await this.servicos.clientes.obter(this.clientes.get(nome)!);
  assert.equal(c.baseLegal.baseLegal, base);
  assert.ok(c.baseLegal.finalidade.length > 10);
  assert.equal(c.baseLegal.canal, "whatsapp");
  assert.ok(Date.parse(c.baseLegal.registradoEm));
});

When("exporto os dados do cliente {string}", async function (this: Mundo, nome: string) {
  exportacao = await this.servicos.clientes.exportarDados(this.clientes.get(nome)!);
});

Then("a exportação deve conter o cadastro, {int} local e {int} projeto", function (this: Mundo, l: number, p: number) {
  assert.ok(exportacao?.cliente);
  assert.equal(exportacao.locais.length, l);
  assert.equal(exportacao.projetos.length, p);
});

When("anonimizo o cliente {string}", async function (this: Mundo, nome: string) {
  await this.tentar(() => this.servicos.clientes.anonimizar(this.clientes.get(nome)!));
});

Then("o cliente não deve ter mais nome, telefone nem e-mail", async function (this: Mundo) {
  const c = await this.servicos.clientes.obter(this.ultimoClienteId);
  assert.equal(c.nome, "Titular anonimizado");
  assert.equal(c.telefone, "");
  assert.equal(c.email, "");
  assert.ok(c.anonimizadoEm);
});

Then("o local não deve ter mais endereço", async function (this: Mundo) {
  assert.equal((await this.servicos.locais.obter(this.ultimoLocalId)).endereco, "");
});

Then("as legendas das fotos devem ter sido apagadas", async function (this: Mundo) {
  const fotos = (await this.projeto()).etapas.flatMap((e) => e.fotos);
  assert.ok(fotos.length > 0);
  assert.ok(fotos.every((f) => f.legenda === ""));
});

Then("a auditoria não deve conter {string}, {string} nem o endereço do local", async function (this: Mundo, nome: string, tel: string) {
  const texto = JSON.stringify(await this.servicos.auditoria.listar());
  for (const proibido of [nome, tel, ENDERECO_PADRAO]) assert.ok(!texto.includes(proibido), `Auditoria contém "${proibido}"`);
});

Then("a auditoria deve registrar {string}", async function (this: Mundo, acao: string) {
  assert.ok((await this.servicos.auditoria.listar()).some((e) => e.acao === acao));
});
