/** Servidor estático mínimo SÓ PARA TESTE (localhost): serve uma pasta de build. Uso: tsx scripts/servir-estatico.ts <pasta> <porta> */
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, join, normalize, resolve } from "node:path";

const [pasta = "dist-nuvem", porta = "4174"] = process.argv.slice(2);
const raiz = resolve(pasta);
const TIPOS: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
  ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".json": "application/json", ".ico": "image/x-icon", ".woff2": "font/woff2",
};
createServer(async (req, res) => {
  const caminho = normalize(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname));
  const arquivo = join(raiz, caminho === "/" ? "index.html" : caminho);
  if (!arquivo.startsWith(raiz)) { res.writeHead(403).end(); return; }
  try {
    const corpo = await readFile(arquivo);
    res.writeHead(200, { "content-type": TIPOS[extname(arquivo)] ?? "application/octet-stream" }).end(corpo);
  } catch {
    res.writeHead(404).end();
  }
}).listen(Number(porta), "127.0.0.1");
