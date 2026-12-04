import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import type { Mundo } from "../support/mundo";

let codigoAnotado = "";
let codigoAntigo = "";
const idDo = async (m: Mundo, rotulo: string) => {
  const s = (await m.servicos.cofre.listar()).find((x) => x.rotulo === rotulo);
  assert.ok(s, `Acesso "${rotulo}" não encontrado`);
  return s.id;
};
const guardar = (m: Mundo, rotulo: string, usuario: string, senha: string) =>
  m.servicos.cofre.salvar({ clienteId: m.ultimoClienteId, localId: m.ultimoLocalId, rotulo, usuario, senha, endereco: "", observacoes: "" });

When("tento criar o cofre com a senha mestra {string}", async function (this: Mundo, s: string) { await this.tentar(() => this.servicos.cofre.criar(s)); });
Given("que criei o cofre com a senha mestra {string}", async function (this: Mundo, s: string) { await this.servicos.cofre.criar(s); });
Given("que criei o cofre com a senha mestra {string} e anotei o código de recuperação", async function (this: Mundo, s: string) {
  codigoAnotado = await this.servicos.cofre.criar(s);
  assert.match(codigoAnotado, /^([A-Z2-9]{4}-){5}[A-Z2-9]{4}$/);
});
When("guardo o acesso {string} com usuário {string} e senha {string}", async function (this: Mundo, r: string, u: string, s: string) { await guardar(this, r, u, s); });
When("tento guardar o acesso {string} com usuário {string} e senha {string}", async function (this: Mundo, r: string, u: string, s: string) {
  await this.tentar(() => guardar(this, r, u, s));
});
When("tranco o cofre", function (this: Mundo) { this.servicos.cofre.trancar(); });
When("tento abrir o cofre com a senha mestra {string}", async function (this: Mundo, s: string) { await this.tentar(() => this.servicos.cofre.abrir(s)); });
When("abro o cofre com a senha mestra {string}", async function (this: Mundo, s: string) { await this.servicos.cofre.abrir(s); });
When("tento revelar {string}", async function (this: Mundo, r: string) {
  // Busca o id sem abrir (o cofre pode estar trancado)
  const ids = (await this.repos.cofre.listar()).filter((x) => x.tipo === "segredo").map((x) => x.id);
  const alvo = this.rotulos.get(r) ?? ids[0];
  await this.tentar(() => this.servicos.cofre.revelar(alvo));
});
When("passam {int} minutos", function (this: Mundo, m: number) { this.instante += m * 60_000; });
When("troco a senha mestra de {string} para {string}", async function (this: Mundo, a: string, n: string) { await this.servicos.cofre.trocarSenha(a, n); });
When("tento recuperar o cofre com o código {string} e a nova senha {string}", async function (this: Mundo, c: string, n: string) {
  await this.tentar(() => this.servicos.cofre.recuperar(c, n));
});
When("recupero o cofre com o código anotado e a nova senha {string}", async function (this: Mundo, n: string) {
  codigoAntigo = codigoAnotado;
  codigoAnotado = await this.servicos.cofre.recuperar(codigoAntigo.toLowerCase().replace(/-/g, " "), n); // aceita digitado sem hífen e minúsculo
});
When("tento recuperar o cofre com o código anotado antigo e a nova senha {string}", async function (this: Mundo, n: string) {
  await this.tentar(() => this.servicos.cofre.recuperar(codigoAntigo, n));
});
When("alguém copia a cifra de {string} para {string} direto no banco", async function (this: Mundo, de: string, para: string) {
  const [origem, destino] = [await this.repos.cofre.obter(await idDo(this, de)), await this.repos.cofre.obter(await idDo(this, para))];
  assert.ok(origem?.tipo === "segredo" && destino?.tipo === "segredo");
  this.rotulos.set(para, destino.id);
  await this.repos.cofre.salvar({ ...destino, conteudo: origem.conteudo });
});

Then("a lista do cofre deve mostrar {string} sem a senha", async function (this: Mundo, r: string) {
  const l = await this.servicos.cofre.listar({ clienteId: this.ultimoClienteId });
  assert.deepEqual(l.map((x) => x.rotulo), [r]);
  assert.ok(!("senha" in l[0]));
});
Then("ao revelar {string} devo ver a senha {string}", async function (this: Mundo, r: string, s: string) {
  assert.equal((await this.servicos.cofre.revelar(await idDo(this, r))).senha, s);
});
Then("nenhum dado gravado nem a auditoria deve conter {string} nem {string}", async function (this: Mundo, a: string, b: string) {
  const tudo = JSON.stringify(await this.repos.cofre.listar()) + JSON.stringify(await this.repos.auditoria.listar());
  for (const x of [a, b]) assert.ok(!tudo.includes(x), `Encontrado "${x}" em claro`);
});
Then("o cofre não deve ter acessos", async function (this: Mundo) {
  assert.equal((await this.repos.cofre.listar()).filter((r) => r.tipo === "segredo").length, 0);
});
Then("o cofre ainda não deve existir", async function (this: Mundo) {
  assert.equal((await this.servicos.cofre.estado()).criado, false);
});
