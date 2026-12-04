import assert from "node:assert/strict";
import { Given, Then, When } from "@cucumber/cucumber";
import type { BaseLegal } from "../../src/domain/cliente";
import type { TipoLocal } from "../../src/domain/local";
import type { Mundo } from "../support/mundo";

export const ENDERECO_PADRAO = "Rua das Flores, 100 - Centro, Maricá/RJ";

async function cadastrarCliente(m: Mundo, nome: string, baseLegal: string, telefone = "(21) 98888-7777") {
  const c = await m.servicos.clientes.cadastrar({ nome, telefone, email: "contato@exemplo.com.br", baseLegal: baseLegal as BaseLegal });
  m.clientes.set(nome, c.id);
  m.ultimoClienteId = c.id;
}

Given("que existe o cliente {string} com base legal {string}", async function (this: Mundo, nome: string, base: string) {
  await cadastrarCliente(this, nome, base);
});

Given("que existe o cliente {string} com telefone {string} e base legal {string}", async function (this: Mundo, nome: string, tel: string, base: string) {
  await cadastrarCliente(this, nome, base, tel);
});

Given("que o cliente tem o local {string} do tipo {string}", async function (this: Mundo, nome: string, tipo: string) {
  const l = await this.servicos.locais.criar(this.ultimoClienteId, { nome, tipo: tipo as TipoLocal, endereco: ENDERECO_PADRAO });
  this.locais.set(nome, l.id);
  this.ultimoLocalId = l.id;
});

export async function criarProjeto(m: Mundo, titulo: string, servicos: string) {
  const p = await m.servicos.projetos.criar({
    clienteId: m.ultimoClienteId,
    localId: m.ultimoLocalId,
    titulo,
    servicos: servicos.split(",").map((s) => s.trim()).filter(Boolean),
  });
  m.projetoId = p.id;
  return p;
}

Given("um projeto {string} com os serviços {string}", async function (this: Mundo, titulo: string, servicos: string) {
  await criarProjeto(this, titulo, servicos);
});

When("crio o projeto {string} com os serviços {string}", async function (this: Mundo, titulo: string, servicos: string) {
  await this.tentar(() => criarProjeto(this, titulo, servicos));
});

export async function prontoParaOrcamento(m: Mundo, titulo: string, qtd: number, item: string) {
  const p = await criarProjeto(m, titulo, "cftv");
  await m.servicos.projetos.definirEscopo(p.id, "Câmeras no salão, cozinha e caixa");
  await m.servicos.projetos.incluirItem(p.id, { tipo: "equipamento", descricao: item, unidade: "un", quantidade: qtd });
}

export async function aprovado(m: Mundo, titulo: string, qtd: number, item: string) {
  await prontoParaOrcamento(m, titulo, qtd, item);
  await m.servicos.projetos.emitirDocumento(m.projetoId);
  await m.servicos.projetos.registrarAprovacao(m.projetoId, { referenciaOrcamento: "ORC-2026-0001", versaoDocumento: 1 });
}

export async function emExecucao(m: Mundo, titulo: string) {
  await aprovado(m, titulo, 1, "Câmera IP bullet 2MP");
  await m.servicos.projetos.iniciarExecucao(m.projetoId);
}

/** Marca o checklist obrigatório, anexa foto se for exigida e conclui. */
export async function concluirEtapaCompleta(m: Mundo, nome: string) {
  const e = await m.etapa(nome);
  for (const c of e.checklist.filter((x) => x.obrigatorio && !x.feito)) await m.servicos.etapas.marcarItem(m.projetoId, e.id, c.id, true);
  if (e.exigeFoto && e.fotos.length === 0) await m.servicos.etapas.anexarFoto(m.projetoId, e.id, { conteudo: m.fotoDeTeste(), tipoMime: "image/jpeg", legenda: "evidência" });
  await m.servicos.etapas.concluir(m.projetoId, e.id);
}

Given("um projeto {string} pronto para orçamento com {int} {string}", async function (this: Mundo, t: string, q: number, i: string) {
  await prontoParaOrcamento(this, t, q, i);
});

Given("um projeto aprovado {string} com {int} {string}", async function (this: Mundo, t: string, q: number, i: string) {
  await aprovado(this, t, q, i);
});

Given("um projeto em execução {string}", async function (this: Mundo, t: string) {
  await emExecucao(this, t);
});

Given("um projeto concluído {string}", async function (this: Mundo, t: string) {
  await emExecucao(this, t);
  for (const e of (await this.projeto()).etapas) await concluirEtapaCompleta(this, e.nome);
  await this.servicos.projetos.concluir(this.projetoId);
});

Then("devo ver o erro {string}", function (this: Mundo, codigo: string) {
  assert.ok(this.erro, `Esperava o erro ${codigo}, mas a ação deu certo.`);
  assert.equal(this.erro.codigo, codigo, this.erro.message);
});
