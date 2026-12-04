import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import { etapaAtrasada, etapasAtrasadas, progresso } from "../../src/domain/projeto";
import type { Mundo } from "../support/mundo";
import { concluirEtapaCompleta } from "./comuns.steps";

async function iniciar(m: Mundo, nome: string) {
  const r = await m.servicos.etapas.iniciar(m.projetoId, (await m.etapa(nome)).id);
  m.avisos = r.avisos;
}

When("inicio a etapa {string}", async function (this: Mundo, nome: string) {
  await this.tentar(() => iniciar(this, nome));
});

Given("que iniciei a etapa {string}", async function (this: Mundo, nome: string) {
  await iniciar(this, nome);
});

Then("a etapa {string} deve estar {string}", async function (this: Mundo, nome: string, status: string) {
  assert.equal((await this.etapa(nome)).status, status);
});

Then("devo ser avisado de que {string} ainda não foi concluída", function (this: Mundo, nome: string) {
  assert.ok(this.avisos.some((a) => a.includes(`"${nome}"`)), `Avisos: ${this.avisos.join(" | ")}`);
});

When("concluo a etapa {string}", async function (this: Mundo, nome: string) {
  await this.tentar(async () => this.servicos.etapas.concluir(this.projetoId, (await this.etapa(nome)).id));
});

Given("que marquei todo o checklist obrigatório da etapa {string}", async function (this: Mundo, nome: string) {
  const e = await this.etapa(nome);
  for (const c of e.checklist.filter((x) => x.obrigatorio)) await this.servicos.etapas.marcarItem(this.projetoId, e.id, c.id, true);
});

async function anexar(m: Mundo, legenda: string, nome: string, conteudo = m.fotoDeTeste()) {
  await m.servicos.etapas.anexarFoto(m.projetoId, (await m.etapa(nome)).id, { conteudo, tipoMime: "image/jpeg", legenda });
}

When("anexo uma foto {string} à etapa {string}", async function (this: Mundo, legenda: string, nome: string) {
  await this.tentar(() => anexar(this, legenda, nome));
});

Given("que anexei uma foto {string} à etapa {string}", async function (this: Mundo, legenda: string, nome: string) {
  await anexar(this, legenda, nome);
});

When("anexo uma foto vazia à etapa {string}", async function (this: Mundo, nome: string) {
  await this.tentar(() => anexar(this, "vazia", nome, new Uint8Array()));
});

Then("a foto {string} deve ter código de integridade SHA-256", async function (this: Mundo, legenda: string) {
  const foto = (await this.projeto()).etapas.flatMap((e) => e.fotos).find((f) => f.legenda === legenda);
  assert.match(foto!.sha256, /^[0-9a-f]{64}$/);
});

async function marcar(m: Mundo, n: number, nome: string, feito: boolean) {
  const e = await m.etapa(nome);
  await m.servicos.etapas.marcarItem(m.projetoId, e.id, e.checklist[n - 1].id, feito);
}

When("(que )marco o item {int} do checklist da etapa {string}", async function (this: Mundo, n: number, nome: string) {
  await this.tentar(() => marcar(this, n, nome, true));
});

Given("que marquei o item {int} do checklist da etapa {string}", async function (this: Mundo, n: number, nome: string) {
  await marcar(this, n, nome, true);
});

When("desmarco o item {int} do checklist da etapa {string}", async function (this: Mundo, n: number, nome: string) {
  await marcar(this, n, nome, false);
});

Then("o item {int} do checklist da etapa {string} deve estar feito com data", async function (this: Mundo, n: number, nome: string) {
  const c = (await this.etapa(nome)).checklist[n - 1];
  assert.equal(c.feito, true);
  assert.ok(c.feitoEm);
});

Then("o item {int} do checklist da etapa {string} deve estar pendente", async function (this: Mundo, n: number, nome: string) {
  const c = (await this.etapa(nome)).checklist[n - 1];
  assert.equal(c.feito, false);
  assert.equal(c.feitoEm, undefined);
});

When("acrescento o item {string} ao checklist da etapa {string}", async function (this: Mundo, texto: string, nome: string) {
  await this.servicos.etapas.acrescentarItem(this.projetoId, (await this.etapa(nome)).id, texto);
});

Then("o checklist da etapa {string} deve conter {string}", async function (this: Mundo, nome: string, texto: string) {
  assert.ok((await this.etapa(nome)).checklist.some((c) => c.texto === texto));
});

When("bloqueio a etapa {string} com o motivo {string}", async function (this: Mundo, nome: string, motivo: string) {
  await this.tentar(async () => this.servicos.etapas.bloquear(this.projetoId, (await this.etapa(nome)).id, motivo));
});

When("marco a etapa {string} como não se aplica com a justificativa {string}", async function (this: Mundo, nome: string, j: string) {
  await this.tentar(async () => this.servicos.etapas.naoSeAplica(this.projetoId, (await this.etapa(nome)).id, j));
});

When("concluo as etapas {string}", async function (this: Mundo, nomes: string) {
  for (const nome of nomes.split(",").map((s) => s.trim())) await concluirEtapaCompleta(this, nome);
});

Then("o progresso do projeto deve ser {int}%", async function (this: Mundo, pct: number) {
  assert.equal(progresso(await this.projeto()), pct);
});

Given("que a etapa {string} estava prevista de {string} a {string}", async function (this: Mundo, nome: string, inicio: string, fim: string) {
  await this.servicos.etapas.definirPrevisao(this.projetoId, (await this.etapa(nome)).id, inicio, fim);
});

Then("a etapa {string} deve aparecer como atrasada", async function (this: Mundo, nome: string) {
  assert.equal(etapaAtrasada(await this.etapa(nome), this.relogio()), true);
});

Then("o projeto deve ter {int} etapa atrasada", async function (this: Mundo, n: number) {
  assert.equal(etapasAtrasadas(await this.projeto(), this.relogio()).length, n);
});

When("reabro a etapa {string}", async function (this: Mundo, nome: string) {
  await this.tentar(async () => this.servicos.etapas.reabrir(this.projetoId, (await this.etapa(nome)).id));
});
