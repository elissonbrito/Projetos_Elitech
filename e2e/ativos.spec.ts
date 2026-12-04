import { expect, test } from "@playwright/test";

const NMAP = `<?xml version="1.0"?><nmaprun scanner="nmap"><host><status state="up"/><address addr="192.168.0.10" addrtype="ipv4"/><address addr="AA:BB:CC:00:00:01" addrtype="mac" vendor="Intelbras"/><hostnames><hostname name="iPhone-da-Maria"/></hostnames></host></nmaprun>`;

test("ativos: cadastrar, QR, abrir pela etiqueta, etiquetas, Nmap e CSV", async ({ page }) => {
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
  await page.getByRole("tab", { name: "Itens" }).click();
  await page.getByRole("link", { name: /Ativos/ }).first().click();

  await page.getByRole("button", { name: "+ Novo" }).click();
  await page.getByRole("combobox", { name: "Tipo", exact: true }).selectOption("nvr");
  await page.getByLabel("Nome", { exact: true }).fill("Gravador do rack");
  await page.getByRole("button", { name: "Salvar ativo" }).click();
  await expect(page.getByRole("heading", { name: "AT-0001" })).toBeVisible();
  await expect(page.getByRole("img", { name: "QR da etiqueta AT-0001" })).toBeVisible();

  const etiquetas = page.waitForEvent("download");
  await page.getByRole("button", { name: "Imprimir etiqueta" }).click();
  expect((await etiquetas).suggestedFilename()).toMatch(/^etiquetas-.*\.pdf$/);

  // O endereço do QR abre a ficha
  await page.goto("/#/a/AT-0001");
  await expect(page.getByRole("heading", { name: "AT-0001" })).toBeVisible();
  await page.getByRole("link", { name: "Voltar" }).click();

  await page.getByTestId("entrada-nmap").setInputFiles({ name: "varredura.xml", mimeType: "text/xml", buffer: Buffer.from(NMAP) });
  await expect(page.getByText("Varredura do Nmap: 1 novo(s), 0 atualizado(s).")).toBeVisible();
  await expect(page.getByText("Intelbras 192.168.0.10")).toBeVisible();
  await expect(page.getByText("iPhone-da-Maria")).toHaveCount(0);

  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: "Inventário CSV (Snipe-IT)" }).click();
  expect((await csv).suggestedFilename()).toMatch(/^inventario-.*\.csv$/);
});
