import { expect, test } from "@playwright/test";

test("cofre: criar, código de recuperação, guardar, mostrar, trancar e abrir", async ({ page }) => {
  await page.goto("/#/clientes");
  await page.getByRole("button", { name: "+ Novo" }).click();
  await page.getByLabel("Nome", { exact: true }).fill("Loja Teste");
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await page.getByRole("link", { name: "🔒 Senhas (cofre)" }).click();

  await page.getByLabel(/^Senha mestra/).fill("frase longa da elitech");
  await page.getByLabel("Repita a senha mestra").fill("frase longa da elitech");
  await page.getByRole("button", { name: "Criar cofre" }).click();
  await expect(page.getByTestId("codigo-recuperacao")).toHaveText(/^([A-Z2-9]{4}-){5}[A-Z2-9]{4}$/);
  await page.getByRole("button", { name: "Já anotei" }).click();

  await page.getByLabel("Nome do acesso").fill("Wi-Fi da loja");
  await page.getByLabel(/^Senha$/).fill("wifi-secreto-1");
  await page.getByRole("button", { name: "Guardar no cofre" }).click();
  await expect(page.getByText("Acesso guardado no cofre.")).toBeVisible();
  await expect(page.getByTestId("senha-Wi-Fi da loja")).toHaveText("••••••••");
  await page.getByRole("button", { name: "Mostrar" }).click();
  await expect(page.getByTestId("senha-Wi-Fi da loja")).toHaveText("wifi-secreto-1");

  // Nada em claro no armazenamento do aparelho
  const bruto = await page.evaluate(async () => {
    const dbs = await indexedDB.databases();
    const textos: string[] = [];
    for (const { name } of dbs) {
      const db = await new Promise<IDBDatabase>((ok) => { const r = indexedDB.open(name!); r.onsuccess = () => ok(r.result); });
      for (const loja of Array.from(db.objectStoreNames)) {
        const tudo = await new Promise<unknown[]>((ok) => { const r = db.transaction(loja).objectStore(loja).getAll(); r.onsuccess = () => ok(r.result); });
        textos.push(JSON.stringify(tudo));
      }
    }
    return textos.join("");
  });
  expect(bruto).not.toContain("wifi-secreto-1");
  expect(bruto).not.toContain("Wi-Fi da loja");

  await page.getByRole("button", { name: "🔒 Trancar" }).click();
  await page.getByLabel(/^Senha mestra/).fill("frase errada qualquer");
  await page.getByRole("button", { name: "Abrir cofre" }).click();
  await expect(page.getByText("Senha mestra incorreta.")).toBeVisible();
  await page.getByLabel(/^Senha mestra/).fill("frase longa da elitech");
  await page.getByRole("button", { name: "Abrir cofre" }).click();
  await expect(page.getByText("Wi-Fi da loja")).toBeVisible();
});
