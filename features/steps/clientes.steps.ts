import assert from "node:assert/strict";
import { DataTable, Given, Then, When } from "@cucumber/cucumber";
import type { BaseLegal, Cliente } from "../../src/domain/cliente";
import { normalizarCnpj, validarCnpj } from "../../src/domain/cnpj";
import { CHAVE_CLIENTES_ORCAMENTO, type ClienteOrcamento } from "../../src/domain/integracaoOrcamento";
import type { ListaParaOrcamento } from "../../src/domain/exportacoes";
import type { Mundo } from "../support/mundo";
import { ENDERECO_PADRAO } from "./comuns.steps";

async function porNome(m: Mundo, nome: string): Promise<Cliente> {
  const c = (await m.servicos.clientes.listar()).find((x) => x.nome === nome);
  assert.ok(c, `Cliente "${nome}" não encontrado`);
  return c;
}

// ---------- consulta à Receita ----------

Given("que a Receita responde para o CNPJ {string} com a empresa {string}", function (this: Mundo, cnpj: string, razao: string) {
  this.receita.set(normalizarCnpj(cnpj), {
    cnpj: normalizarCnpj(cnpj),
    razao_social: razao,
    nome_fantasia: "PETROBRAS",
    descricao_situacao_cadastral: "ATIVA",
    descricao_tipo_de_logradouro: "AVENIDA",
    logradouro: "REPUBLICA DO CHILE",
    numero: "65",
    complemento: "",
    bairro: "CENTRO",
    municipio: "RIO DE JANEIRO",
    uf: "RJ",
    cep: "20031170",
    ddd_telefone_1: "2121660000",
    email: null,
    cnae_fiscal_descricao: "Extração de petróleo e gás natural",
  });
});

Given("que a Receita não conhece o CNPJ {string}", function (this: Mundo, cnpj: string) {
  this.receita.delete(normalizarCnpj(cnpj));
});

Given("que o serviço de CNPJ está fora do ar", function (this: Mundo) {
  this.receitaForaDoAr = true;
});

When("consulto o CNPJ {string}", async function (this: Mundo, cnpj: string) {
  await this.tentar(async () => {
    this.ultimaConsulta = await this.servicos.clientes.consultarCnpj(cnpj);
  });
});

Then("a razão social deve ser {string}", function (this: Mundo, v: string) {
  assert.equal(this.ultimaConsulta?.razaoSocial, v);
});
Then("o nome fantasia deve ser {string}", function (this: Mundo, v: string) {
  assert.equal(this.ultimaConsulta?.nomeFantasia, v);
});
Then("o endereço deve ser {string}", function (this: Mundo, v: string) {
  assert.equal(this.ultimaConsulta?.endereco, v);
});
Then("o telefone deve ser {string}", function (this: Mundo, v: string) {
  assert.equal(this.ultimaConsulta?.telefone, v);
});
Then("a empresa deve constar como ativa", function (this: Mundo) {
  assert.equal(this.ultimaConsulta?.ativa, true);
});
Then("nenhuma consulta deve ter sido feita na internet", function (this: Mundo) {
  assert.equal(this.consultasFeitas, 0);
});
Then("o CNPJ {string} deve ser válido", function (cnpj: string) {
  assert.equal(validarCnpj(cnpj), true);
});
Then("o CNPJ {string} deve ser inválido", function (cnpj: string) {
  assert.equal(validarCnpj(cnpj), false);
});

// ---------- cadastro de empresa ----------

When("cadastro o cliente com os dados consultados e base legal {string}", async function (this: Mundo, base: string) {
  const d = this.ultimaConsulta!;
  const c = await this.servicos.clientes.cadastrar(
    {
      nome: d.nomeFantasia || d.razaoSocial,
      telefone: d.telefone,
      email: d.email,
      baseLegal: base as BaseLegal,
      empresa: { cnpj: d.cnpj, razaoSocial: d.razaoSocial, nomeFantasia: d.nomeFantasia, situacao: d.situacao, atividadePrincipal: d.atividadePrincipal, consultadoEm: new Date().toISOString() },
    },
    { enderecoSede: d.endereco },
  );
  this.clientes.set(c.nome, c.id);
  this.ultimoClienteId = c.id;
});

async function cadastrarEmpresa(m: Mundo, nome: string, cnpj: string, base: string) {
  const c = await m.servicos.clientes.cadastrar({ nome, baseLegal: base as BaseLegal, empresa: { cnpj } });
  m.clientes.set(nome, c.id);
  m.ultimoClienteId = c.id;
}

Given("que cadastrei a empresa {string} com CNPJ {string} e base legal {string}", async function (this: Mundo, n: string, c: string, b: string) {
  await cadastrarEmpresa(this, n, c, b);
});

When("cadastro a empresa {string} com CNPJ {string} e base legal {string}", async function (this: Mundo, n: string, c: string, b: string) {
  await this.tentar(() => cadastrarEmpresa(this, n, c, b));
});

Then("o cliente {string} deve ser empresa com CNPJ {string}", async function (this: Mundo, nome: string, cnpj: string) {
  assert.equal((await porNome(this, nome)).empresa?.cnpj, cnpj);
});

Then("o cliente {string} deve ter o local {string} com o endereço consultado", async function (this: Mundo, nome: string, local: string) {
  const locais = await this.servicos.locais.doCliente((await porNome(this, nome)).id);
  assert.equal(locais.find((l) => l.nome === local)?.endereco, this.ultimaConsulta?.endereco);
});

Then("o cliente {string} deve ter o local {string} com o endereço {string}", async function (this: Mundo, nome: string, local: string, endereco: string) {
  const locais = await this.servicos.locais.doCliente((await porNome(this, nome)).id);
  assert.equal(locais.find((l) => l.nome === local)?.endereco, endereco);
});

Then("o cliente {string} não deve ter CNPJ nem CPF", async function (this: Mundo, nome: string) {
  const c = await porNome(this, nome);
  assert.equal(c.empresa, undefined);
  assert.ok(!/cpf|documento/i.test(JSON.stringify(c)));
});

Then("o cliente não deve ter mais CNPJ nem razão social", async function (this: Mundo) {
  const c = await this.servicos.clientes.obter(this.ultimoClienteId);
  assert.equal(c.empresa, undefined);
  assert.ok(!JSON.stringify(c).includes("11222333000181"));
});

// ---------- troca com o sistema de orçamentos ----------

Given("um backup do sistema de orçamentos com os clientes:", function (this: Mundo, tabela: DataTable) {
  const clientes: ClienteOrcamento[] = tabela.hashes().map((l) => ({
    id: l.id,
    tipo: l.tipo as "PF" | "PJ",
    nome: l.nome.trim(),
    documento: l.documento,
    email: l.email,
    telefone: l.telefone,
    endereco: l.endereco,
    observacoes: "",
    consentimento: { baseLegal: l.baseLegal, finalidade: "Orçamentos", registradoEm: "2026-01-10T10:00:00.000Z", canal: "whatsapp" },
    criadoEm: "2026-01-10T10:00:00.000Z",
    ...(l.anonimizado === "sim" ? { anonimizadoEm: "2026-02-01T10:00:00.000Z" } : {}),
  }));
  this.backupOrcamento = JSON.stringify({
    versao: 1,
    geradoEm: "2026-11-30T10:00:00.000Z",
    dados: { [CHAVE_CLIENTES_ORCAMENTO]: JSON.stringify(clientes), "elitech:orcamentos": "[]" },
  });
});

When("importo os clientes do backup do orçamento", async function (this: Mundo) {
  this.resumoImportacao = await this.servicos.clientes.importarDoOrcamento(this.backupOrcamento);
});

When("importo o arquivo {string} como backup do orçamento", async function (this: Mundo, conteudo: string) {
  await this.tentar(() => this.servicos.clientes.importarDoOrcamento(conteudo));
});

Then(
  "devem ser importados {int} cliente(s) novo(s), {int} vinculado(s) e {int} ignorado(s)",
  function (this: Mundo, novos: number, vinculados: number, ignorados: number) {
    assert.deepEqual(this.resumoImportacao, { novos, vinculados, ignorados });
  },
);

Then("o cliente {string} deve estar vinculado ao cliente {string} do orçamento", async function (this: Mundo, nome: string, id: string) {
  assert.equal((await porNome(this, nome)).vinculoOrcamento?.clienteId, id);
});

Then("o cliente {string} deve ter a base legal {string} registrada como vinda do orçamento", async function (this: Mundo, nome: string, base: string) {
  const c = await porNome(this, nome);
  assert.equal(c.baseLegal.baseLegal, base);
  assert.match(c.baseLegal.canal, /orçamentos/);
  assert.ok(c.baseLegal.finalidade.length > 10 && Date.parse(c.baseLegal.registradoEm));
});

Then("nenhum dado dos clientes importados deve conter o CPF {string}", async function (this: Mundo, cpf: string) {
  const tudo = JSON.stringify([await this.servicos.clientes.listar(), ...(await Promise.all((await this.servicos.clientes.listar()).map((c) => this.servicos.locais.doCliente(c.id))))]);
  for (const proibido of [cpf, cpf.replace(/\D/g, "")]) assert.ok(!tudo.includes(proibido), `Encontrado "${proibido}"`);
});

Then("o cliente {string} deve ter o telefone {string}", async function (this: Mundo, nome: string, tel: string) {
  assert.equal((await porNome(this, nome)).telefone, tel);
});

When("edito o telefone do cliente {string} para {string}", async function (this: Mundo, nome: string, tel: string) {
  const c = await porNome(this, nome);
  await this.servicos.clientes.editar(c.id, { nome: c.nome, telefone: tel });
});

Then("devem existir {int} clientes", async function (this: Mundo, n: number) {
  assert.equal((await this.servicos.clientes.listar()).length, n);
});

When("gero o arquivo de clientes para o orçamento", async function (this: Mundo) {
  this.saida = (await this.servicos.clientes.arquivoParaOrcamento()).conteudo;
});

const clientesDoArquivo = (m: Mundo): ClienteOrcamento[] => {
  const raiz = JSON.parse(m.saida) as { versao: number; dados: Record<string, string> };
  assert.equal(raiz.versao, 1);
  return JSON.parse(raiz.dados[CHAVE_CLIENTES_ORCAMENTO]) as ClienteOrcamento[];
};

Then("o arquivo deve estar no formato de backup do orçamento com {int} cliente(s)", function (this: Mundo, n: number) {
  assert.equal(clientesDoArquivo(this).length, n);
});

Then("o cliente {string} do arquivo deve ter o endereço do local e a base legal {string}", function (this: Mundo, nome: string, base: string) {
  const c = clientesDoArquivo(this).find((x) => x.nome === nome);
  assert.ok(c);
  assert.equal(c.endereco, ENDERECO_PADRAO);
  assert.equal(c.consentimento.baseLegal, base);
  assert.equal(c.tipo, "PF");
  assert.equal(c.documento, "");
});

Then("o cliente {string} deve estar vinculado a si mesmo no orçamento", async function (this: Mundo, nome: string) {
  const c = await porNome(this, nome);
  assert.equal(c.vinculoOrcamento?.clienteId, c.id);
  assert.equal(c.vinculoOrcamento?.origem, "enviado");
});

Then("a lista deve identificar o cliente com CNPJ {string} e razão social {string}", function (this: Mundo, cnpj: string, razao: string) {
  const lista = JSON.parse(this.saida) as ListaParaOrcamento;
  assert.equal(lista.cliente.cnpj, cnpj);
  assert.equal(lista.cliente.razaoSocial, razao);
});

Then("a lista não deve conter telefone, e-mail nem endereço do cliente", function (this: Mundo) {
  assert.ok(!this.saida.includes(ENDERECO_PADRAO));
  assert.ok(!/telefone|email/i.test(this.saida));
});
