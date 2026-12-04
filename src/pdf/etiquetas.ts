import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import { CORES } from "./papel";

/**
 * Folha A4 de etiquetas 70 × 37 mm (3 colunas × 8 linhas = 24 por folha, padrão das folhas adesivas A4).
 * O QR abre a ficha do ativo direto pela câmera do celular.
 */
export async function gerarEtiquetas(ativos: { codigo: string; nome: string }[], enderecoDe: (codigo: string) => string): Promise<ArrayBuffer> {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const [L, A, COLS, LINHAS, MX, MY] = [70, 37, 3, 8, 0, 0.5];
  for (let i = 0; i < ativos.length; i++) {
    if (i > 0 && i % (COLS * LINHAS) === 0) doc.addPage();
    const n = i % (COLS * LINHAS);
    const x = MX + (n % COLS) * L;
    const y = MY + Math.floor(n / COLS) * A;
    const a = ativos[i];
    const qr = await QRCode.toDataURL(enderecoDe(a.codigo), { margin: 0, errorCorrectionLevel: "M", width: 240 });
    doc.addImage(qr, "PNG", x + 3, y + 3.5, 30, 30);
    doc.setFont("helvetica", "bold").setFontSize(9).setTextColor(...CORES.marinho).text("ELI", x + 36, y + 8);
    doc.setTextColor(...CORES.vinho).text("TECH", x + 36 + doc.getTextWidth("ELI"), y + 8);
    doc.setFontSize(15).setTextColor(...CORES.marinho).text(a.codigo, x + 36, y + 17);
    doc.setFont("helvetica", "normal").setFontSize(8).setTextColor(60, 60, 60);
    doc.text(doc.splitTextToSize(a.nome, 31).slice(0, 3), x + 36, y + 23);
  }
  return doc.output("arraybuffer");
}
