import { expect, test } from "@playwright/test";

const IPERF = JSON.stringify({ start: { test_start: { protocol: "TCP" } }, end: { sum_received: { bits_per_second: 94.1e6, seconds: 10 } } });

test("chamado: abrir com prioridade, atender, medir, resolver e fechar", async ({ page }) => {
  await page.goto("/#/clientes");
  await page.getByRole("button", { name: "+ Novo" }).click();
  await page.getByLabel("Nome", { exact: true }).fill("Loja Teste");
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await page.getByRole("button", { name: "+ Cadastrar local novo" }).click();
  await page.getByLabel("Nome do local").fill("Loja");
  await page.getByRole("button", { name: "Salvar local" }).click();

  await page.getByRole("link", { name: /Chamados/ }).click();
  await expect(page.getByText("Nenhum chamado aberto.")).toBeVisible();
  await page.getByRole("link", { name: "+ Novo" }).click();
  await page.getByRole("combobox", { name: "Cliente" }).selectOption({ label: "Loja Teste" });
  await page.getByRole("combobox", { name: "Local" }).selectOption({ label: "Loja" });
  await page.getByLabel("O que aconteceu").fill("Sem internet na loja");
  await page.getByRole("radiogroup", { name: "Urgência" }).getByRole("radio", { name: "Alta" }).click();
  await page.getByRole("radiogroup", { name: "Impacto" }).getByRole("radio", { name: "Alta" }).click();
  await expect(page.getByText("Crítica")).toBeVisible();
  await page.getByRole("button", { name: "Abrir chamado" }).click();

  await expect(page.getByRole("heading", { name: /CHM-\d{4}-0001/ })).toBeVisible();
  await expect(page.getByText(/Vence em (3 h|4 h)/)).toBeVisible();
  await page.getByRole("button", { name: "Iniciar atendimento" }).click();
  await expect(page.getByText("Atendimento iniciado.")).toBeVisible();

  await page.getByTestId("entrada-iperf").setInputFiles({ name: "teste.json", mimeType: "application/json", buffer: Buffer.from(IPERF) });
  await expect(page.getByText("Teste de banda: 94,1 Mbps · TCP · 10 s")).toBeVisible();

  await page.getByRole("button", { name: "Resolver" }).click();
  await page.getByRole("textbox", { name: "O que foi feito?" }).fill("Roteador reiniciado e cabo trocado");
  await page.getByRole("button", { name: "Resolver chamado" }).click();
  await expect(page.getByText("Chamado resolvido.")).toBeVisible();
  await page.getByRole("button", { name: "Fechar" }).click();
  await page.getByRole("button", { name: "Fechar chamado (não muda mais)" }).click();
  await expect(page.getByText("Fechado", { exact: true })).toBeVisible();

  const csv = page.waitForEvent("download");
  await page.getByRole("link", { name: "Voltar" }).click();
  await page.getByRole("button", { name: "Exportar chamados (CSV)" }).click();
  expect((await csv).suggestedFilename()).toMatch(/^chamados-.*\.csv$/);
});
