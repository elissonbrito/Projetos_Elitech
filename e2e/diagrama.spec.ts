import { expect, test } from "@playwright/test";

test("diagrama: desenhar, ligar, conferir, gerar itens e baixar .drawio", async ({ page }) => {
  await page.goto("/#/projetos/novo");
  await page.getByRole("button", { name: "+ Cadastrar cliente novo" }).click();
  await page.getByLabel("Nome", { exact: true }).fill("Loja Teste");
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await page.getByRole("button", { name: "+ Cadastrar local novo" }).click();
  await page.getByLabel("Nome do local").fill("Loja");
  await page.getByRole("button", { name: "Salvar local" }).click();
  await page.getByLabel("Título do projeto").fill("Rede da loja");
  await page.getByText("CFTV", { exact: true }).click();
  await page.getByRole("button", { name: "Criar projeto" }).click();
  await page.getByRole("tab", { name: "Itens" }).click();
  await page.getByRole("link", { name: /Diagrama/ }).click();

  await page.getByLabel("Tipo de aparelho").selectOption("switch_poe");
  await page.getByRole("button", { name: "+ Aparelho" }).click();
  await page.getByLabel("Nome no desenho").fill("Switch do rack");
  await page.getByLabel("Tipo de aparelho").selectOption("camera");
  await page.getByRole("button", { name: "+ Aparelho" }).click();
  await page.getByLabel("Nome no desenho").fill("Câmera entrada");
  await expect(page.getByText("Câmera entrada está sem ligação.")).toBeVisible();

  const nos = page.locator(".react-flow__node");
  await nos.nth(0).locator(".react-flow__handle.source").dragTo(nos.nth(1).locator(".react-flow__handle.target"));
  await expect(page.locator(".react-flow__edge")).toHaveCount(1);
  await expect(page.getByText("Nada a apontar.")).toBeVisible();

  await page.getByRole("button", { name: "Salvar diagrama" }).click();
  await expect(page.getByText("Diagrama salvo.")).toBeVisible();
  await page.getByRole("button", { name: "Gerar itens para o orçamento" }).click();
  await expect(page.getByText("Itens gerados a partir do diagrama.")).toBeVisible();

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar para o draw.io" }).click();
  expect((await download).suggestedFilename()).toMatch(/^diagrama-PRJ-\d{4}-0001\.drawio$/);

  await page.goto(page.url().replace(/#\/diagrama\/([^/]+).*/, "#/projetos/$1/itens"));
  await expect(page.getByText("Switch PoE", { exact: true })).toBeVisible();
  await expect(page.getByText("Câmera IP", { exact: true })).toBeVisible();
});
