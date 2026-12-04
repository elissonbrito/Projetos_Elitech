import { expect, test, type Page } from "@playwright/test";
import { jsPDF } from "jspdf";

const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAEAAAAAwCAIAAAAuKetIAAAAUUlEQVR4nO3PMQ0AIADAMMAg+nCLCI6GZFWwzbHP+NnSAa8a0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQGtAa0BrQLriQAUgYls/tAAAAAElFTkSuQmCC", "base64");

async function novoProjeto(page: Page) {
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
  await page.getByRole("link", { name: /Planta/ }).click();
}

const tocar = async (page: Page, fx: number, fy: number) => {
  const caixa = (await page.getByTestId("planta").boundingBox())!;
  await page.mouse.click(caixa.x + caixa.width * fx, caixa.y + caixa.height * fy);
};

test("planta: escala, pontos, distância e levar ao diagrama", async ({ page }) => {
  await novoProjeto(page);
  await page.getByLabel("Nome (andar, setor…)").fill("Térreo");
  await page.getByTestId("entrada-planta").setInputFiles({ name: "planta.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByText("Planta adicionada.")).toBeVisible();
  await expect(page.getByRole("img", { name: "Planta Térreo" })).toBeVisible();

  await page.getByRole("radio", { name: "Escala" }).click();
  await tocar(page, 0.1, 0.5);
  await tocar(page, 0.6, 0.5);
  await page.getByLabel("Metros reais").fill("10");
  await page.getByRole("button", { name: "Salvar escala" }).click();
  await expect(page.getByText("Escala definida.")).toBeVisible();

  await page.getByRole("radio", { name: "Marcar ponto" }).click();
  await tocar(page, 0.1, 0.5);
  await tocar(page, 0.6, 0.5);
  await expect(page.locator(".ponto")).toHaveCount(2);

  await page.getByRole("button", { name: "Câmera IP 1" }).click();
  await page.getByLabel("Distância até").selectOption({ label: "Câmera IP 2" });
  await page.getByRole("button", { name: "Medir" }).click();
  await expect(page.getByText(/^10 m$/)).toBeVisible();

  await page.getByRole("button", { name: "Levar pontos para o diagrama" }).click();
  await expect(page.getByText("Pontos levados para o diagrama.")).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Baixar imagem com os pontos" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.png$/);
});

test("planta em PDF vira imagem no aparelho", async ({ page }) => {
  const erros: string[] = [];
  page.on("console", (m) => m.type() === "error" && erros.push(m.text()));
  await novoProjeto(page);
  const pdf = new jsPDF({ orientation: "landscape" });
  pdf.rect(20, 20, 250, 160).text("Planta baixa", 30, 30);
  await page.getByTestId("entrada-planta").setInputFiles({ name: "planta.pdf", mimeType: "application/pdf", buffer: Buffer.from(pdf.output("arraybuffer")) });
  await expect(page.getByText("Planta adicionada.")).toBeVisible({ timeout: 20000 });
  await expect(page.getByRole("img", { name: "Planta planta" })).toBeVisible();
  expect(erros.filter((e) => /Content Security Policy|worker/i.test(e))).toEqual([]);
});

test("planta: desfazer o último ponto e apagar pela lista", async ({ page }) => {
  await novoProjeto(page);
  await page.getByLabel("Nome (andar, setor…)").fill("Térreo");
  await page.getByTestId("entrada-planta").setInputFiles({ name: "planta.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByRole("img", { name: "Planta Térreo" })).toBeVisible();
  await page.getByRole("radio", { name: "Marcar ponto" }).click();
  await page.getByLabel("Tipo do ponto").selectOption("servidor");
  await tocar(page, 0.3, 0.3);
  await tocar(page, 0.45, 0.3);
  await tocar(page, 0.6, 0.6);
  await expect(page.locator(".ponto")).toHaveCount(3);
  await page.getByRole("button", { name: /Desfazer último ponto \(Servidor 3\)/ }).click();
  await expect(page.locator(".ponto")).toHaveCount(2);
  await page.getByText(/Ver e apagar pontos \(2\)/).click();
  await page.getByRole("button", { name: "Apagar Servidor 2" }).click();
  await expect(page.locator(".ponto")).toHaveCount(1);
  await expect(page.getByText("Servidor: 1")).toBeVisible();
  await page.getByRole("button", { name: "Servidor 1" }).first().click();
  await page.keyboard.press("Delete");
  await expect(page.getByText("Nenhum ponto marcado.")).toBeVisible();
});
