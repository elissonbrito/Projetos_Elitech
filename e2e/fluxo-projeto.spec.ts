import { expect, test } from "@playwright/test";

/** PNG 64x48 válido, para simular a foto tirada no celular. */
const FOTO = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAIAAAAuKetIAAAAUUlEQVR4nO3PMQ0AIADAMMAg+nCLCI6GZFWwzbHP+NnSAa8a0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQLriQAUgYls/tAAAAAElFTkSuQmCC",
  "base64",
);

test("do levantamento à execução, no celular e sem nuvem", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Projetos" })).toBeVisible();

  // Novo projeto com cliente e local criados na própria tela
  await page.getByRole("link", { name: "+ Novo" }).click();
  await page.getByRole("button", { name: "+ Cadastrar cliente novo" }).click();
  await page.getByLabel("Nome", { exact: true }).fill("Restaurante Sabor da Praia");
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await expect(page.getByText("Cliente cadastrado.")).toBeVisible();

  await page.getByRole("button", { name: "+ Cadastrar local novo" }).click();
  await page.getByLabel("Nome do local").fill("Salão principal");
  await page.getByRole("combobox", { name: "Tipo", exact: true }).selectOption("restaurante");
  await page.getByRole("button", { name: "Salvar local" }).click();

  await page.getByLabel("Título do projeto").fill("CFTV do salão");
  await page.getByText("CFTV", { exact: true }).click();
  await page.getByLabel("Escopo (o que o cliente pediu)").fill("8 câmeras no salão, cozinha e caixa, 30 dias de gravação");
  await page.getByRole("button", { name: "Criar projeto" }).click();

  await expect(page.getByText(/PRJ-\d{4}-0001/)).toBeVisible();
  await expect(page.getByText("Levantamento", { exact: true })).toBeVisible();

  // Visita técnica: checklist + foto (a etapa exige foto)
  await page.getByRole("link", { name: /Visita técnica/ }).click();
  for (const item of [
    "Entender com o responsável o que precisa ser monitorado",
    "Medir distâncias e caminhos do cabo",
    "Verificar pontos de energia e local do gravador",
    "Conferir tomada com terra, circuito do gravador e DPS (NBR 5410)",
    "Fotografar os locais das câmeras e do gravador",
  ]) {
    await page.getByRole("checkbox", { name: item }).check();
    await expect(page.getByRole("checkbox", { name: item })).toBeChecked();
  }
  await page.getByRole("button", { name: "Concluir etapa" }).click();
  await expect(page.getByText(/precisa de ao menos uma foto/)).toBeVisible();

  await page.getByLabel("Legenda da próxima foto (opcional)").fill("Fachada");
  await page.getByTestId("entrada-foto").setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: FOTO });
  await expect(page.getByText("Foto anexada.")).toBeVisible();
  await expect(page.getByRole("img", { name: "Fachada" })).toBeVisible();
  await page.getByRole("button", { name: "Concluir etapa" }).click();
  await expect(page.getByText("Etapa concluída.")).toBeVisible();

  // Itens (sem preço)
  await page.getByRole("link", { name: "Voltar" }).click();
  await page.getByRole("tab", { name: "Itens" }).click();
  await page.getByLabel("Descrição").fill("Câmera IP bullet 2MP");
  await page.getByLabel("Fabricante").fill("Intelbras");
  await page.getByLabel("Quantidade", { exact: true }).fill("8");
  await page.getByRole("button", { name: "Incluir", exact: true }).click();
  await expect(page.getByText("Item incluído.")).toBeVisible();

  // Documento para orçamento + PDF
  await page.getByRole("tab", { name: "Documentos" }).click();
  await page.getByRole("button", { name: /Gerar documento para orçamento/ }).click();
  await expect(page.locator("strong", { hasText: "Versão 1" })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Proposta (PDF)" }).click();
  expect((await download).suggestedFilename()).toMatch(/^proposta-PRJ-\d{4}-0001-v1\.pdf$/);

  // Aprovação e execução
  await page.getByLabel("Número do orçamento aprovado").fill("ORC-2026-0042");
  await page.getByRole("button", { name: "Registrar aprovação" }).click();
  await expect(page.getByText("Aprovação registrada.")).toBeVisible();
  await page.getByRole("button", { name: "Iniciar execução" }).click();
  await expect(page.getByText("Em execução", { exact: true })).toBeVisible();

  // As-built (entrega)
  await page.getByRole("tab", { name: "Documentos" }).click();
  const asBuilt = page.waitForEvent("download");
  await page.getByRole("button", { name: "Gerar as-built (PDF)" }).click();
  const arquivoAsBuilt = await asBuilt;
  expect(arquivoAsBuilt.suggestedFilename()).toMatch(/^as-built-PRJ-\d{4}-0001\.pdf$/);
  await arquivoAsBuilt.saveAs(test.info().outputPath("as-built.pdf"));

  // Continua lá depois de fechar e abrir (dados no aparelho)
  await page.reload();
  await expect(page.getByText("Em execução", { exact: true })).toBeVisible();
  await expect(page.getByText(/1\d?% concluído/)).toBeVisible();
});

test("é instalável (PWA) e registra o service worker", async ({ page }) => {
  await page.goto("/");
  const manifesto = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(manifesto).toBeTruthy();
  const resposta = await page.request.get(new URL(manifesto!, page.url()).toString());
  const json = await resposta.json();
  expect(json.name).toBe("Elitech Projetos");
  expect(json.display).toBe("standalone");
  const registrado = await page.evaluate(async () => !!(await navigator.serviceWorker.ready));
  expect(registrado).toBe(true);
});
