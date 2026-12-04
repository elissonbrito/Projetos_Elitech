import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import type { Nivel } from "../../src/domain/chamado";
import { versaoParaAceite, type ProjetoPortal } from "../../src/domain/portal";
import type { Mundo } from "../support/mundo";

let projetoPortal: ProjetoPortal;
let n = 0;

Given("o cliente pediu pelo portal {string} com urgência {int} no ativo {string}", async function (this: Mundo, titulo: string, u: number, ativo: string) {
  const a = ativo ? (await this.servicos.ativos.listar()).find((x) => x.nome === ativo) : undefined;
  this.portalFalso.solicitacoes.push({ id: `s${++n}`, clienteId: this.ultimoClienteId, localId: this.ultimoLocalId, ...(a ? { ativoId: a.id } : {}), titulo, descricao: "pelo portal", urgencia: u as Nivel, criadaEm: "2026-12-03T10:00:00Z" });
});
Given("um pedido do portal do cliente {string} no local {string}", function (this: Mundo, cliente: string, local: string) {
  this.portalFalso.solicitacoes.push({ id: `s${++n}`, clienteId: this.clientes.get(cliente)!, localId: this.locais.get(local)!, titulo: "Pedido estranho", descricao: "", urgencia: 1, criadaEm: "2026-12-03T10:00:00Z" });
});
Given("a nuvem falha ao marcar o pedido como convertido", function (this: Mundo) { this.portalFalso.falharAoMarcar = true; });
When("a nuvem volta", function (this: Mundo) { this.portalFalso.falharAoMarcar = false; });
When("converto os pedidos do portal", async function (this: Mundo) { await this.servicos.portal.converterSolicitacoes(); });
When("tento converter os pedidos do portal", async function (this: Mundo) {
  await this.servicos.portal.converterSolicitacoes().catch(() => undefined);
});
When("tento convidar {string} para o portal", async function (this: Mundo, e: string) { await this.tentar(() => this.servicos.portal.convidar(this.ultimoClienteId, e)); });
When("convido {string} para o portal", async function (this: Mundo, e: string) { await this.servicos.portal.convidar(this.ultimoClienteId, e); });
Given("um projeto no portal com status {string}, versões {string} e aceites {string}", function (status: string, versoes: string, aceites: string) {
  const lista = (s: string) => s.split(",").filter(Boolean).map(Number);
  projetoPortal = {
    id: "p", numero: "PRJ", titulo: "", status, etapas: [], aceites: lista(aceites).map((v) => ({ versao: v, quando: "" })),
    documentos: lista(versoes).map((v) => ({ versao: v, emitidoEm: "", hash: `h${v}`, escopo: "", itens: [] })),
  };
});

Then("o chamado {string} deve ter o solicitante {string}", async function (this: Mundo, t: string, s: string) {
  assert.equal((await this.servicos.chamados.listar()).find((c) => c.titulo === t)?.solicitante, s);
});
Then("não deve sobrar pedido pendente no portal", function (this: Mundo) {
  assert.equal(this.portalFalso.solicitacoes.filter((s) => !s.chamadoId).length, 0);
});
Then("o cliente deve ter o acesso {string}", async function (this: Mundo, e: string) {
  assert.deepEqual((await this.servicos.portal.convites(this.ultimoClienteId)).map((c) => c.email), [e]);
});
Then("a auditoria não deve conter {string}", async function (this: Mundo, e: string) {
  assert.ok(!JSON.stringify(await this.repos.auditoria.listar()).includes(e));
});
Then("o cliente não deve ter acesso ao portal", async function (this: Mundo) {
  assert.equal(this.portalFalso.convites.length, 0);
});
Then("a versão para aceite deve ser {string}", function (v: string) {
  assert.equal(String(versaoParaAceite(projetoPortal)?.versao ?? "nenhuma"), v);
});
