/**
 * Testa o agente de verdade (o .mjs gerado e o módulo) contra um Kuma e um Supabase falsos, em 127.0.0.1.
 */
import { execFile } from "node:child_process";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { promisify } from "node:util";
import { criarAgente, lerConfig } from "../src/agente/agente-kuma";

let estado = 1;
const recebidos: { token: string; leituras: { chave: string; estado: string }[] }[] = [];
let authKuma = "";
const servidor = createServer((req, res) => {
  if (req.url === "/metrics") {
    authKuma = req.headers.authorization ?? "";
    res.end(`monitor_status{monitor_name="NVR",monitor_type="ping",monitor_hostname="10.0.0.2"} ${estado}\nmonitor_response_time{monitor_name="NVR"} 9\n`);
    return;
  }
  let corpo = "";
  req.on("data", (c) => (corpo += c));
  req.on("end", () => {
    const b = JSON.parse(corpo);
    recebidos.push({ token: b.p_token, leituras: b.p_leituras });
    res.setHeader("content-type", "application/json");
    res.end(String(b.p_leituras.length));
  });
});
await new Promise<void>((ok) => servidor.listen(0, "127.0.0.1", ok));
const url = `http://127.0.0.1:${(servidor.address() as AddressInfo).port}`;
const env = { KUMA_URL: url, KUMA_API_KEY: "chave-kuma", SUPABASE_URL: url, SUPABASE_ANON_KEY: "anon", AGENTE_TOKEN: "tok123" };
let falhas = 0;
const caso = async (nome: string, fn: () => Promise<void> | void) => {
  try { await fn(); console.log(`  ✔ ${nome}`); } catch (e) { falhas++; console.log(`  ✘ ${nome}: ${(e as Error).message}`); }
};
const igual = (a: unknown, b: unknown) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`); };

console.log("Agente de monitoramento:");
await caso("recusa Supabase sem https (fora do localhost)", () => {
  try { lerConfig({ ...env, SUPABASE_URL: "http://exemplo.com" }); } catch { return; }
  throw new Error("aceitou http");
});
let t = Date.parse("2026-12-03T12:00:00Z");
const agente = criarAgente(lerConfig(env), fetch, () => new Date(t));
await caso("1º ciclo envia o estado com token e chave do Kuma", async () => {
  igual(await agente.ciclo(), 1);
  igual(recebidos[0].token, "tok123");
  igual(recebidos[0].leituras.map((l) => l.estado), ["up"]);
  igual(authKuma, `Basic ${Buffer.from(":chave-kuma").toString("base64")}`);
});
await caso("sem mudança, não envia; caiu, envia", async () => {
  t += 60_000;
  igual(await agente.ciclo(), 0);
  estado = 0;
  t += 60_000;
  igual(await agente.ciclo(), 1);
  igual(recebidos.at(-1)!.leituras.map((l) => l.estado), ["down"]);
});
await caso("o arquivo gerado (.mjs) roda sozinho com --uma-vez", async () => {
  const { stdout } = await promisify(execFile)("node", ["dist-agente/agente-kuma.mjs", "--uma-vez"], { env: { ...process.env, ...env } });
  if (!/enviadas 1 leitura/.test(stdout)) throw new Error(stdout);
  if (stdout.includes("tok123")) throw new Error("token apareceu no log");
});
servidor.close();
console.log(falhas ? `${falhas} falha(s) no agente.` : "Agente: tudo certo.");
process.exit(falhas ? 1 : 0);
