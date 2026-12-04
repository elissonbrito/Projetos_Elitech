import { expect, test, type Page, type Route } from "@playwright/test";

/** Supabase FALSO: simula o que o banco devolveria ao cliente "Restaurante Sabor" (já filtrado). */
const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
const agora = Math.floor(Date.now() / 1000);
const usuario = { id: "11111111-1111-1111-1111-111111111111", email: "dona@restaurante.com", aud: "authenticated", role: "authenticated" };
const jwt = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: usuario.id, email: usuario.email, role: "authenticated", aud: "authenticated", exp: agora + 3600, iat: agora })}.assinatura`;

function supabaseFalso(page: Page) {
  const chamadas: { rota: string; corpo: Record<string, unknown> }[] = [];
  const dados = {
    cliente: { nome: "Restaurante Sabor" },
    locais: [{ id: "l1", nome: "Salão" }],
    projetos: [{
      id: "p1", numero: "PRJ-2026-0007", titulo: "CFTV do salão", status: "aguardando_aprovacao", aceites: [] as { versao: number; quando: string }[],
      etapas: [{ frente: "CFTV", nome: "Visita técnica", fase: "levantamento", status: "concluida" }, { frente: "CFTV", nome: "Instalação", fase: "execucao", status: "pendente" }],
      documentos: [{ versao: 1, emitidoEm: "2026-12-03T10:00:00Z", hash: "a".repeat(64), escopo: "8 câmeras", itens: [{ tipo: "equipamento", descricao: "Câmera IP", fabricante: "Intelbras", codigo: "", unidade: "un", quantidade: 8 }] }],
    }],
    ativos: [{ id: "a1", codigo: "AT-0001", nome: "Gravador", tipo: "nvr", fabricante: "Intelbras", modelo: "NVD 1408", numeroSerie: "S123", localId: "l1", garantiaAte: "2027-12-01", status: "ativo" }],
    chamados: [{ id: "c1", numero: "CHM-2026-0003", titulo: "Câmera desfocada", tipo: "incidente", status: "resolvido", prioridade: "media", abertoEm: "2026-12-01T10:00:00Z", solucao: "Lente ajustada", acompanhamentos: [{ quando: "2026-12-01T11:00:00Z", texto: "Atendimento iniciado", tipo: "status" }] }],
    monitores: [{ nome: "NVR", ativoId: "a1", estado: "up", desde: "2026-12-01T10:00:00Z" }],
    solicitacoes: [] as { id: string; titulo: string; criadaEm: string }[],
  };
  const json = (r: Route, corpo: unknown, status = 200) => r.fulfill({ status, contentType: "application/json", body: JSON.stringify(corpo) });
  return {
    chamadas,
    async ligar() {
      await page.route("https://falso.supabase.co/**", async (r) => {
        const url = new URL(r.request().url());
        const rota = url.pathname;
        const corpo = r.request().postDataJSON?.() ?? {};
        chamadas.push({ rota, corpo });
        if (rota === "/auth/v1/token") return json(r, { access_token: jwt, token_type: "bearer", expires_in: 3600, expires_at: agora + 3600, refresh_token: "r", user: usuario });
        if (rota === "/auth/v1/user") return json(r, usuario);
        if (rota === "/auth/v1/logout") return r.fulfill({ status: 204 });
        if (rota === "/rest/v1/membros") return json(r, [{ organizacao_id: "org-1", papel: "cliente", organizacoes: { nome: "Elitech" } }]);
        if (rota === "/rest/v1/rpc/aceitar_convites") return json(r, 0);
        if (rota === "/rest/v1/rpc/portal_meu") return json(r, dados);
        if (rota === "/rest/v1/rpc/portal_solicitar") {
          dados.solicitacoes.push({ id: "s1", titulo: String(corpo.p_titulo), criadaEm: new Date().toISOString() });
          return json(r, "s1");
        }
        if (rota === "/rest/v1/rpc/portal_aceitar") {
          if (corpo.p_hash !== "a".repeat(64)) return json(r, { code: "P0001", message: "Versão ou código de integridade não confere." }, 400);
          dados.projetos[0].aceites.push({ versao: 1, quando: new Date().toISOString() });
          return json(r, new Date().toISOString());
        }
        return json(r, { message: `rota não simulada: ${rota}` }, 404);
      });
    },
  };
}

test("portal: cliente entra, vê só o dele, pede atendimento e aceita a proposta", async ({ page }) => {
  const nuvem = supabaseFalso(page);
  await nuvem.ligar();
  const erros: string[] = [];
  page.on("console", (m) => { if (m.type() === "error" && /Content Security Policy/.test(m.text())) erros.push(m.text()); });

  await page.goto("/");
  await page.getByLabel("E-mail").fill("dona@restaurante.com");
  await page.getByLabel("Senha").fill("senha-do-teste");
  await page.getByRole("button", { name: "Entrar" }).click();

  await expect(page.getByRole("heading", { name: "Olá, Restaurante Sabor" })).toBeVisible();
  await expect(page.getByText("Portal do cliente")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Menu principal" })).toHaveCount(0); // nada do app da equipe
  await expect(page.getByText("PRJ-2026-0007")).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");

  const pdf = page.waitForEvent("download");
  await page.getByRole("button", { name: /Proposta v1 \(PDF\)/ }).click();
  expect((await pdf).suggestedFilename()).toBe("proposta-PRJ-2026-0007-v1.pdf");

  await page.getByRole("button", { name: "Aceitar a proposta v1" }).click();
  await expect(page.getByText(/Declaro que li a proposta PRJ-2026-0007 versão 1/)).toBeVisible();
  await page.getByRole("button", { name: "Confirmo o aceite" }).click();
  await expect(page.getByText("Aceite registrado. Obrigado!")).toBeVisible();
  await expect(page.getByRole("button", { name: /Proposta v1 \(PDF\) · aceita/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Aceitar a proposta v1" })).toHaveCount(0);

  await page.getByRole("button", { name: "Pedir atendimento" }).click();
  await page.getByRole("combobox", { name: "Equipamento (se souber)" }).selectOption({ label: "AT-0001 · Gravador" });
  await page.getByLabel("O que está acontecendo").fill("Gravador apitando");
  await page.getByRole("radiogroup", { name: "Urgência" }).getByRole("radio", { name: "Alta" }).click();
  await page.getByRole("button", { name: "Enviar pedido" }).click();
  await expect(page.getByText("Pedido enviado. A Elitech vai responder por aqui.")).toBeVisible();
  await expect(page.getByText("Gravador apitando")).toBeVisible();

  await page.getByRole("tab", { name: "Equipamentos" }).click();
  await expect(page.getByText("NVD 1408", { exact: false })).toBeVisible();
  await expect(page.getByText("No ar")).toBeVisible();
  await page.getByRole("tab", { name: "Chamados" }).click();
  await expect(page.getByText("Lente ajustada")).toBeVisible();

  const pedido = nuvem.chamadas.find((c) => c.rota === "/rest/v1/rpc/portal_solicitar")!.corpo;
  expect(pedido).toMatchObject({ p_org: "org-1", p_local: "l1", p_ativo: "a1", p_titulo: "Gravador apitando", p_urgencia: 3 });
  expect(nuvem.chamadas.find((c) => c.rota === "/rest/v1/rpc/portal_aceitar")!.corpo).toMatchObject({ p_projeto: "p1", p_versao: 1, p_hash: "a".repeat(64) });
  // O portal nunca consulta as tabelas da equipe nem o cofre
  expect(nuvem.chamadas.filter((c) => /^\/rest\/v1\/(projetos|clientes|ativos|chamados|cofre)/.test(c.rota))).toEqual([]);
  expect(erros).toEqual([]);
});
