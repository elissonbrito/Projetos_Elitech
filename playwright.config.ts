import { defineConfig, devices } from "@playwright/test";

/**
 * "celular": app sem nuvem (dados no aparelho).
 * "nuvem": o mesmo app compilado em modo nuvem, apontando para um Supabase FALSO (respostas simuladas no teste).
 * Nada sai da máquina.
 */
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  use: { locale: "pt-BR", trace: "retain-on-failure" },
  projects: [
    { name: "celular", testIgnore: /\.nuvem\.spec\.ts$/, use: { ...devices["Pixel 7"], baseURL: "http://localhost:4173" } },
    { name: "nuvem", testMatch: /\.nuvem\.spec\.ts$/, use: { ...devices["Pixel 7"], baseURL: "http://127.0.0.1:4174", serviceWorkers: "block" } },
  ],
  webServer: [
    { command: "npx vite preview --port 4173 --strictPort", port: 4173, reuseExistingServer: true },
    {
      command: "npx vite build --outDir dist-nuvem --emptyOutDir && npx tsx scripts/servir-estatico.ts dist-nuvem 4174",
      url: "http://127.0.0.1:4174/index.html",
      reuseExistingServer: true,
      timeout: 180_000,
      env: { VITE_SUPABASE_URL: "https://falso.supabase.co", VITE_SUPABASE_ANON_KEY: "chave-falsa-de-teste" },
    },
  ],
});
