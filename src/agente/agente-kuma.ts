/**
 * Agente de monitoramento Elitech: lê o /metrics do Uptime Kuma e envia ao Supabase só o ESTADO de cada monitor
 * (mudanças + pulso a cada 15 min). Não lê nada da nuvem; o token só permite gravar leituras.
 *
 * Variáveis: KUMA_URL, KUMA_API_KEY (opcional), SUPABASE_URL, SUPABASE_ANON_KEY, AGENTE_TOKEN, INTERVALO_S (padrão 60).
 * Uso: node agente-kuma.mjs            (fica rodando)
 *      node agente-kuma.mjs --uma-vez  (um ciclo; bom para cron/teste)
 */
import { pathToFileURL } from "node:url";
import { lerMetricasKuma, leiturasDe, selecionarParaEnvio, type Leitura } from "../domain/monitoramento";

export interface ConfigAgente {
  kumaUrl: string;
  kumaChave?: string;
  supabaseUrl: string;
  supabaseChave: string;
  token: string;
  intervaloS: number;
}

export function lerConfig(env: Record<string, string | undefined>): ConfigAgente {
  const faltando = ["KUMA_URL", "SUPABASE_URL", "SUPABASE_ANON_KEY", "AGENTE_TOKEN"].filter((k) => !env[k]);
  if (faltando.length) throw new Error(`Faltam variáveis: ${faltando.join(", ")}`);
  const supabaseUrl = env.SUPABASE_URL!.replace(/\/$/, "");
  if (!/^https:\/\//.test(supabaseUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(supabaseUrl))
    throw new Error("SUPABASE_URL precisa ser https (o token não pode trafegar aberto).");
  return {
    kumaUrl: env.KUMA_URL!.replace(/\/$/, ""),
    kumaChave: env.KUMA_API_KEY || undefined,
    supabaseUrl,
    supabaseChave: env.SUPABASE_ANON_KEY!,
    token: env.AGENTE_TOKEN!,
    intervaloS: Math.max(30, Number(env.INTERVALO_S ?? 60) || 60),
  };
}

export function criarAgente(cfg: ConfigAgente, buscar: typeof fetch = fetch, agora = () => new Date()) {
  const enviados = new Map<string, { estado: string; quando: string }>();

  async function enviar(lote: Leitura[]): Promise<void> {
    const r = await buscar(`${cfg.supabaseUrl}/rest/v1/rpc/registrar_leituras`, {
      method: "POST",
      headers: { apikey: cfg.supabaseChave, Authorization: `Bearer ${cfg.supabaseChave}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_token: cfg.token, p_leituras: lote }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!r.ok) throw new Error(r.status === 400 || r.status === 401 ? "nuvem recusou (token revogado ou inválido?)" : `nuvem respondeu ${r.status}`);
  }

  /** Um ciclo: lê o Kuma, escolhe o que mudou, envia. Só marca como enviado o que a nuvem aceitou. */
  async function ciclo(): Promise<number> {
    const r = await buscar(`${cfg.kumaUrl}/metrics`, {
      headers: cfg.kumaChave ? { Authorization: `Basic ${Buffer.from(`:${cfg.kumaChave}`).toString("base64")}` } : {},
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) throw new Error(`Kuma respondeu ${r.status}${r.status === 401 ? " (confira KUMA_API_KEY)" : ""}`);
    const envio = selecionarParaEnvio(enviados, leiturasDe(lerMetricasKuma(await r.text()), agora().toISOString()));
    for (let i = 0; i < envio.length; i += 500) {
      const lote = envio.slice(i, i + 500);
      await enviar(lote);
      for (const l of lote) enviados.set(l.chave, { estado: l.estado, quando: l.quando });
    }
    return envio.length;
  }
  return { ciclo };
}

async function principal() {
  const cfg = lerConfig(process.env);
  const agente = criarAgente(cfg);
  const log = (m: string) => console.log(`${new Date().toISOString()} ${m}`);
  if (process.argv.includes("--uma-vez")) {
    log(`enviadas ${await agente.ciclo()} leitura(s)`);
    return;
  }
  log(`agente iniciado: Kuma ${cfg.kumaUrl}, a cada ${cfg.intervaloS} s`);
  let falhas = 0;
  for (;;) {
    try {
      const n = await agente.ciclo();
      if (n) log(`enviadas ${n} leitura(s)`);
      falhas = 0;
    } catch (e) {
      falhas++;
      log(`falha: ${(e as Error).message}`); // nunca imprime o token
    }
    const espera = Math.min(cfg.intervaloS * 2 ** Math.min(falhas, 4), 600);
    await new Promise((ok) => setTimeout(ok, espera * 1000));
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  principal().catch((e: Error) => { console.error(e.message); process.exit(1); });
}
