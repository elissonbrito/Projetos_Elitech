import assert from "node:assert/strict";
import { DataTable, Given, Then, When } from "@cucumber/cucumber";
import type { Ativo, StatusAtivo } from "../../src/domain/ativo";
import type { TipoNo } from "../../src/domain/diagrama";
import type { Mundo } from "../support/mundo";

const ativoPorNome = async (m: Mundo, nome: string): Promise<Ativo> => {
  const a = (await m.servicos.ativos.listar()).find((x) => x.nome === nome);
  assert.ok(a, `Ativo "${nome}" não encontrado`);
  return a;
};
const base = (m: Mundo) => ({ clienteId: m.ultimoClienteId, localId: m.ultimoLocalId, projetoId: m.projetoId });
let encontrado: Ativo | undefined;
let resumoNmap: { novos: number; atualizados: number } | undefined;

const cadastrar = (m: Mundo, nome: string, tipo: string, extra: Record<string, string> = {}) =>
  m.servicos.ativos.cadastrar({ ...base(m), nome, tipo: tipo as TipoNo, ...extra });

Given("que cadastrei o ativo {string} do tipo {string}", async function (this: Mundo, n: string, t: string) { await cadastrar(this, n, t); });
When("cadastro o ativo {string} do tipo {string}", async function (this: Mundo, n: string, t: string) { await cadastrar(this, n, t); });
Given("que cadastrei o ativo {string} do tipo {string} com garantia até {string}", async function (this: Mundo, n: string, t: string, g: string) {
  await cadastrar(this, n, t, { garantiaAte: g });
});
When("cadastro o ativo {string} do tipo {string} com MAC {string} e IP {string}", async function (this: Mundo, n: string, t: string, mac: string, ip: string) {
  await cadastrar(this, n, t, { mac, ip });
});
When("tento cadastrar o ativo {string} do tipo {string} com MAC {string} e IP {string}", async function (this: Mundo, n: string, t: string, mac: string, ip: string) {
  await this.tentar(() => cadastrar(this, n, t, { mac, ip }));
});
When("tento cadastrar um ativo do cliente {string} no local {string}", async function (this: Mundo, cliente: string, local: string) {
  await this.tentar(() => this.servicos.ativos.cadastrar({ clienteId: this.clientes.get(cliente)!, localId: this.locais.get(local)!, nome: "X", tipo: "camera" }));
});
When("procuro a etiqueta {string}", async function (this: Mundo, c: string) {
  encontrado = undefined;
  await this.tentar(async () => { encontrado = await this.servicos.ativos.porCodigo(c); });
});
When("tento marcar o ativo {string} como {string} sem motivo", async function (this: Mundo, n: string, s: string) {
  const a = await ativoPorNome(this, n);
  await this.tentar(() => this.servicos.ativos.mudarStatus(a.id, s as StatusAtivo, ""));
});
When("marco o ativo {string} como {string} com o motivo {string}", async function (this: Mundo, n: string, s: string, motivo: string) {
  await this.servicos.ativos.mudarStatus((await ativoPorNome(this, n)).id, s as StatusAtivo, motivo);
});
When("registro no ativo {string} o evento {string}", async function (this: Mundo, n: string, ev: string) {
  await this.servicos.ativos.registrarEvento((await ativoPorNome(this, n)).id, ev);
});
Given("que o diagrama do projeto tem internet, {int} switch PoE e {int} câmeras", async function (this: Mundo, s: number, c: number) {
  const nos = [
    { id: "net", tipo: "internet" as TipoNo, rotulo: "", x: 0, y: 0 },
    ...Array.from({ length: s }, (_, i) => ({ id: `s${i}`, tipo: "switch_poe" as TipoNo, rotulo: "", x: 0, y: 0 })),
    ...Array.from({ length: c }, (_, i) => ({ id: `c${i}`, tipo: "camera" as TipoNo, rotulo: `Câmera ${i + 1}`, x: 0, y: 0 })),
  ];
  await this.servicos.projetos.salvarDiagrama(this.projetoId, { nos, ligacoes: [] });
});
When("crio os ativos a partir do diagrama", async function (this: Mundo) {
  await this.servicos.ativos.doDiagrama(this.projetoId);
});

const nmapXml = (linhas: Record<string, string>[]) =>
  `<?xml version="1.0"?><nmaprun scanner="nmap">${linhas
    .map((l) => `<host><status state="${l.estado}" reason="arp-response"/><address addr="${l.ip}" addrtype="ipv4"/>${l.mac ? `<address addr="${l.mac}" addrtype="mac" vendor="${l.fabricante}"/>` : ""}<hostnames>${l.hostname ? `<hostname name="${l.hostname}" type="PTR"/>` : ""}</hostnames></host>`)
    .join("")}</nmaprun>`;
When("importo a varredura do Nmap com:", async function (this: Mundo, t: DataTable) {
  resumoNmap = await this.servicos.ativos.importarNmap(nmapXml(t.hashes()), base(this));
});
When("importo o texto {string} como varredura do Nmap", async function (this: Mundo, texto: string) {
  await this.tentar(() => this.servicos.ativos.importarNmap(texto, base(this)));
});
When("exporto o inventário em CSV", async function (this: Mundo) {
  this.saida = await this.servicos.ativos.inventarioCsv();
});

Then("o ativo {string} deve ter a etiqueta {string} e o MAC {string}", async function (this: Mundo, n: string, c: string, mac: string) {
  const a = await ativoPorNome(this, n);
  assert.equal(a.codigo, c);
  assert.equal(a.mac, mac);
});
Then("o ativo {string} deve ter a etiqueta {string}", async function (this: Mundo, n: string, c: string) {
  assert.equal((await ativoPorNome(this, n)).codigo, c);
});
Then("devo encontrar o ativo {string}", function (n: string) {
  assert.equal(encontrado?.nome, n);
});
Then("o histórico do ativo {string} deve ter {string} e {string}", async function (this: Mundo, n: string, a: string, b: string) {
  const eventos = (await ativoPorNome(this, n)).historico.map((h) => h.evento);
  assert.ok(eventos.includes(a) && eventos.includes(b), JSON.stringify(eventos));
});
Then("o projeto deve ter {int} ativos", async function (this: Mundo, n: number) {
  assert.equal((await this.servicos.ativos.listar({ projetoId: this.projetoId })).length, n);
});
Then("devem entrar {int} ativos novos e {int} atualizados", function (novos: number, atualizados: number) {
  assert.deepEqual(resumoNmap, { novos, atualizados });
});
Then("nenhum ativo deve conter {string}, {string} nem {string}", async function (this: Mundo, a: string, b: string, c: string) {
  const tudo = JSON.stringify(await this.servicos.ativos.listar()) + JSON.stringify(await this.servicos.auditoria.listar());
  for (const x of [a, b, c]) assert.ok(!tudo.includes(x), `Encontrado "${x}"`);
});
Then("o ativo com MAC {string} deve ter o IP {string}", async function (this: Mundo, mac: string, ip: string) {
  assert.equal((await this.servicos.ativos.listar()).find((a) => a.mac === mac)?.ip, ip);
});
Then("o CSV deve começar com {string}", function (this: Mundo, inicio: string) {
  assert.ok(this.saida.startsWith(inicio), this.saida);
});
Then("o CSV deve conter a linha que começa com {string}", function (this: Mundo, inicio: string) {
  assert.ok(this.saida.split("\r\n").some((l) => l.startsWith(inicio)), this.saida);
});
Then("a lista de garantias vencendo em {int} dias deve ter só {string}", async function (this: Mundo, d: number, n: string) {
  assert.deepEqual((await this.servicos.ativos.garantiaVencendo(d)).map((a) => a.nome), [n]);
});
Then("não devo ver ativos", async function (this: Mundo) {
  assert.equal((await this.servicos.ativos.listar()).length, 0);
});
