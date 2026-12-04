import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import type { Mundo } from "../support/mundo";

Given("que estou na organização {string}", function (this: Mundo, nome: string) {
  this.entrarNaOrganizacao(nome);
});

When("entro na organização {string}", function (this: Mundo, nome: string) {
  this.entrarNaOrganizacao(nome);
});

Then("devo ver {int} projetos", async function (this: Mundo, n: number) {
  assert.equal((await this.servicos.projetos.listar()).length, n);
});

Then("devo ver {int} clientes", async function (this: Mundo, n: number) {
  assert.equal((await this.servicos.clientes.listar()).length, n);
});

Then("o projeto e o cliente devem pertencer à organização {string}", async function (this: Mundo, nome: string) {
  const org = this.organizacoes.get(nome);
  assert.equal((await this.projeto()).organizacaoId, org);
  assert.equal((await this.servicos.clientes.obter(this.ultimoClienteId)).organizacaoId, org);
});
