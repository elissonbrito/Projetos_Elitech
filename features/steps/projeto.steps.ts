import { normasDeReferencia } from "../../src/domain/normas";
import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import { documentoDaVersao } from "../../src/domain/projeto";
import type { Mundo } from "../support/mundo";
import { concluirEtapaCompleta } from "./comuns.steps";

const lista = (texto: string) => texto.split(",").map((s) => s.trim()).filter(Boolean);

Then("o projeto deve ter o número {string}", async function (this: Mundo, numero: string) {
  assert.equal((await this.projeto()).numero, numero);
});

Then("o status do projeto deve ser {string}", async function (this: Mundo, status: string) {
  assert.equal((await this.projeto()).status, status);
});

Then("o projeto deve ter as etapas {string}", async function (this: Mundo, nomes: string) {
  assert.deepEqual((await this.projeto()).etapas.map((e) => e.nome), lista(nomes));
});

Then("o projeto deve ter {int} etapas", async function (this: Mundo, n: number) {
  assert.equal((await this.projeto()).etapas.length, n);
});

Then("as etapas devem estar agrupadas nas frentes {string}", async function (this: Mundo, frentes: string) {
  assert.deepEqual([...new Set((await this.projeto()).etapas.map((e) => e.frente))], lista(frentes));
});

When("crio um projeto do cliente {string} no local {string}", async function (this: Mundo, cliente: string, local: string) {
  await this.tentar(() =>
    this.servicos.projetos.criar({ clienteId: this.clientes.get(cliente)!, localId: this.locais.get(local)!, titulo: "Teste", servicos: ["cftv"] }),
  );
});

When("defino a previsão do projeto de {string} a {string}", async function (this: Mundo, inicio: string, fim: string) {
  await this.tentar(() => this.servicos.projetos.definirPrevisao(this.projetoId, inicio, fim));
});

When("emito o documento para orçamento", async function (this: Mundo) {
  await this.tentar(() => this.servicos.projetos.emitirDocumento(this.projetoId));
});

Given("que emiti o documento para orçamento", async function (this: Mundo) {
  await this.servicos.projetos.emitirDocumento(this.projetoId);
});

When("defino o escopo {string}", async function (this: Mundo, escopo: string) {
  await this.tentar(() => this.servicos.projetos.definirEscopo(this.projetoId, escopo));
});

Then("o projeto deve ter o documento na versão {int}", async function (this: Mundo, versao: number) {
  const versoes = (await this.projeto()).documentos.map((d) => d.versao);
  assert.equal(Math.max(...versoes), versao);
});

Then("o documento versão {int} deve ter um código de integridade", async function (this: Mundo, versao: number) {
  assert.match(documentoDaVersao(await this.projeto(), versao)!.hash, /^[0-9a-f]{64}$/);
});

Then("o documento versão {int} deve continuar com {int} {string}", async function (this: Mundo, versao: number, qtd: number, item: string) {
  const doc = documentoDaVersao(await this.projeto(), versao)!;
  assert.equal(doc.itens.find((i) => i.descricao === item)?.quantidade, qtd);
});

When("registro a aprovação com o orçamento {string} baseado na versão {int}", async function (this: Mundo, ref: string, versao: number) {
  await this.tentar(() => this.servicos.projetos.registrarAprovacao(this.projetoId, { referenciaOrcamento: ref, versaoDocumento: versao }));
});

Then("a aprovação deve citar o orçamento {string} e a versão {int}", async function (this: Mundo, ref: string, versao: number) {
  const a = (await this.projeto()).aprovacao!;
  assert.equal(a.referenciaOrcamento, ref);
  assert.equal(a.versaoDocumento, versao);
});

When("registro a recusa com o motivo {string}", async function (this: Mundo, motivo: string) {
  await this.tentar(() => this.servicos.projetos.registrarRecusa(this.projetoId, motivo));
});

When("reabro o projeto", async function (this: Mundo) {
  await this.tentar(() => this.servicos.projetos.reabrir(this.projetoId));
});

When("inicio a execução do projeto", async function (this: Mundo) {
  await this.tentar(() => this.servicos.projetos.iniciarExecucao(this.projetoId));
});

When("concluo o projeto", async function (this: Mundo) {
  await this.tentar(() => this.servicos.projetos.concluir(this.projetoId));
});

When("concluo todas as etapas do projeto", async function (this: Mundo) {
  for (const e of (await this.projeto()).etapas) await concluirEtapaCompleta(this, e.nome);
});

When("cancelo o projeto com o motivo {string}", async function (this: Mundo, motivo: string) {
  await this.tentar(() => this.servicos.projetos.cancelar(this.projetoId, motivo));
});

When("defino o responsável técnico {string}", async function (this: Mundo, texto: string) {
  await this.tentar(() => this.servicos.projetos.definirResponsavelTecnico(this.projetoId, texto));
});

Then("o documento versão {int} deve ter o responsável técnico {string}", async function (this: Mundo, versao: number, texto: string) {
  assert.equal(documentoDaVersao(await this.projeto(), versao)?.responsavelTecnico, texto);
});

let normasCalculadas: string[] = [];
Then("as normas de {string} e {string} devem incluir {string} e {string}", function (f1: string, f2: string, n1: string, n2: string) {
  normasCalculadas = normasDeReferencia([f1, f2]);
  assert.ok(normasCalculadas.includes(n1) && normasCalculadas.includes(n2), JSON.stringify(normasCalculadas));
});

Then("a norma {string} deve aparecer uma vez só", function (n: string) {
  assert.equal(normasCalculadas.filter((x) => x === n).length, 1);
});

Then("o documento versão {int} deve ter no dimensionamento {string} igual a {string}", async function (this: Mundo, v: number, rotulo: string, valor: string) {
  const linhas = documentoDaVersao(await this.projeto(), v)?.dimensionamento?.flatMap((c) => c.linhas) ?? [];
  assert.equal(linhas.find((l) => l.rotulo === rotulo)?.valor, valor, JSON.stringify(linhas));
});

Then("o documento versão {int} deve ter o diagrama com {int} aparelhos", async function (this: Mundo, v: number, n: number) {
  assert.equal(documentoDaVersao(await this.projeto(), v)?.diagrama?.nos.length, n);
});
