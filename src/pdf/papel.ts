import { jsPDF } from "jspdf";

/** Identidade visual (docs/identidade-visual.md). */
export const CORES = {
  marinho: [0, 40, 90] as const,
  azul: [0, 79, 153] as const,
  vinho: [122, 19, 46] as const,
  texto: [30, 36, 48] as const,
  secundario: [90, 98, 110] as const,
  linha: [220, 225, 232] as const,
};

export const MARGEM = 18;
export const LARGURA = 210;
export const ALTURA = 297;

type Cor = readonly [number, number, number];
export const cor = (doc: jsPDF, c: Cor) => doc.setTextColor(c[0], c[1], c[2]);

function filete(doc: jsPDF, y: number) {
  const meio = LARGURA / 2;
  doc.setLineWidth(0.6);
  doc.setDrawColor(...CORES.azul);
  doc.line(MARGEM, y, meio - 3, y);
  doc.setFillColor(...CORES.azul);
  doc.circle(meio, y, 0.9, "F");
  doc.setDrawColor(...CORES.vinho);
  doc.line(meio + 3, y, LARGURA - MARGEM, y);
}

/** Cabeçalho e rodapé do papel timbrado em todas as páginas. Logo sempre sobre fundo claro. */
export function aplicarPapelTimbrado(doc: jsPDF, opcoes: { logo?: string; rodape: string }) {
  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    if (opcoes.logo) doc.addImage(opcoes.logo, "PNG", MARGEM, 9, 12, 14.2);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(15);
    cor(doc, CORES.marinho);
    doc.text("ELI", MARGEM + 15, 16);
    cor(doc, CORES.vinho);
    doc.text("TECH", MARGEM + 15 + doc.getTextWidth("ELI"), 16);
    doc.setFont("helvetica", "italic");
    doc.setFontSize(8.5);
    cor(doc, CORES.secundario);
    doc.text("Você imagina, nós desenvolvemos.", MARGEM + 15, 21);
    filete(doc, 27);

    filete(doc, ALTURA - 16);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    cor(doc, CORES.secundario);
    doc.text(opcoes.rodape, MARGEM, ALTURA - 11, { maxWidth: LARGURA - 2 * MARGEM - 20 });
    doc.text(`${i}/${paginas}`, LARGURA - MARGEM, ALTURA - 11, { align: "right" });
  }
}

export const TOPO_CONTEUDO = 36;
export const LIMITE_CONTEUDO = ALTURA - 24;
