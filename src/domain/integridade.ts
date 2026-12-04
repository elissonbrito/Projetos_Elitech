/** SHA-256 em hexadecimal (Web Crypto: navegador e Node). */
export async function sha256Hex(dados: string | Uint8Array): Promise<string> {
  const bytes = typeof dados === "string" ? new TextEncoder().encode(dados) : dados;
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const ehSha256 = (texto: string) => /^[0-9a-f]{64}$/.test(texto);
