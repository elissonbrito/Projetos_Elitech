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

const DXF = [
  0, "SECTION", 2, "HEADER", 9, "$INSUNITS", 70, 4, 0, "ENDSEC",
  0, "SECTION", 2, "ENTITIES",
  0, "LWPOLYLINE", 8, "PAREDES", 90, 4, 70, 1, 10, 0, 20, 0, 10, 10000, 20, 0, 10, 10000, 20, 5000, 10, 0, 20, 5000,
  0, "TEXT", 10, 500, 20, 4000, 40, 300, 1, "Sala",
  0, "ENDSEC", 0, "EOF",
].join("\n");

test("planta em DXF entra com a escala do desenho", async ({ page }) => {
  await novoProjeto(page);
  await page.getByRole("link", { name: /Planta/ }).click();
  await page.getByLabel("Nome (andar, setor…)").fill("Térreo");
  await page.getByTestId("entrada-planta").setInputFiles({ name: "terreo.dxf", mimeType: "application/dxf", buffer: Buffer.from(DXF) });
  await expect(page.getByText("Planta adicionada com a escala do desenho.")).toBeVisible();
  await page.getByRole("link", { name: "Voltar" }).click();
  await expect(page.getByText(/com escala/)).toBeVisible();
});

const DRAWIO = `<mxfile><diagram name="p"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>
<mxCell id="a" value="Switch PoE do rack" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="40" y="40" width="120" height="60" as="geometry"/></mxCell>
<mxCell id="b" value="Câmera portão" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="300" y="40" width="120" height="60" as="geometry"/></mxCell>
<mxCell id="e" value="Cat6 45 m" style="endArrow=none;" edge="1" parent="1" source="a" target="b"><mxGeometry relative="1" as="geometry"/></mxCell>
</root></mxGraphModel></diagram></mxfile>`;

test("diagrama: abrir .drawio e plano de IP com conferência", async ({ page }) => {
  await novoProjeto(page);
  await page.getByRole("link", { name: /Diagrama/ }).click();
  await page.getByTestId("entrada-drawio").setInputFiles({ name: "rede.drawio", mimeType: "application/xml", buffer: Buffer.from(DRAWIO) });
  await expect(page.getByText(/Do draw.io: 2 aparelho\(s\) e 1 ligação/)).toBeVisible();
  const metros = page.getByLabel("Metros Switch PoE do rack ↔ Câmera portão");
  await expect(metros).toHaveValue("45");
  await metros.fill("52");
  await metros.blur();
  await page.getByRole("button", { name: "Salvar diagrama" }).click();
  await expect(page.getByText("Diagrama salvo.")).toBeVisible();
  await expect(page.getByLabel("Metros Switch PoE do rack ↔ Câmera portão")).toHaveValue("52");

  await page.getByRole("button", { name: "+ Rede" }).click();
  await page.getByLabel("Nome", { exact: true }).fill("Câmeras");
  await page.getByLabel("VLAN").fill("20");
  await page.getByLabel("Faixa (CIDR)").fill("192.168.20.5/24");
  await page.getByLabel("Gateway").fill("192.168.20.1");
  await page.getByRole("button", { name: "Salvar redes" }).click();
  await expect(page.getByText(/não é o início da faixa/)).toBeVisible();
  await page.getByLabel("Faixa (CIDR)").fill("192.168.20.0/24");
  await page.getByRole("button", { name: "Salvar redes" }).click();
  await expect(page.getByText("Plano de endereçamento salvo.")).toBeVisible();
  await expect(page.getByText("IPs e VLANs dos ativos do projeto conferem com o plano.")).toBeVisible();
});
