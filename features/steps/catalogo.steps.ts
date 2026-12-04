import { Then, When } from "@cucumber/cucumber";
import assert from "node:assert/strict";
import { buscarNoCatalogo, descricaoDoItem } from "../../src/domain/catalogo";
import type { TipoNo } from "../../src/domain/diagrama";
import { CATALOGO_SUGERIDO } from "../../src/data/catalogoSugerido";
import type { Mundo } from "../support/mundo";

let achados: string[] = [];

Then("todo item do catálogo sugerido tem fonte https, especificação e quando usar", function () {
  for (const i of CATALOGO_SUGERIDO) {
    assert.match(i.fonte, /^https:\/\//, i.id);
    assert.ok(i.especificacoes && i.quandoUsar && i.modelo && i.fabricante, i.id);
  }
});
Then("nenhum item do catálogo se repete", function () {
  assert.equal(new Set(CATALOGO_SUGERIDO.map((i) => i.id)).size, CATALOGO_SUGERIDO.length);
});
When("busco {string} no catálogo", function (t: string) { achados = buscarNoCatalogo(CATALOGO_SUGERIDO, t).map((i) => i.modelo); });
When("busco {string} no catálogo só do tipo {string}", function (t: string, n: string) {
  achados = buscarNoCatalogo(CATALOGO_SUGERIDO, t, { tipoNo: n as TipoNo }).map((i) => i.modelo);
});
Then("o catálogo sugere {string}", function (m: string) { assert.ok(achados.includes(m), achados.join(", ")); });
Then("o catálogo não sugere {string}", function (m: string) { assert.ok(!achados.includes(m), achados.join(", ")); });
When("incluo no projeto {int} unidades de {string} do catálogo", async function (this: Mundo, q: number, m: string) {
  const i = CATALOGO_SUGERIDO.find((x) => x.modelo === m)!;
  await this.servicos.projetos.incluirItem(this.projetoId, { tipo: i.tipoItem, descricao: descricaoDoItem(i), fabricante: i.fabricante, codigo: i.codigo || i.modelo, quantidade: q, unidade: i.unidade });
});
