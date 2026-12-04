import { expect, test, type Page } from "@playwright/test";

async function novoProjeto(page: Page) {
  await page.goto("/#/projetos/novo");
  await page.getByRole("button", { name: "+ Cadastrar cliente novo" }).click();
  await page.getByLabel("Nome", { exact: true }).fill("Loja Teste");
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await page.getByRole("button", { name: "+ Cadastrar local novo" }).click();
  await page.getByLabel("Nome do local").fill("Loja");
  await page.getByRole("button", { name: "Salvar local" }).click();
  await page.getByLabel("Título do projeto").fill("Rede da loja");
  await page.getByText("Rede estruturada", { exact: true }).click();
  await page.getByRole("button", { name: "Criar projeto" }).click();
  await page.getByRole("tab", { name: "Itens" }).click();
}

test("rack: criar, adicionar, montar, mover, apagar com Delete e folha de montagem", async ({ page }) => {
  await novoProjeto(page);
  await page.getByRole("link", { name: /Rack/ }).click();
  await page.getByLabel("Nome do rack").fill("Rack principal");
  await page.getByRole("radio", { name: "Rack de parede" }).click();
  await page.getByLabel("Altura").selectOption("5");
  await page.getByRole("button", { name: "Criar rack" }).click();
  await expect(page.getByText("Rack criado.")).toBeVisible();

  for (const tipo of ["nobreak", "switch_poe", "patch_panel", "nvr"]) {
    await page.getByLabel("Tipo do item").selectOption(tipo);
    await page.getByRole("button", { name: "Adicionar", exact: true }).click();
  }
  await expect(page.getByText(/Não há 2U livres/)).toBeVisible();

  await page.getByRole("button", { name: "Montar automaticamente" }).click();
  await expect(page.getByText(/Montado: nada novo do diagrama; rack trocado de 5U para 8U/)).toBeVisible();
  const rack = page.getByTestId("rack");
  await expect(rack.getByRole("button", { name: /U8\s*Patch panel 24 portas/ })).toBeVisible();
  await expect(rack.getByRole("button", { name: /U1–2\s*Nobreak/ })).toBeVisible();
  await expect(page.getByText("Informe a potência do nobreak em W (não em VA) para conferir o consumo.")).toBeVisible();

  await rack.getByRole("button", { name: /Switch PoE/ }).click();
  await page.getByRole("button", { name: "↓ Descer" }).click();
  await expect(rack.getByRole("button", { name: /U5\s*Switch PoE/ })).toBeVisible();
  await page.keyboard.press("Delete");
  await expect(rack.getByRole("button", { name: /Switch PoE/ })).toHaveCount(0);

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Folha de montagem (PDF)" }).click();
  expect((await download).suggestedFilename()).toMatch(/^montagem-PRJ-.*Rack principal\.pdf$/);

  await page.getByRole("button", { name: "+ Rack" }).click();
  await page.getByLabel("Nome do rack").fill("Rack do CPD");
  await page.getByRole("radio", { name: "Rack de piso (em pé)" }).click();
  await page.getByRole("button", { name: "Criar rack" }).click();
  await expect(page.getByRole("tab", { name: "Rack do CPD" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText(/Rack de piso \(em pé\) · 24U · 600 mm/)).toBeVisible();
});
