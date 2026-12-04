import { jsPDF } from "jspdf";
import { NOMES_TIPO_ITEM, documentoDaVersao, type Projeto } from "../domain/projeto";
import { NOMES_TIPO_RACK } from "../domain/rack";
import { desenharRack } from "./rackPdf";
import { normasDeReferencia } from "../domain/normas";
import { COR_LIGACAO, TIPOS_LIGACAO, TIPOS_NO, type Diagrama } from "../domain/diagrama";
import { aplicarPapelTimbrado, cor, CORES, LARGURA, LIMITE_CONTEUDO, MARGEM, TOPO_CONTEUDO } from "./papel";

export interface DadosProposta {
  projeto: Projeto;
  versao: number;
  nomeCliente: string;
  nomeLocal: string;
  tipoLocal: string;
  /** Fotos do levantamento já em data URL (JPEG). */
  fotos: { legenda: string; dataUrl: string }[];
  logo?: string;
}

const dataBR = (iso: string) => iso.slice(0, 10).split("-").reverse().join("/");
const UTIL = LARGURA - 2 * MARGEM;

/** Proposta técnica para o cliente aprovar: escopo, itens (sem preço), etapas e fotos. */
export function gerarPropostaPdf(d: DadosProposta): ArrayBuffer {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const documento = documentoDaVersao(d.projeto, d.versao);
  if (!documento) throw new Error(`Versão ${d.versao} não existe.`);
  let y = TOPO_CONTEUDO;

  const garantirEspaco = (altura: number) => {
    if (y + altura <= LIMITE_CONTEUDO) return;
    doc.addPage();
    y = TOPO_CONTEUDO;
  };
  const titulo = (texto: string) => {
    garantirEspaco(12);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    cor(doc, CORES.vinho);
    doc.text(texto.toUpperCase(), MARGEM, y);
    y += 6;
  };
  const paragrafo = (texto: string, tamanho = 10) => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(tamanho);
    cor(doc, CORES.texto);
    for (const linha of doc.splitTextToSize(texto, UTIL) as string[]) {
      garantirEspaco(5);
      doc.text(linha, MARGEM, y);
      y += 4.8;
    }
    y += 2;
  };

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17);
  cor(doc, CORES.marinho);
  doc.text("Proposta técnica", MARGEM, y);
  doc.setFontSize(10);
  doc.text(`${d.projeto.numero} · versão ${documento.versao}`, LARGURA - MARGEM, y, { align: "right" });
  y += 7;
  paragrafo(`${d.projeto.titulo}\nCliente: ${d.nomeCliente} · Local: ${d.nomeLocal} (${d.tipoLocal}) · Emitida em ${dataBR(documento.emitidoEm)}`);

  titulo("Escopo");
  paragrafo(documento.escopo);

  titulo("Equipamentos, materiais e serviços");
  const colunas = [
    { rotulo: "Tipo", x: MARGEM, largura: 24 },
    { rotulo: "Descrição", x: MARGEM + 24, largura: 86 },
    { rotulo: "Fabricante / código", x: MARGEM + 110, largura: 44 },
    { rotulo: "Qtd.", x: LARGURA - MARGEM, largura: 18, direita: true },
  ];
  const cabecalhoTabela = () => {
    doc.setFillColor(...CORES.marinho);
    doc.rect(MARGEM, y - 4, UTIL, 6, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.5);
    doc.setTextColor(255, 255, 255);
    for (const c of colunas) doc.text(c.rotulo, c.direita ? c.x - 1 : c.x + 1, y, { align: c.direita ? "right" : "left" });
    y += 6;
  };
  cabecalhoTabela();
  doc.setFontSize(8.5);
  documento.itens.forEach((item, i) => {
    const descricao = doc.splitTextToSize(item.descricao + (item.observacao ? ` (${item.observacao})` : ""), colunas[1].largura - 2) as string[];
    const fabricante = doc.splitTextToSize([item.fabricante, item.codigo].filter(Boolean).join(" · ") || "-", colunas[2].largura - 2) as string[];
    const altura = Math.max(descricao.length, fabricante.length) * 4 + 2;
    if (y + altura > LIMITE_CONTEUDO) {
      doc.addPage();
      y = TOPO_CONTEUDO;
      cabecalhoTabela();
    }
    if (i % 2 === 1) {
      doc.setFillColor(244, 246, 250);
      doc.rect(MARGEM, y - 4, UTIL, altura, "F");
    }
    doc.setFont("helvetica", "normal");
    cor(doc, CORES.texto);
    doc.text(NOMES_TIPO_ITEM[item.tipo], colunas[0].x + 1, y);
    doc.text(descricao, colunas[1].x + 1, y);
    doc.text(fabricante, colunas[2].x + 1, y);
    doc.text(`${String(item.quantidade).replace(".", ",")} ${item.unidade}`, colunas[3].x - 1, y, { align: "right" });
    y += altura;
  });
  y += 4;

  if (documento.dimensionamento?.length) {
    titulo("Dimensionamento");
    for (const calc of documento.dimensionamento) {
      garantirEspaco(10);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      cor(doc, CORES.marinho);
      doc.text(calc.nome, MARGEM, y);
      y += 5;
      doc.setFontSize(9);
      for (const l of calc.linhas) {
        garantirEspaco(5);
        doc.setFont("helvetica", "normal");
        cor(doc, CORES.secundario);
        doc.text(l.rotulo, MARGEM + 2, y);
        doc.setFont("helvetica", "bold");
        cor(doc, CORES.texto);
        doc.text(l.valor, LARGURA - MARGEM, y, { align: "right" });
        y += 4.6;
      }
      y += 2;
    }
    y += 2;
  }

  if (documento.diagrama?.nos.length) {
    const altura = desenharDiagrama(doc, documento.diagrama, 0, true);
    if (y + altura + 12 > LIMITE_CONTEUDO) { doc.addPage(); y = TOPO_CONTEUDO; }
    titulo("Diagrama da instalação");
    y += desenharDiagrama(doc, documento.diagrama, y) + 4;
  }

  for (const r of documento.racks ?? []) {
    const altura = desenharRack(doc, r, 0, 0, 80, 120, true);
    if (y + altura + 14 > LIMITE_CONTEUDO) { doc.addPage(); y = TOPO_CONTEUDO; }
    titulo(`Montagem do rack: ${r.nome}`);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    cor(doc, CORES.secundario);
    doc.text(`${NOMES_TIPO_RACK[r.tipo]} ${r.alturaU}U, ${r.profundidadeMm} mm de profundidade. Vista de frente.`, MARGEM, y);
    y += 4;
    y += desenharRack(doc, r, MARGEM + (UTIL - 80) / 2, y, 80, 120) + 6;
  }

  titulo("Etapas do projeto");
  for (const frente of [...new Set(d.projeto.etapas.map((e) => e.frente))]) {
    const etapas = d.projeto.etapas.filter((e) => e.frente === frente);
    paragrafo(
      `${frente}: ` +
        etapas.map((e) => e.nome + (e.previstaInicio ? ` (${dataBR(e.previstaInicio)}${e.previstaFim && e.previstaFim !== e.previstaInicio ? ` a ${dataBR(e.previstaFim)}` : ""})` : "")).join(" > "),
      9,
    );
  }

  const normas = normasDeReferencia([...new Set(d.projeto.etapas.map((e) => e.frente))]);
  if (normas.length > 0 || documento.responsavelTecnico) {
    titulo("Normas e responsabilidade técnica");
    if (normas.length > 0) paragrafo(`Normas de referência: ${normas.join("; ")}.`, 9);
    if (documento.responsavelTecnico) paragrafo(`Responsável técnico: ${documento.responsavelTecnico}`, 9);
  }

  if (d.fotos.length > 0) {
    titulo("Fotos do levantamento");
    const largura = (UTIL - 6) / 2;
    const altura = largura * 0.75;
    d.fotos.slice(0, 6).forEach((f, i) => {
      if (i % 2 === 0) garantirEspaco(altura + 8);
      const x = MARGEM + (i % 2) * (largura + 6);
      doc.addImage(f.dataUrl, "JPEG", x, y, largura, altura);
      doc.setFontSize(8);
      cor(doc, CORES.secundario);
      if (f.legenda) doc.text(f.legenda, x, y + altura + 4, { maxWidth: largura });
      if (i % 2 === 1 || i === Math.min(d.fotos.length, 6) - 1) y += altura + 8;
    });
  }

  garantirEspaco(30);
  titulo("Aprovação do cliente");
  paragrafo("Declaro que conferi o escopo e a lista acima. Os valores constam no orçamento que acompanha esta proposta.", 9);
  y += 10;
  doc.setDrawColor(...CORES.secundario);
  doc.line(MARGEM, y, MARGEM + 90, y);
  doc.line(MARGEM + 110, y, LARGURA - MARGEM, y);
  doc.setFontSize(8);
  doc.text("Nome e assinatura", MARGEM, y + 4);
  doc.text("Data", MARGEM + 110, y + 4);

  aplicarPapelTimbrado(doc, {
    logo: d.logo,
    rodape: `Proposta ${d.projeto.numero} v${documento.versao} · Código de integridade (SHA-256): ${documento.hash}`,
  });
  return doc.output("arraybuffer");
}

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
const LARGURA_NO = 140;
const ALTURA_NO = 60;
const ALTURA_MAX_DIAGRAMA = 150; // mm

/**
 * Desenha o diagrama com primitivas do PDF (sem imagem): caixas com o nome do aparelho, linhas com o tipo e a metragem.
 * `soMedir`: devolve só a altura que ocupará (para decidir a quebra de página).
 */
function desenharDiagrama(doc: jsPDF, d: Diagrama, topo: number, soMedir = false): number {
  const minX = Math.min(...d.nos.map((n) => n.x));
  const minY = Math.min(...d.nos.map((n) => n.y));
  const largura = Math.max(...d.nos.map((n) => n.x)) - minX + LARGURA_NO;
  const alturaDesenho = Math.max(...d.nos.map((n) => n.y)) - minY + ALTURA_NO;
  const escala = Math.min(UTIL / largura, ALTURA_MAX_DIAGRAMA / alturaDesenho, 0.5);
  const altura = alturaDesenho * escala;
  if (soMedir) return altura;
  const x0 = MARGEM + (UTIL - largura * escala) / 2;
  const centro = (id: string) => {
    const n = d.nos.find((x) => x.id === id)!;
    return { x: x0 + (n.x - minX + LARGURA_NO / 2) * escala, y: topo + (n.y - minY + ALTURA_NO / 2) * escala };
  };
  doc.setFontSize(Math.max(5.5, Math.min(8, 18 * escala)));
  for (const l of d.ligacoes) {
    const [a, b] = [centro(l.origem), centro(l.destino)];
    doc.setDrawColor(...rgb(COR_LIGACAO[l.tipo]));
    doc.setLineWidth(0.4);
    if (l.tipo === "wifi") doc.setLineDashPattern([1.5, 1.2], 0);
    doc.line(a.x, a.y, b.x, b.y);
    doc.setLineDashPattern([], 0);
    const rotulo = l.tipo === "wifi" ? "Wi-Fi" : `${TIPOS_LIGACAO[l.tipo]} ${String(l.metros).replace(".", ",")} m`;
    const [mx, my] = [(a.x + b.x) / 2, (a.y + b.y) / 2];
    const w = doc.getTextWidth(rotulo) + 2;
    doc.setFillColor(255, 255, 255);
    doc.rect(mx - w / 2, my - 2.4, w, 3.4, "F");
    cor(doc, CORES.secundario);
    doc.text(rotulo, mx, my, { align: "center" });
  }
  for (const n of d.nos) {
    const t = TIPOS_NO[n.tipo];
    const x = x0 + (n.x - minX) * escala;
    const yy = topo + (n.y - minY) * escala;
    doc.setFillColor(255, 255, 255);
    doc.setDrawColor(...rgb(t.cor));
    doc.setLineWidth(0.5);
    doc.roundedRect(x, yy, LARGURA_NO * escala, ALTURA_NO * escala, 1.2, 1.2, "FD");
    doc.setFont("helvetica", "bold");
    cor(doc, CORES.texto);
    const nome = doc.splitTextToSize(n.rotulo || t.nome, LARGURA_NO * escala - 2) as string[];
    doc.text(nome.slice(0, 2), x + (LARGURA_NO * escala) / 2, yy + (ALTURA_NO * escala) / 2 - 0.5, { align: "center" });
    doc.setFont("helvetica", "normal");
    cor(doc, CORES.secundario);
    if (n.rotulo && n.rotulo !== t.nome) doc.text(t.nome, x + (LARGURA_NO * escala) / 2, yy + ALTURA_NO * escala - 1.5, { align: "center" });
  }
  return altura;
}
