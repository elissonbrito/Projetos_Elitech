/**
 * Prepara a foto tirada no celular: reduz para no máx. 1600 px e regrava em JPEG.
 * Regravar pelo canvas descarta os metadados EXIF, inclusive a localização GPS (minimização, LGPD).
 */
export async function prepararFoto(arquivo: File, ladoMaximo = 1600): Promise<{ conteudo: Uint8Array; tipoMime: string }> {
  const imagem = await createImageBitmap(arquivo);
  const escala = Math.min(1, ladoMaximo / Math.max(imagem.width, imagem.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(imagem.width * escala);
  canvas.height = Math.round(imagem.height * escala);
  canvas.getContext("2d")!.drawImage(imagem, 0, 0, canvas.width, canvas.height);
  imagem.close();
  const blob = await new Promise<Blob>((ok, falha) => canvas.toBlob((b) => (b ? ok(b) : falha(new Error("Não foi possível ler a foto."))), "image/jpeg", 0.82));
  return { conteudo: new Uint8Array(await blob.arrayBuffer()), tipoMime: "image/jpeg" };
}

export const bytesParaDataUrl = (bytes: Uint8Array, tipoMime: string) =>
  new Promise<string>((ok) => {
    const leitor = new FileReader();
    leitor.onload = () => ok(leitor.result as string);
    leitor.readAsDataURL(new Blob([bytes as BlobPart], { type: tipoMime }));
  });

export function baixarArquivo(nome: string, conteudo: string | ArrayBuffer | Uint8Array, tipoMime: string): void {
  const url = URL.createObjectURL(new Blob([conteudo as BlobPart], { type: tipoMime }));
  const a = Object.assign(document.createElement("a"), { href: url, download: nome });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
