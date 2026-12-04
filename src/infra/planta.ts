/**
 * Prepara a planta no aparelho: imagem ou 1ª página de PDF → JPEG de até 2400 px, sem metadados.
 * PDF usa pdf.js (Apache-2.0), carregado só quando necessário.
 */
const MAX = 2400;

export interface PlantaPreparada { conteudo: Uint8Array; tipoMime: "image/jpeg"; largura: number; altura: number }

async function canvasParaJpeg(canvas: HTMLCanvasElement): Promise<PlantaPreparada> {
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
  if (!blob) throw new Error("falha ao gerar a imagem");
  return { conteudo: new Uint8Array(await blob.arrayBuffer()), tipoMime: "image/jpeg", largura: canvas.width, altura: canvas.height };
}

function canvasBranco(l: number, a: number) {
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(l), height: Math.round(a) });
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

async function dePdf(arquivo: File): Promise<PlantaPreparada> {
  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  const tarefa = pdfjs.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()) });
  const doc = await tarefa.promise;
  const pagina = await doc.getPage(1);
  const base = pagina.getViewport({ scale: 1 });
  const viewport = pagina.getViewport({ scale: MAX / Math.max(base.width, base.height) });
  const { canvas } = canvasBranco(viewport.width, viewport.height);
  await pagina.render({ canvas, viewport }).promise;
  await tarefa.destroy();
  return canvasParaJpeg(canvas);
}

async function deImagem(arquivo: File): Promise<PlantaPreparada> {
  const bitmap = await createImageBitmap(arquivo);
  const escala = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height));
  const { canvas, ctx } = canvasBranco(bitmap.width * escala, bitmap.height * escala);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvasParaJpeg(canvas);
}

export const prepararPlanta = (arquivo: File) => (arquivo.type === "application/pdf" || /\.pdf$/i.test(arquivo.name) ? dePdf(arquivo) : deImagem(arquivo));

/** Imagem da planta com os pontos desenhados (para mandar ao cliente ou anexar). */
export async function plantaComPontos(
  bytes: Uint8Array,
  tipoMime: string,
  pontos: { x: number; y: number; rotulo: string; cor: string; icone: string }[],
): Promise<Blob> {
  const bitmap = await createImageBitmap(new Blob([bytes as BlobPart], { type: tipoMime }));
  const { canvas, ctx } = canvasBranco(bitmap.width, bitmap.height);
  ctx.drawImage(bitmap, 0, 0);
  const r = Math.max(14, canvas.width / 90);
  ctx.font = `bold ${Math.round(r * 1.1)}px system-ui, sans-serif`;
  ctx.textBaseline = "middle";
  for (const p of pontos) {
    const x = p.x * canvas.width;
    const y = p.y * canvas.height;
    ctx.fillStyle = p.cor;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.fillText(p.icone, x, y);
    if (p.rotulo) {
      ctx.textAlign = "left";
      ctx.lineWidth = r / 3;
      ctx.strokeStyle = "#fff";
      ctx.strokeText(p.rotulo, x + r * 1.3, y);
      ctx.fillStyle = "#1e2430";
      ctx.fillText(p.rotulo, x + r * 1.3, y);
    }
  }
  bitmap.close();
  return new Promise((ok, erro) => canvas.toBlob((b) => (b ? ok(b) : erro(new Error("falha"))), "image/png"));
}

/** Imagem (Blob) → JPEG em data URL, com largura máxima (para caber leve no PDF). */
export async function jpegDataUrl(imagem: Blob, larguraMax = 2000): Promise<{ dataUrl: string; proporcao: number }> {
  const bitmap = await createImageBitmap(imagem);
  const escala = Math.min(1, larguraMax / bitmap.width);
  const { canvas, ctx } = canvasBranco(bitmap.width * escala, bitmap.height * escala);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return { dataUrl: canvas.toDataURL("image/jpeg", 0.85), proporcao: bitmap.width / bitmap.height };
}
