import { metragemEstimada } from "../../src/domain/planta";
import assert from "node:assert/strict";
import { defineParameterType, Given, Then, When } from "@cucumber/cucumber";
import { caminhoDaPlanta } from "../../src/domain/projeto";
import { ehSha256 } from "../../src/domain/integridade";
import type { TipoNo } from "../../src/domain/diagrama";
import { criarRepositoriosEmMemoria } from "../../src/infra/repositorioMemoria";
import type { Mundo } from "../support/mundo";

/** "(0,1; 0,5)" → { x: 0.1, y: 0.5 } */
defineParameterType({
  name: "coordenada",
  regexp: /\((\d+(?:,\d+)?); (\d+(?:,\d+)?)\)/,
  transformer: (x: string, y: string) => ({ x: Number(x.replace(",", ".")), y: Number(y.replace(",", ".")) }),
});
type C = { x: number; y: number };

const IMAGEM = new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4]);
let plantaId = "";
const pontos = new Map<string, string>();
const TIPO: Record<string, TipoNo> = { "a câmera": "camera", "o switch PoE": "switch_poe" };

async function adicionar(m: Mundo, nome: string, tipoMime = "image/png", largura = 1000, altura = 800) {
  const p = await m.servicos.plantas.adicionar(m.projetoId, { nome, conteudo: IMAGEM, tipoMime, largura, altura });
  plantaId = p.plantas!.at(-1)!.id;
}
async function marcar(m: Mundo, artigoTipo: string, rotulo: string, c: C) {
  const p = await m.servicos.plantas.marcarPonto(m.projetoId, plantaId, { tipo: TIPO[artigoTipo], rotulo, ...c });
  pontos.set(rotulo, p.plantas!.find((x) => x.id === plantaId)!.pontos.find((x) => x.rotulo === rotulo)!.id);
}

Given("que adicionei a planta {string} com {int} × {int} px", async function (this: Mundo, n: string, l: number, a: number) {
  await adicionar(this, n, "image/png", l, a);
});
When("adiciono a planta {string} com {int} × {int} px", async function (this: Mundo, n: string, l: number, a: number) {
  await adicionar(this, n, "image/png", l, a);
});
When("tento adicionar a planta {string} do tipo {string}", async function (this: Mundo, n: string, tipo: string) {
  await this.tentar(() => adicionar(this, n, tipo));
});
Given("que calibrei a escala com os pontos {coordenada} e {coordenada} medindo {numero} m", async function (this: Mundo, a: C, b: C, metros: number) {
  await this.servicos.plantas.calibrar(this.projetoId, plantaId, a, b, metros);
});
Given("que marquei a câmera {string} em {coordenada}", async function (this: Mundo, r: string, c: C) {
  await marcar(this, "a câmera", r, c);
});
Given("que marquei o switch PoE {string} em {coordenada}", async function (this: Mundo, r: string, c: C) {
  await marcar(this, "o switch PoE", r, c);
});
When("tento marcar a câmera {string} em {coordenada}", async function (this: Mundo, r: string, c: C) {
  await this.tentar(() => marcar(this, "a câmera", r, c));
});
When("tento medir a distância entre {string} e {string}", async function (this: Mundo, a: string, b: string) {
  await this.tentar(() => this.servicos.plantas.distancia(this.projetoId, plantaId, pontos.get(a)!, pontos.get(b)!));
});
When("levo os pontos da planta para o diagrama", async function (this: Mundo) {
  await this.servicos.plantas.levarAoDiagrama(this.projetoId, plantaId);
});
When("renomeio o ponto {string} para {string}", async function (this: Mundo, de: string, para: string) {
  await this.servicos.plantas.alterarPonto(this.projetoId, plantaId, pontos.get(de)!, { rotulo: para });
});

Then("o projeto deve ter a planta {string} guardada no aparelho com código de integridade", async function (this: Mundo, nome: string) {
  const p = await this.projeto();
  const pl = p.plantas!.find((x) => x.nome === nome)!;
  assert.ok(ehSha256(pl.sha256));
  assert.ok(await this.arquivosLocais.ler(caminhoDaPlanta(p, pl.id)));
});
Then("a distância entre {string} e {string} deve ser {numero} m", async function (this: Mundo, a: string, b: string, m: number) {
  assert.equal(await this.servicos.plantas.distancia(this.projetoId, plantaId, pontos.get(a)!, pontos.get(b)!), m);
});
Then("o diagrama deve ter {int} aparelhos", async function (this: Mundo, n: number) {
  assert.equal((await this.projeto()).diagrama?.nos.length, n);
});
Then("o diagrama deve ter o aparelho {string}", async function (this: Mundo, rotulo: string) {
  assert.ok((await this.projeto()).diagrama?.nos.some((n) => n.rotulo === rotulo));
});
Then("a planta {string} deve estar na nuvem e marcada como enviada", async function (this: Mundo, nome: string) {
  const nuvem = await criarRepositoriosEmMemoria(this.bancoRemoto, this.organizacaoId).projetos.obter(this.projetoId);
  const pl = nuvem!.plantas!.find((x) => x.nome === nome)!;
  assert.equal(pl.enviada, true);
  assert.ok(await this.arquivosRemotos.ler(caminhoDaPlanta(nuvem!, pl.id)));
});
Then("o projeto não deve ter plantas nem arquivos de planta", async function (this: Mundo) {
  const p = await this.projeto();
  assert.deepEqual(p.plantas, []);
  assert.equal(await this.arquivosLocais.ler(caminhoDaPlanta(p, plantaId)), undefined);
});

When("marco {int} câmeras sem nome ao mesmo tempo", async function (this: Mundo, n: number) {
  await Promise.all(Array.from({ length: n }, (_, i) => this.servicos.plantas.marcarPonto(this.projetoId, plantaId, { tipo: "camera", rotulo: "", x: 0.1 * (i + 1), y: 0.5 })));
});
Then("a planta deve ter os pontos {string}", async function (this: Mundo, lista: string) {
  const pl = (await this.projeto()).plantas!.find((x) => x.id === plantaId)!;
  assert.deepEqual(pl.pontos.map((p) => p.rotulo).sort(), lista.split(", "));
});

Then("o cabo estimado entre {string} e {string} deve ser {int} m", async function (this: Mundo, a: string, b: string, m: number) {
  const p = await this.projeto();
  const no = (r: string) => p.diagrama!.nos.find((n) => n.rotulo === r)!.id;
  assert.equal(metragemEstimada(p.plantas, no(a), no(b)), m);
});
