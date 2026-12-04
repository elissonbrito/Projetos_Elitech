import { expect, test } from "@playwright/test";

/** A BrasilAPI é simulada: o teste nunca vai à internet. */
test.beforeEach(async ({ page }) => {
  await page.route("https://brasilapi.com.br/api/cnpj/v1/**", (rota) =>
    rota.fulfill({
      json: {
        cnpj: "11222333000181",
        razao_social: "PANIFICADORA PAO QUENTE LTDA",
        nome_fantasia: "PAO QUENTE",
        descricao_situacao_cadastral: "ATIVA",
        descricao_tipo_de_logradouro: "RUA",
        logradouro: "ABREU RANGEL",
        numero: "10",
        bairro: "CENTRO",
        municipio: "MARICA",
        uf: "RJ",
        cep: "24900000",
        ddd_telefone_1: "2126370000",
        cnae_fiscal_descricao: "Fabricação de produtos de panificação",
      },
    }),
  );
});

test("empresa pelo CNPJ e troca de clientes com o orçamento", async ({ page }) => {
  await page.goto("/#/clientes");
  await page.getByRole("button", { name: "+ Novo" }).click();
  await page.getByRole("radio", { name: "Empresa (CNPJ)" }).click();
  await page.getByLabel("CNPJ").fill("11.222.333/0001-81");
  await page.getByRole("button", { name: "Buscar" }).click();
  await expect(page.getByText("PANIFICADORA PAO QUENTE LTDA")).toBeVisible();
  await expect(page.getByLabel("Nome no app (fantasia)")).toHaveValue("Pao Quente");
  await expect(page.getByLabel("Telefone")).toHaveValue("(21) 2637-0000");
  await page.getByRole("button", { name: "Salvar cliente" }).click();

  await expect(page.getByRole("heading", { name: "Pao Quente" })).toBeVisible();
  await expect(page.getByText("11.222.333/0001-81")).toBeVisible();
  await expect(page.getByText(/Sede \(endereço da Receita\)/)).toBeVisible();

  // Mesmo CNPJ de novo: recusado
  await page.goto("/#/clientes");
  await page.getByRole("button", { name: "+ Novo" }).click();
  await page.getByRole("radio", { name: "Empresa (CNPJ)" }).click();
  await page.getByLabel("CNPJ").fill("11222333000181");
  await page.getByLabel("Razão social").fill("Outra padaria");
  await page.getByLabel("Nome no app (fantasia)").fill("Outra padaria");
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await expect(page.getByText(/Este CNPJ já está cadastrado/)).toBeVisible();

  // Backup do orçamento: reconhece a empresa pelo CNPJ e traz uma cliente nova
  const backup = {
    versao: 1,
    dados: {
      "elitech:clientes": JSON.stringify([
        { id: "o-1", tipo: "PJ", nome: "Panificadora", documento: "11.222.333/0001-81", email: "", telefone: "", endereco: "", observacoes: "", consentimento: { baseLegal: "execucao_contrato", finalidade: "x", registradoEm: "2026-01-01T00:00:00Z", canal: "x" }, criadoEm: "2026-01-01T00:00:00Z" },
        { id: "o-2", tipo: "PF", nome: "Maria Souza", documento: "529.982.247-25", email: "", telefone: "(21) 99999-0000", endereco: "Rua B, 20", observacoes: "", consentimento: { baseLegal: "consentimento", finalidade: "x", registradoEm: "2026-01-01T00:00:00Z", canal: "x" }, criadoEm: "2026-01-01T00:00:00Z" },
      ]),
    },
  };
  await page.goto("/#/ajustes");
  await page.locator('input[type="file"][accept*="json"]').setInputFiles({ name: "backup.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(backup)) });
  await expect(page.getByText("Clientes: 1 novo(s), 1 reconhecido(s), 0 ignorado(s).")).toBeVisible();

  // Tudo já está no orçamento: nada a enviar
  await page.getByRole("button", { name: "Gerar arquivo de clientes novos para o orçamento" }).click();
  await expect(page.getByText("Todos os clientes já estão no orçamento.")).toBeVisible();
});
