import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import { selecionarParaEnvio, type Leitura } from "../../src/domain/monitoramento";
import type { Mundo } from "../support/mundo";

let descobertos: Awaited<ReturnType<Mundo["servicos"]["monitoramento"]["descobrir"]>> = [];
let enviados = new Map<string, { estado: string; quando: string }>();
let selecionadas: Leitura[] = [];

const monitorPorChave = async (m: Mundo, chave: string) => {
  const x = (await m.servicos.monitoramento.painel()).find((y) => y.chave === chave);
  assert.ok(x, `Monitor ${chave} não encontrado`);
  return x;
};
const chamadosDe = async (m: Mundo, titulo: string) => (await m.servicos.chamados.listar()).filter((c) => c.titulo === titulo);

When("leio as métricas do Kuma:", async function (this: Mundo, texto: string) { descobertos = await this.servicos.monitoramento.descobrir(texto); });
When("tento ler as métricas do Kuma {string}", async function (this: Mundo, t: string) { await this.tentar(() => this.servicos.monitoramento.descobrir(t)); });
Given("que cadastrei o monitor {string}", async function (this: Mundo, chave: string) {
  await this.servicos.monitoramento.cadastrar({ chave, clienteId: this.ultimoClienteId, localId: this.ultimoLocalId });
});
When("tento cadastrar o monitor {string}", async function (this: Mundo, chave: string) {
  await this.tentar(() => this.servicos.monitoramento.cadastrar({ chave, clienteId: this.ultimoClienteId, localId: this.ultimoLocalId }));
});
Given("que cadastrei o monitor {string} ligado ao ativo {string}", async function (this: Mundo, chave: string, ativo: string) {
  const a = (await this.servicos.ativos.listar()).find((x) => x.nome === ativo)!;
  await this.servicos.monitoramento.cadastrar({ chave, clienteId: this.ultimoClienteId, localId: this.ultimoLocalId, ativoId: a.id });
});
When("o agente manda {string} {string} às {string}", function (this: Mundo, chave: string, estado: string, quando: string) {
  this.leiturasNaNuvem.push({ chave, estado: estado as Leitura["estado"], quando: new Date(quando).toISOString() });
  this.instante = Math.max(this.instante, Date.parse(quando));
});
When("busco as leituras na nuvem", async function (this: Mundo) { await this.servicos.monitoramento.buscarDaNuvem(); });
When("resolvo o chamado do monitor com a solução {string}", async function (this: Mundo, s: string) {
  const m = (await this.servicos.monitoramento.painel())[0];
  await this.servicos.chamados.resolver(m.chamadoId!, s);
});
When("importo as métricas do Kuma com {string} valendo {int}", async function (this: Mundo, chave: string, v: number) {
  await this.servicos.monitoramento.importarMetricas(`monitor_status{monitor_name="${chave}",monitor_type="ping",monitor_hostname="10.0.0.1"} ${v}\n`);
});
Given("que o agente já enviou {string} {string} às {string}", function (chave: string, estado: string, quando: string) {
  enviados = new Map([[chave, { estado, quando }]]);
});
When("o Kuma mostra {string} {string} às {string}", function (chave: string, estado: string, quando: string) {
  selecionadas = selecionarParaEnvio(enviados, [{ chave, estado: estado as Leitura["estado"], quando }]);
});

Then("devo descobrir o monitor {string} no estado {string} com {int} ms sugerindo o ativo {string}", function (chave: string, estado: string, ms: number, ativo: string) {
  const d = descobertos.find((x) => x.chave === chave);
  assert.ok(d, JSON.stringify(descobertos));
  assert.equal(d.estado, estado);
  assert.equal(d.latenciaMs, ms);
  assert.equal(d.ativoSugerido?.nome, ativo);
});
Then("devo descobrir o monitor {string} sem estado", function (chave: string) {
  const d = descobertos.find((x) => x.chave === chave);
  assert.ok(d, JSON.stringify(descobertos));
  assert.equal(d.estado, undefined);
});
Then("deve haver {int} chamado(s) {string} com prioridade {string} ligado ao ativo {string}", async function (this: Mundo, n: number, t: string, p: string, ativo: string) {
  const l = await chamadosDe(this, t);
  assert.equal(l.length, n);
  assert.equal(l[0].prioridade, p);
  const ids = ativo ? [(await this.servicos.ativos.listar()).find((a) => a.nome === ativo)!.id] : [];
  assert.deepEqual(l[0].ativoIds, ids);
});
Then("deve haver {int} chamados {string}", async function (this: Mundo, n: number, t: string) {
  assert.equal((await chamadosDe(this, t)).length, n);
});
Then("o monitor {string} deve estar {string}", async function (this: Mundo, chave: string, e: string) {
  assert.equal((await monitorPorChave(this, chave)).estado, e);
});
Then("o chamado do monitor deve ter o acompanhamento {string}", async function (this: Mundo, texto: string) {
  const m = (await this.servicos.monitoramento.painel())[0];
  const c = await this.servicos.chamados.obter(m.chamadoId!);
  assert.ok(c.acompanhamentos.some((a) => a.texto === texto), JSON.stringify(c.acompanhamentos.map((a) => a.texto)));
});
Then("nenhum chamado deve ter sido aberto", async function (this: Mundo) {
  assert.equal((await this.servicos.chamados.listar()).length, 0);
});
Then("o tempo no ar de {string} nas últimas 24 h deve ser {int}%", async function (this: Mundo, chave: string, pct: number) {
  this.instante = Date.parse("2026-12-02T12:00:00Z");
  assert.equal((await monitorPorChave(this, chave)).noAr24h, pct);
});
Then("o agente deve enviar {int} leitura\\(s)", function (n: number) { assert.equal(selecionadas.length, n); });

When("chega atrasada a leitura {string} {string} de {string}", async function (this: Mundo, chave: string, estado: string, quando: string) {
  await this.servicos.monitoramento.processar([{ chave, estado: estado as Leitura["estado"], quando: new Date(quando).toISOString() }]);
});
