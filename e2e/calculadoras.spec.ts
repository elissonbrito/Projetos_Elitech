import { expect, test } from "@playwright/test";

test("calculadora de CFTV gera o item do HD no projeto", async ({ page }) => {
  // Avulsa (sem projeto): calcula na hora
  await page.goto("/#/calculadoras/cftv");
  await page.getByLabel("Dias de gravação").fill("60");
  await expect(page.getByText("HDs sugeridos")).toBeVisible();

  // Projeto rápido
  await page.goto("/#/projetos/novo");
  await page.getByRole("button", { name: "+ Cadastrar cliente novo" }).click();
  await page.getByLabel("Nome", { exact: true }).fill("Loja Teste");
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await page.getByRole("button", { name: "+ Cadastrar local novo" }).click();
  await page.getByLabel("Nome do local").fill("Loja");
  await page.getByRole("button", { name: "Salvar local" }).click();
  await page.getByLabel("Título do projeto").fill("CFTV da loja");
  await page.getByText("CFTV", { exact: true }).click();
  await page.getByRole("button", { name: "Criar projeto" }).click();
  await expect(page.getByText(/PRJ-\d{4}-0001/)).toBeVisible();

  await page.getByRole("tab", { name: "Itens" }).click();
  await page.getByRole("link", { name: /Calculadoras/ }).click();
  await page.getByLabel("Qtd. 1").fill("8");
  await page.getByLabel("Margem (%)").fill("0");
  await expect(page.locator(".resultado")).toContainText("5.184 GB");
  await page.getByRole("button", { name: "Aplicar ao projeto" }).click();
  await expect(page.getByText("Cálculo aplicado ao projeto.")).toBeVisible();
  await expect(page.getByText("HD para CFTV 6 TB")).toBeVisible();
});
