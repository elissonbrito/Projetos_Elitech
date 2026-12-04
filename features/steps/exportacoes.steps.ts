import assert from "node:assert/strict";
import { Then, When } from "@cucumber/cucumber";
import type { ListaParaOrcamento } from "../../src/domain/exportacoes";
import { gerarPropostaPdf } from "../../src/pdf/propostaPdf";
import type { Mundo } from "../support/mundo";

const linhas = (texto: string) => texto.replace(/^﻿/, "").split("\r\n").filter(Boolean);
const json = (m: Mundo) => JSON.parse(m.saida) as ListaParaOrcamento;

When("exporto a lista para orçamento em JSON da versão {int}", async function (this: Mundo, v: number) {
  this.saida = await this.servicos.exportacoes.listaJson(this.projetoId, v);
});

When("exporto a lista para orçamento em CSV da versão {int}", async function (this: Mundo, v: number) {
  this.saida = await this.servicos.exportacoes.listaCsv(this.projetoId, v);
});

Then("o JSON deve ter o formato {string} na versão {int}", function (this: Mundo, formato: string, v: number) {
  assert.equal(json(this).formato, formato);
  assert.equal(json(this).versaoFormato, v);
});

Then("o JSON deve ter {int} item com quantidade {int}", function (this: Mundo, n: number, q: number) {
  assert.equal(json(this).itens.length, n);
  assert.equal(json(this).itens[0].quantidade, q);
});

Then("o JSON deve citar o projeto {string} e o documento versão {int}", function (this: Mundo, numero: string, v: number) {
  assert.equal(json(this).projeto.numero, numero);
  assert.equal(json(this).documento.versao, v);
});

Then("o JSON não deve conter o telefone nem o e-mail do cliente", function (this: Mundo) {
  assert.ok(!this.saida.includes("98888-7777"));
  assert.ok(!this.saida.includes("contato@exemplo.com.br"));
});

Then("o CSV deve começar com a marca de UTF-8", function (this: Mundo) {
  assert.equal(this.saida.charCodeAt(0), 0xfeff);
});

Then("o CSV deve ter o cabeçalho {string}", function (this: Mundo, cab: string) {
  assert.equal(linhas(this.saida)[0], cab);
});

Then("o CSV deve conter a linha {string}", function (this: Mundo, linha: string) {
  assert.ok(linhas(this.saida).includes(linha), `Linhas:\n${linhas(this.saida).join("\n")}`);
});

When("exporto o cronograma em CSV", async function (this: Mundo) {
  this.saida = await this.servicos.exportacoes.cronogramaCsv(this.projetoId);
});

Then("o cronograma deve ter o cabeçalho {string}", function (this: Mundo, cab: string) {
  assert.equal(linhas(this.saida)[0], cab);
});

Then(
  "o cronograma deve ter a linha da etapa {string} de {string} a {string} com {int} dias",
  function (this: Mundo, nome: string, inicio: string, fim: string, dias: number) {
    const linha = linhas(this.saida).find((l) => l.includes(nome));
    assert.ok(linha, `Linha de "${nome}" não encontrada`);
    const campos = linha.split(",");
    assert.deepEqual(campos.slice(2, 5), [inicio, fim, String(dias)]);
  },
);

When("exporto a agenda do projeto", async function (this: Mundo) {
  this.saida = await this.servicos.exportacoes.agendaIcs(this.projetoId);
});

Then("a agenda deve ter {int} evento", function (this: Mundo, n: number) {
  assert.equal(this.saida.match(/BEGIN:VEVENT/g)?.length ?? 0, n);
});

Then("o evento deve começar em {string} e terminar em {string}", function (this: Mundo, inicio: string, fim: string) {
  assert.ok(this.saida.includes(`DTSTART;VALUE=DATE:${inicio}`));
  assert.ok(this.saida.includes(`DTEND;VALUE=DATE:${fim}`));
});

When("exporto o checklist em Markdown", async function (this: Mundo) {
  this.saida = await this.servicos.exportacoes.checklistMarkdown(this.projetoId);
});

Then("o Markdown deve ter o título {string}", function (this: Mundo, titulo: string) {
  assert.equal(this.saida.split("\n")[0], `# ${titulo}`);
});

Then("o Markdown deve ter um item marcado e itens por marcar", function (this: Mundo) {
  assert.equal(this.saida.match(/- \[x\]/g)?.length, 1);
  assert.ok((this.saida.match(/- \[ \]/g)?.length ?? 0) > 1);
});

When("gero a proposta técnica em PDF da versão {int}", async function (this: Mundo, versao: number) {
  const projeto = await this.projeto();
  const cliente = await this.servicos.clientes.obter(projeto.clienteId);
  const local = await this.servicos.locais.obter(projeto.localId);
  const pdf = gerarPropostaPdf({ projeto, versao, nomeCliente: cliente.nome, nomeLocal: local.nome, tipoLocal: local.tipo, fotos: [] });
  this.saida = Buffer.from(pdf).toString("latin1");
});

Then("o arquivo deve ser um PDF", function (this: Mundo) {
  assert.ok(this.saida.startsWith("%PDF-"));
});

Then("o PDF deve trazer o número {string} e o código de integridade da versão {int}", async function (this: Mundo, numero: string, versao: number) {
  const hash = (await this.projeto()).documentos.find((d) => d.versao === versao)!.hash;
  assert.ok(this.saida.includes(numero));
  assert.ok(this.saida.includes(hash));
});

Then("o PDF não deve trazer o telefone do cliente", function (this: Mundo) {
  assert.ok(!this.saida.includes("98888-7777"));
});
