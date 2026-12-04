import assert from "node:assert/strict";
import { DataTable, Given, Then, When } from "@cucumber/cucumber";
import { conferirDiagrama, type Diagrama, type TipoLigacao, type TipoNo } from "../../src/domain/diagrama";
import type { Mundo } from "../support/mundo";

let rascunho: Diagrama = { nos: [], ligacoes: [] };
let drawio = "";

const salvar = (m: Mundo, d: Diagrama) => m.servicos.projetos.salvarDiagrama(m.projetoId, d);
const switchCom = (portas: number, pcs: number): Diagrama => ({
  nos: [{ id: "s", tipo: "switch", rotulo: "Switch", x: 0, y: 0, portas }, ...Array.from({ length: pcs }, (_, i) => ({ id: `pc${i}`, tipo: "computador" as TipoNo, rotulo: `PC ${i + 1}`, x: 0, y: 100 }))],
  ligacoes: Array.from({ length: pcs }, (_, i) => ({ id: `l${i}`, origem: "s", destino: `pc${i}`, tipo: "utp" as TipoLigacao, metros: 10 })),
});

When("salvo o diagrama com os aparelhos:", async function (this: Mundo, t: DataTable) {
  rascunho = { nos: t.hashes().map((l, i) => ({ id: l.id, tipo: l.tipo as TipoNo, rotulo: l.rotulo.trim(), x: i * 160, y: 0 })), ligacoes: [] };
  await salvar(this, rascunho);
});
When("as ligações:", async function (this: Mundo, t: DataTable) {
  rascunho = { ...rascunho, ligacoes: t.hashes().map((l, i) => ({ id: `l${i}`, origem: l.origem, destino: l.destino, tipo: l.tipo as TipoLigacao, metros: Number(l.metros) })) };
  await salvar(this, rascunho);
});
When("salvo o diagrama com um switch de {int} portas ligado a {int} computadores", async function (this: Mundo, p: number, n: number) {
  rascunho = switchCom(p, n);
  await salvar(this, rascunho);
});
When("tento salvar um diagrama com um switch de {int} portas ligado a {int} computadores", async function (this: Mundo, p: number, n: number) {
  await this.tentar(() => salvar(this, switchCom(p, n)));
});
When("tento salvar um diagrama com ligação para um aparelho inexistente", async function (this: Mundo) {
  await this.tentar(() => salvar(this, { nos: [{ id: "a", tipo: "switch", rotulo: "", x: 0, y: 0 }], ligacoes: [{ id: "l", origem: "a", destino: "fantasma", tipo: "utp", metros: 3 }] }));
});
When("gero os itens a partir do diagrama", async function (this: Mundo) {
  await this.servicos.projetos.aplicarDiagrama(this.projetoId);
});
When("exporto o diagrama para o draw.io", async function (this: Mundo) {
  drawio = await this.servicos.exportacoes.drawio(this.projetoId);
});
Given("que o projeto foi cancelado", async function (this: Mundo) {
  await this.servicos.projetos.cancelar(this.projetoId, "Cliente desistiu");
});

const alertas = async (m: Mundo) => conferirDiagrama((await m.projeto()).diagrama!);
Then("o diagrama não deve ter alertas", async function (this: Mundo) {
  assert.deepEqual(await alertas(this), []);
});
Then("o diagrama deve ter o alerta {string}", async function (this: Mundo, trecho: string) {
  const a = await alertas(this);
  assert.ok(a.some((x) => x.includes(trecho)), JSON.stringify(a));
});
Then("o arquivo deve ter {int} aparelhos e {int} ligações no formato do draw.io", function (nos: number, ligs: number) {
  assert.match(drawio, /^<mxfile [^>]*><diagram [^>]*><mxGraphModel><root>/);
  assert.equal((drawio.match(/vertex="1"/g) ?? []).length, nos);
  assert.equal((drawio.match(/edge="1"[^>]*source="s"/g) ?? []).length, ligs);
});
Then("o arquivo deve conter {string}", function (trecho: string) {
  assert.ok(drawio.includes(trecho), drawio);
});
