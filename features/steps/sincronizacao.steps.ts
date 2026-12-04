import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import { conteudoDoDocumento, definirEscopo, emitirDocumento, marcarItemChecklist, type Projeto } from "../../src/domain/projeto";
import { sha256Hex } from "../../src/domain/integridade";
import type { Mundo } from "../support/mundo";

const nuvem = (m: Mundo) => m.repositoriosRemotos();
const projetoNaNuvem = async (m: Mundo) => (await nuvem(m).projetos.obter(m.projetoId)) as Projeto;

async function sincronizar(m: Mundo) {
  assert.ok(m.sincronizador, "A sincronização não está ligada neste cenário.");
  return m.sincronizador.sincronizar();
}

Given("que a sincronização com a nuvem está ligada", function (this: Mundo) {
  this.sincronizacaoLigada = true;
  this.montar();
});

Given("que sincronizei com a nuvem", async function (this: Mundo) {
  const r = await sincronizar(this);
  assert.equal(r.pendentes, 0);
});

When("sincronizo", async function (this: Mundo) {
  await sincronizar(this);
});

Given("que estou sem internet", function (this: Mundo) {
  this.online = false;
});

When("a internet volta e sincronizo", async function (this: Mundo) {
  this.online = true;
  await sincronizar(this);
});

Given("que a nuvem está recusando gravações", function (this: Mundo) {
  this.nuvemFalhando = true;
});

Then("deve haver pendências de sincronização", async function (this: Mundo) {
  assert.ok((await this.sincronizador!.pendentes()).length > 0);
});

Then("não deve haver pendências de sincronização", async function (this: Mundo) {
  assert.deepEqual(await this.sincronizador!.pendentes(), []);
});

const itemNaNuvem = async (m: Mundo, n: number, etapa: string) => (await m.etapa(etapa, await projetoNaNuvem(m))).checklist[n - 1].feito;

Then("a nuvem ainda não deve ter o item {int} da etapa {string} marcado", async function (this: Mundo, n: number, etapa: string) {
  assert.equal(await itemNaNuvem(this, n, etapa), false);
});

Then("a nuvem deve ter o item {int} da etapa {string} marcado", async function (this: Mundo, n: number, etapa: string) {
  assert.equal(await itemNaNuvem(this, n, etapa), true);
});

Then("a foto {string} deve ter sido enviada para a nuvem", async function (this: Mundo, legenda: string) {
  const p = await projetoNaNuvem(this);
  const etapa = p.etapas.find((e) => e.fotos.some((f) => f.legenda === legenda))!;
  const foto = etapa.fotos.find((f) => f.legenda === legenda)!;
  assert.equal(foto.enviada, true);
  assert.ok(await this.arquivosRemotos.ler(`${p.organizacaoId}/${p.id}/${etapa.id}/${foto.id}`));
});

Then("a pendência deve registrar {int} tentativa com erro", async function (this: Mundo, n: number) {
  const [pend] = await this.sincronizador!.pendentes();
  assert.equal(pend.tentativas, n);
  assert.match(pend.ultimoErro ?? "", /503/);
});

async function alguemMarcaNaNuvem(m: Mundo, n: number, etapa: string) {
  const repo = nuvem(m).projetos;
  const p = await projetoNaNuvem(m);
  const e = await m.etapa(etapa, p);
  await repo.salvar(marcarItemChecklist(p, e.id, e.checklist[n - 1].id, true, m.relogio()));
}

Given("que na nuvem alguém marcou o item {int} do checklist da etapa {string}", async function (this: Mundo, n: number, etapa: string) {
  await alguemMarcaNaNuvem(this, n, etapa);
});

Given("que depois, na nuvem, alguém marcou o item {int} do checklist da etapa {string}", async function (this: Mundo, n: number, etapa: string) {
  await alguemMarcaNaNuvem(this, n, etapa);
});

Then("no aparelho o item {int} das etapas {string} e {string} deve estar marcado", async function (this: Mundo, n: number, a: string, b: string) {
  assert.equal((await this.etapa(a)).checklist[n - 1].feito, true);
  assert.equal((await this.etapa(b)).checklist[n - 1].feito, true);
});

Then("no aparelho a etapa {string} deve ter só o item {int} marcado", async function (this: Mundo, etapa: string, n: number) {
  const marcados = (await this.etapa(etapa)).checklist.map((c, i) => (c.feito ? i + 1 : 0)).filter(Boolean);
  assert.deepEqual(marcados, [n]);
});

Given("que o projeto tem {int} {string} e escopo definido", async function (this: Mundo, q: number, item: string) {
  await this.servicos.projetos.definirEscopo(this.projetoId, "Câmeras no salão");
  await this.servicos.projetos.incluirItem(this.projetoId, { tipo: "equipamento", descricao: item, unidade: "un", quantidade: q });
});

Then("a nuvem deve ter o documento na versão {int}", async function (this: Mundo, v: number) {
  assert.ok((await projetoNaNuvem(this)).documentos.some((d) => d.versao === v));
});

let hashDaNuvem = "";

Given("que na nuvem alguém emitiu a versão {int} do documento com outro escopo", async function (this: Mundo, versao: number) {
  const p = await projetoNaNuvem(this);
  const comEscopo = definirEscopo(p, "Escopo revisado na nuvem", this.relogio());
  const hash = await sha256Hex(conteudoDoDocumento(p.numero, comEscopo.escopo, comEscopo.itens));
  const emitido = emitirDocumento(comEscopo, hash, this.relogio());
  assert.equal(emitido.documentos.at(-1)!.versao, versao);
  hashDaNuvem = hash;
  await nuvem(this).projetos.salvar(emitido);
});

Then("a nuvem deve ter {int} versões do documento", async function (this: Mundo, n: number) {
  assert.deepEqual((await projetoNaNuvem(this)).documentos.map((d) => d.versao), Array.from({ length: n }, (_, i) => i + 1));
});

Then("a versão 1 na nuvem deve ser a que foi emitida na nuvem", async function (this: Mundo) {
  assert.equal((await projetoNaNuvem(this)).documentos.find((d) => d.versao === 1)!.hash, hashDaNuvem);
});
