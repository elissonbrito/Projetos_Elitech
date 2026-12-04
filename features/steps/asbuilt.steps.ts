import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import { gerarAsBuiltPdf } from "../../src/pdf/asBuiltPdf";
import type { Mundo } from "../support/mundo";

type Dados = Awaited<ReturnType<Mundo["servicos"]["asBuilt"]["dados"]>>;
let dados: Dados | undefined;

Given("que as câmeras estão ligadas ao switch com {int} metros de cabo", async function (this: Mundo, m: number) {
  const d = (await this.projeto()).diagrama!;
  const ligacoes = d.nos.filter((n) => n.tipo === "camera").map((n) => ({ id: `l-${n.id}`, origem: "s0", destino: n.id, tipo: "utp" as const, metros: m }));
  await this.servicos.projetos.salvarDiagrama(this.projetoId, { ...d, ligacoes });
});
When("tento gerar o as-built", async function (this: Mundo) { await this.tentar(() => this.servicos.asBuilt.dados(this.projetoId)); });
When("gero o as-built", async function (this: Mundo) { dados = await this.servicos.asBuilt.dados(this.projetoId); });
When("tento gerar o as-built com as senhas", async function (this: Mundo) {
  await this.tentar(() => this.servicos.asBuilt.dados(this.projetoId, { incluirSenhas: true }));
});
When("gero o as-built com as senhas", async function (this: Mundo) { dados = await this.servicos.asBuilt.dados(this.projetoId, { incluirSenhas: true }); });

Then("o as-built deve ter {int} equipamentos e {int} ligações", function (a: number, l: number) {
  assert.equal(dados!.ativos.length, a);
  assert.equal(dados!.ligacoes.length, l);
  assert.deepEqual(dados!.ligacoes[0], { de: "Switch PoE", para: "Câmera 1", tipo: "Cabo UTP", metros: 35 });
});
Then("o as-built não deve ter acessos", function () { assert.equal(dados!.acessos, undefined); });
Then("o as-built deve trazer o acesso {string} com a senha {string}", function (r: string, s: string) {
  assert.equal(dados!.acessos?.find((a) => a.rotulo === r)?.senha, s);
});
Then("o PDF do as-built deve ser gerado", function () {
  const pdf = Buffer.from(gerarAsBuiltPdf({ ...dados!, plantas: [], fotos: [] }));
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
});
