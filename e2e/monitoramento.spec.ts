import { expect, test } from "@playwright/test";

const metricas = (v: number) =>
  `# HELP monitor_status Monitor Status\nmonitor_status{monitor_name="NVR Loja",monitor_type="ping",monitor_url="https://",monitor_hostname="192.168.0.10",monitor_port="null"} ${v}\nmonitor_response_time{monitor_name="NVR Loja",monitor_type="ping",monitor_url="https://",monitor_hostname="192.168.0.10",monitor_port="null"} 8\n`;

test("monitoramento sem nuvem: cadastrar pelo /metrics, cair abre chamado, voltar registra", async ({ page }) => {
  await page.goto("/#/clientes");
  await page.getByRole("button", { name: "+ Novo" }).click();
  await page.getByLabel("Nome", { exact: true }).fill("Loja Teste");
  await page.getByRole("button", { name: "Salvar cliente" }).click();
  await page.getByRole("button", { name: "+ Cadastrar local novo" }).click();
  await page.getByLabel("Nome do local").fill("Loja");
  await page.getByRole("button", { name: "Salvar local" }).click();

  await page.getByRole("link", { name: /Chamados/ }).click();
  await page.getByRole("link", { name: /Monitoramento · tudo no ar/ }).click();
  await page.getByLabel("Métricas do Kuma").fill(metricas(1));
  await page.getByRole("button", { name: "Achar monitores novos" }).click();
  await page.getByRole("combobox", { name: "Cliente" }).selectOption({ label: "Loja Teste" });
  await page.getByRole("combobox", { name: "Local" }).selectOption({ label: "Loja" });
  await page.getByRole("button", { name: "Cadastrar selecionados" }).click();
  await expect(page.getByText("1 monitor(es) cadastrado(s).")).toBeVisible();

  await page.getByRole("button", { name: "Aplicar leitura de agora" }).click();
  await expect(page.getByText("Tudo no ar.")).toBeVisible();
  await expect(page.getByText(/8 ms/)).toBeVisible();

  await page.getByLabel("Métricas do Kuma").fill(metricas(0));
  await page.getByRole("button", { name: "Aplicar leitura de agora" }).click();
  await expect(page.getByText("Leitura aplicada: 1 queda(s), 1 chamado(s) aberto(s).")).toBeVisible();
  await expect(page.getByText("1 fora do ar.")).toBeVisible();
  await page.getByRole("link", { name: "Ver chamado" }).click();
  await expect(page.getByText("Fora do ar: NVR Loja")).toBeVisible();
  await expect(page.getByText("prioridade Alta", { exact: false })).toBeVisible();

  await page.goto("/#/monitoramento");
  await page.getByLabel("Métricas do Kuma").fill(metricas(1));
  await page.getByRole("button", { name: "Aplicar leitura de agora" }).click();
  await expect(page.getByText("Tudo no ar.")).toBeVisible();
  await page.goto("/#/chamados");
  await page.getByText("Fora do ar: NVR Loja").click();
  await expect(page.getByText(/Monitoramento: voltou a responder às \d\d:\d\d, após 0 min fora\./)).toBeVisible();
});

test("ajustes sem nuvem explica onde ficam os agentes", async ({ page }) => {
  await page.goto("/#/ajustes");
  await expect(page.getByText("Disponível quando a nuvem estiver ligada.", { exact: false })).toBeVisible();
});
