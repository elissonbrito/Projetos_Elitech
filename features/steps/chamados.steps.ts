import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import { somarMeses, type Chamado, type Nivel, type TipoChamado } from "../../src/domain/chamado";
import type { Mundo } from "../support/mundo";

let chamadoId = "";
const base = (m: Mundo) => ({ clienteId: m.ultimoClienteId, localId: m.ultimoLocalId });
const abrir = async (m: Mundo, titulo: string, u: number, i: number, extra: Partial<Parameters<Mundo["servicos"]["chamados"]["abrir"]>[0]> = {}) => {
  const c = await m.servicos.chamados.abrir({ ...base(m), tipo: "incidente", titulo, urgencia: u as Nivel, impacto: i as Nivel, ...extra });
  chamadoId = c.id;
  return c;
};
const atual = (m: Mundo): Promise<Chamado> => m.servicos.chamados.obter(chamadoId);

When("abro o chamado {string} do tipo {string} com urgência {int} e impacto {int}", async function (this: Mundo, t: string, tipo: string, u: number, i: number) {
  await abrir(this, t, u, i, { tipo: tipo as TipoChamado });
});
Given("que abri o chamado {string} com urgência {int} e impacto {int}", async function (this: Mundo, t: string, u: number, i: number) { await abrir(this, t, u, i); });
Given("que abri o chamado {string} ligado ao ativo {string}", async function (this: Mundo, t: string, ativo: string) {
  const a = (await this.servicos.ativos.listar()).find((x) => x.nome === ativo)!;
  await abrir(this, t, 2, 2, { ativoIds: [a.id] });
});
Given("que abri o chamado {string} pedido por {string} com a nota {string}", async function (this: Mundo, t: string, quem: string, nota: string) {
  await abrir(this, t, 2, 2, { solicitante: quem, descricao: nota });
  await this.servicos.chamados.acompanhar(chamadoId, nota);
});
When("abro {int} chamados ao mesmo tempo", async function (this: Mundo, n: number) {
  await Promise.all(Array.from({ length: n }, (_, i) => this.servicos.chamados.abrir({ ...base(this), tipo: "requisicao", titulo: `Pedido ${i}`, urgencia: 1, impacto: 1 })));
});
When("inicio o atendimento", async function (this: Mundo) { await this.servicos.chamados.iniciar(chamadoId); });
When("coloco o chamado aguardando o cliente por {string}", async function (this: Mundo, m: string) { await this.servicos.chamados.aguardarCliente(chamadoId, m); });
When("retomo o atendimento", async function (this: Mundo) { await this.servicos.chamados.retomar(chamadoId); });
When("passam {int} horas", function (this: Mundo, h: number) { this.instante += h * 3_600_000; });
When("tento resolver o chamado com a solução {string}", async function (this: Mundo, s: string) { await this.tentar(() => this.servicos.chamados.resolver(chamadoId, s)); });
When("resolvo o chamado com a solução {string}", async function (this: Mundo, s: string) { await this.servicos.chamados.resolver(chamadoId, s); });
When("reabro o chamado por {string}", async function (this: Mundo, m: string) { await this.servicos.chamados.reabrir(chamadoId, m); });
When("fecho o chamado", async function (this: Mundo) { await this.servicos.chamados.fechar(chamadoId); });
When("tento acrescentar o acompanhamento {string}", async function (this: Mundo, t: string) { await this.tentar(() => this.servicos.chamados.acompanhar(chamadoId, t)); });
When("tento reabrir o chamado por {string}", async function (this: Mundo, m: string) { await this.tentar(() => this.servicos.chamados.reabrir(chamadoId, m)); });
When("anexo o resultado do iperf3 com {int} bits\\/s em {int} s no trecho {string}", async function (this: Mundo, bps: number, s: number, trecho: string) {
  const json = JSON.stringify({ start: { test_start: { protocol: "TCP" } }, end: { sum_sent: { bits_per_second: bps + 1000, seconds: s }, sum_received: { bits_per_second: bps, seconds: s } } });
  await this.servicos.chamados.medicaoIperf3(chamadoId, json, trecho);
});
When("anexo o texto {string} como resultado do iperf3", async function (this: Mundo, t: string) { await this.tentar(() => this.servicos.chamados.medicaoIperf3(chamadoId, t)); });
Given("que criei o plano {string} a cada {int} meses a partir de {string}", async function (this: Mundo, t: string, meses: number, data: string) {
  await this.servicos.planos.criar({ ...base(this), titulo: t, periodicidadeMeses: meses, proxima: data });
});
When("gero as preventivas vencidas", async function (this: Mundo) { await this.servicos.planos.gerarVencidos(); });

Then("o chamado deve ter a prioridade {string}, resposta em {int} h e solução em {int} h", async function (this: Mundo, p: string, r: number, s: number) {
  const c = await atual(this);
  assert.equal(c.prioridade, p);
  const sla = this.servicos.chamados.sla(c);
  assert.equal((Date.parse(sla.resposta.prazo) - Date.parse(c.abertoEm)) / 3_600_000, r);
  assert.equal((Date.parse(sla.solucao.prazo) - Date.parse(c.abertoEm)) / 3_600_000, s);
});
Then("os chamados devem ser {string}", async function (this: Mundo, lista: string) {
  assert.deepEqual((await this.servicos.chamados.listar()).map((c) => c.numero).sort(), lista.split(", "));
});
Then("a 1ª resposta deve constar como estourada", async function (this: Mundo) {
  const s = this.servicos.chamados.sla(await atual(this));
  assert.equal(s.resposta.estourado, true);
  assert.equal(s.resposta.cumprida, false);
});
Then("o prazo de solução deve estar pausado e não estourado", async function (this: Mundo) {
  const s = this.servicos.chamados.sla(await atual(this));
  assert.equal(s.solucao.pausado, true);
  assert.equal(s.solucao.estourado, false);
});
Then("o prazo de solução não deve estar estourado", async function (this: Mundo) {
  assert.equal(this.servicos.chamados.sla(await atual(this)).solucao.estourado, false);
});
Then("o prazo de solução deve estar estourado", async function (this: Mundo) {
  assert.equal(this.servicos.chamados.sla(await atual(this)).solucao.estourado, true);
});
Then("a fila deve ser {string}", async function (this: Mundo, lista: string) {
  assert.deepEqual((await this.servicos.chamados.fila()).map((c) => c.titulo), lista.split(", "));
});
Then("o último acompanhamento deve ser {string}", async function (this: Mundo, t: string) {
  assert.equal((await atual(this)).acompanhamentos.at(-1)?.texto, t);
});
Then("deve haver {int} chamado preventivo {string}", async function (this: Mundo, n: number, t: string) {
  const l = (await this.servicos.chamados.listar()).filter((c) => c.tipo === "preventiva" && c.titulo === t);
  assert.equal(l.length, n);
});
Then("a próxima data do plano deve ser {string}", async function (this: Mundo, d: string) {
  assert.equal((await this.servicos.planos.listar())[0].proxima, d);
});
Then("{string} mais {int} mês deve dar {string}", function (data: string, m: number, esperado: string) {
  assert.equal(somarMeses(data, m), esperado);
});
Then("o chamado não deve conter {string} nem {string}", async function (this: Mundo, a: string, b: string) {
  const t = JSON.stringify(await atual(this));
  for (const x of [a, b]) assert.ok(!t.includes(x), `Encontrado "${x}"`);
});
Then("o chamado deve manter a solução {string}", async function (this: Mundo, s: string) {
  assert.equal((await atual(this)).solucao, s);
});
Then("não devo ver chamados", async function (this: Mundo) {
  assert.equal((await this.servicos.chamados.listar()).length, 0);
});
