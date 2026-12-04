import { jsPDF } from "jspdf";
import { consumoTotal, elevacao, NOMES_TIPO_RACK, TIPOS_ITEM_RACK, usados, type Rack } from "../domain/rack";
import { aplicarPapelTimbrado, cor, CORES, LARGURA, LIMITE_CONTEUDO, MARGEM, TOPO_CONTEUDO } from "./papel";

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const faixa = (de: number, ate: number) => (de === ate ? `U${de}` : `U${ate}-${de}`);

/**
 * Desenha o rack visto de frente (com a numeração de U) a partir de (x, y), com a largura dada.
 * `soMedir` devolve só a altura, para decidir a quebra de página.
 */
export function desenharRack(doc: jsPDF, r: Rack, x: number, y: number, largura: number, alturaMax: number, soMedir = false): number {
  const passo = Math.min(6, alturaMax / r.alturaU);
  const altura = passo * r.alturaU + 2;
  if (soMedir) return altura;
  doc.setDrawColor(...CORES.marinho);
  doc.setLineWidth(0.8);
  doc.rect(x, y, largura, altura);
  const interior = { x: x + 9, w: largura - 11 };
  doc.setFontSize(Math.min(7.5, passo * 1.4));
  for (const l of elevacao(r)) {
    const topo = y + 1 + (r.alturaU - l.de) * passo;
    const h = (l.de - l.ate + 1) * passo;
    doc.setFont("helvetica", "normal");
    cor(doc, CORES.secundario);
    doc.text(faixa(l.de, l.ate), x + 1.2, topo + Math.min(h, passo) / 2 + 1);
    if (!l.item) {
      doc.setDrawColor(...CORES.linha);
      doc.setLineWidth(0.2);
      doc.setLineDashPattern([0.8, 0.8], 0);
      doc.rect(interior.x, topo + 0.3, interior.w, h - 0.6);
      doc.setLineDashPattern([], 0);
      continue;
    }
    const c = rgb(TIPOS_ITEM_RACK[l.item.tipo].cor);
    doc.setFillColor(245, 247, 250);
    doc.setDrawColor(...c);
    doc.setLineWidth(0.4);
    doc.rect(interior.x, topo + 0.3, interior.w, h - 0.6, "FD");
    doc.setFillColor(...c);
    doc.rect(interior.x, topo + 0.3, 1.5, h - 0.6, "F");
    doc.setFont("helvetica", "bold");
    cor(doc, CORES.texto);
    const nome = `${l.item.nome}${l.item.bandeja ? " (sobre bandeja)" : ""}`;
    doc.text(doc.splitTextToSize(nome, interior.w - 5)[0] as string, interior.x + 3, topo + h / 2 + 1);
  }
  return altura;
}

const CHECKLIST = [
  "Fixar o rack em parede ou piso firme, com bucha e parafuso adequados ao peso.",
  "Aterrar o rack na barra de terra do quadro (ABNT NBR 5410 / TIA-607).",
  "Colocar as porcas gaiola só nas U marcadas acima (4 por U).",
  "Montar de baixo para cima: nobreak e régua primeiro, depois o resto.",
  "Passar os cabos pelo organizador; patch cords curtos entre patch panel e switch.",
  "Identificar patch panel, portas e cabos nas duas pontas (TIA-606).",
  "Deixar livres as U de ventilação acima de gravador e servidor.",
  "Ligar os equipamentos no nobreak e conferir o consumo com tudo ligado.",
];

/** Folha para levar ao serviço: desenho, lista de cima para baixo e checklist. Uso interno. */
export function folhaDeMontagemPdf(d: { rack: Rack; numero: string; titulo: string; logo?: string }): ArrayBuffer {
  const { rack: r } = d;
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = TOPO_CONTEUDO;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  cor(doc, CORES.marinho);
  doc.text("Folha de montagem do rack", MARGEM, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  cor(doc, CORES.secundario);
  doc.text(`${d.numero} · ${d.titulo} · ${r.nome}`, MARGEM, y);
  y += 5;
  doc.text(`${NOMES_TIPO_RACK[r.tipo]} ${r.alturaU}U, ${r.profundidadeMm} mm · ${usados(r)}U ocupados · consumo estimado ${consumoTotal(r)} W${r.cabos ? ` · ${r.cabos} cabos no patch panel` : ""}`, MARGEM, y);
  y += 6;

  const larguraDesenho = 70;
  const alturaDesenho = desenharRack(doc, r, MARGEM, y, larguraDesenho, 150);
  // Lista ao lado do desenho.
  let yl = y + 3;
  const xl = MARGEM + larguraDesenho + 6;
  const wl = LARGURA - MARGEM - xl;
  doc.setFontSize(9);
  for (const l of elevacao(r)) {
    if (yl > LIMITE_CONTEUDO - 10) { doc.addPage(); yl = TOPO_CONTEUDO; }
    doc.setFont("helvetica", "bold");
    cor(doc, CORES.texto);
    doc.text(faixa(l.de, l.ate), xl, yl);
    doc.setFont("helvetica", l.item ? "bold" : "normal");
    if (!l.item) cor(doc, CORES.secundario);
    doc.text(l.item ? `${l.item.nome}${l.item.bandeja ? " (sobre bandeja 1U)" : ""}` : "livre", xl + 16, yl);
    yl += 4.4;
    if (l.item?.nota) {
      doc.setFont("helvetica", "normal");
      cor(doc, CORES.secundario);
      for (const linha of doc.splitTextToSize(l.item.nota, wl - 16) as string[]) { doc.text(linha, xl + 16, yl); yl += 4; }
    }
  }
  y = Math.max(y + alturaDesenho, yl) + 8;
  if (y > LIMITE_CONTEUDO - 50) { doc.addPage(); y = TOPO_CONTEUDO; }
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  cor(doc, CORES.marinho);
  doc.text("CHECKLIST DA MONTAGEM", MARGEM, y);
  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  cor(doc, CORES.texto);
  for (const t of CHECKLIST) {
    if (y > LIMITE_CONTEUDO - 6) { doc.addPage(); y = TOPO_CONTEUDO; }
    doc.setDrawColor(...CORES.secundario);
    doc.setLineWidth(0.3);
    doc.rect(MARGEM, y - 3, 3.2, 3.2);
    for (const linha of doc.splitTextToSize(t, LARGURA - 2 * MARGEM - 6) as string[]) { doc.text(linha, MARGEM + 5.5, y); y += 4.6; }
    y += 0.8;
  }
  aplicarPapelTimbrado(doc, { logo: d.logo, rodape: `Folha de montagem ${d.numero} · ${r.nome} · uso interno` });
  return doc.output("arraybuffer");
}
