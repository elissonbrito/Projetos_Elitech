import { jsPDF } from "jspdf";
import { NOMES_STATUS_ATIVO, type Ativo } from "../domain/ativo";
import { TIPOS_NO } from "../domain/diagrama";
import { NOMES_STATUS_ETAPA, type Projeto } from "../domain/projeto";
import { aplicarPapelTimbrado, cor, CORES, LARGURA, LIMITE_CONTEUDO, MARGEM, TOPO_CONTEUDO } from "./papel";

export interface DadosAsBuiltPdf {
  projeto: Projeto;
  nomeCliente: string;
  nomeLocal: string;
  tipoLocal: string;
  geradoEm: string;
  ativos: Ativo[];
  ligacoes: { de: string; para: string; tipo: string; metros: number }[];
  acessos?: { rotulo: string; usuario: string; senha: string; endereco: string; onde: string }[];
  /** Imagens já prontas (JPEG/PNG em data URL) com a proporção largura/altura. */
  plantas: { nome: string; dataUrl: string; proporcao: number }[];
  fotos: { legenda: string; dataUrl: string }[];
  logo?: string;
}

const dataBR = (iso?: string) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "-");
const UTIL = LARGURA - 2 * MARGEM;

/** As-built: o que foi instalado, onde, como está ligado e (opcionalmente) os acessos. Termo de entrega ao final. */
export function gerarAsBuiltPdf(d: DadosAsBuiltPdf): ArrayBuffer {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  let y = TOPO_CONTEUDO;
  const novaPagina = () => { doc.addPage(); y = TOPO_CONTEUDO; };
  const garantir = (h: number) => { if (y + h > LIMITE_CONTEUDO) novaPagina(); };
  const titulo = (t: string) => {
    garantir(14);
    doc.setFont("helvetica", "bold").setFontSize(11);
    cor(doc, CORES.vinho);
    doc.text(t.toUpperCase(), MARGEM, y);
    y += 6;
  };
  const paragrafo = (t: string, tam = 9.5) => {
    doc.setFont("helvetica", "normal").setFontSize(tam);
    cor(doc, CORES.texto);
    for (const l of doc.splitTextToSize(t, UTIL) as string[]) { garantir(5); doc.text(l, MARGEM, y); y += 4.6; }
    y += 2;
  };
  /** Tabela simples: larguras em mm (somam UTIL), quebra de página repetindo o cabeçalho. */
  const tabela = (cab: string[], larguras: number[], linhas: string[][]) => {
    const xs = larguras.reduce<number[]>((a, _, i) => [...a, i ? a[i - 1] + larguras[i - 1] : MARGEM], []);
    const cabecalho = () => {
      doc.setFillColor(...CORES.marinho);
      doc.rect(MARGEM, y - 4, UTIL, 6, "F");
      doc.setFont("helvetica", "bold").setFontSize(8).setTextColor(255, 255, 255);
      cab.forEach((c, i) => doc.text(c, xs[i] + 1, y));
      y += 6;
    };
    garantir(14);
    cabecalho();
    doc.setFontSize(8);
    linhas.forEach((linha, n) => {
      const quebradas = linha.map((v, i) => doc.splitTextToSize(v || "-", larguras[i] - 2) as string[]);
      const h = Math.max(...quebradas.map((q) => q.length)) * 3.7 + 2;
      if (y + h > LIMITE_CONTEUDO) { novaPagina(); cabecalho(); doc.setFontSize(8); }
      if (n % 2) { doc.setFillColor(244, 246, 250); doc.rect(MARGEM, y - 4, UTIL, h, "F"); }
      doc.setFont("helvetica", "normal");
      cor(doc, CORES.texto);
      quebradas.forEach((q, i) => doc.text(q, xs[i] + 1, y));
      y += h;
    });
    y += 4;
  };

  const p = d.projeto;
  doc.setFont("helvetica", "bold").setFontSize(17);
  cor(doc, CORES.marinho);
  doc.text("As-built · documentação da instalação", MARGEM, y);
  y += 7;
  paragrafo(`${p.numero} · ${p.titulo}\nCliente: ${d.nomeCliente} · Local: ${d.nomeLocal} (${d.tipoLocal})\nGerado em ${dataBR(d.geradoEm)}${p.aprovacao ? ` · Orçamento aprovado: ${p.aprovacao.referenciaOrcamento} (${dataBR(p.aprovacao.registradaEm)})` : ""}`);

  titulo("Etapas");
  tabela(["Frente", "Etapa", "Situação", "Concluída em"], [36, 74, 34, UTIL - 144],
    p.etapas.map((e) => [e.frente, e.nome, NOMES_STATUS_ETAPA[e.status], dataBR(e.concluidaEm)]));

  if (d.ativos.length) {
    titulo(`Equipamentos instalados (${d.ativos.length})`);
    tabela(["Etiqueta", "Equipamento", "Fabricante / modelo", "Nº de série", "IP / MAC", "Garantia"], [18, 42, 34, 28, 34, UTIL - 156],
      d.ativos.map((a) => [a.codigo, `${a.nome} (${TIPOS_NO[a.tipo].nome})${a.status !== "ativo" ? ` · ${NOMES_STATUS_ATIVO[a.status]}` : ""}`, [a.fabricante, a.modelo].filter(Boolean).join(" "), a.numeroSerie, [a.ip, a.mac].filter(Boolean).join("\n"), dataBR(a.garantiaAte)]));
  }

  if (d.ligacoes.length) {
    titulo("Ligações (diagrama)");
    tabela(["De", "Para", "Meio", "Metros"], [60, 60, 34, UTIL - 154],
      d.ligacoes.map((l) => [l.de, l.para, l.tipo, l.metros ? String(l.metros).replace(".", ",") : "-"]));
  }

  for (const pl of d.plantas) {
    novaPagina();
    titulo(`Planta · ${pl.nome}`);
    const maxH = LIMITE_CONTEUDO - y - 4;
    let [w, h] = [UTIL, UTIL / pl.proporcao];
    if (h > maxH) [w, h] = [maxH * pl.proporcao, maxH];
    doc.addImage(pl.dataUrl, "JPEG", MARGEM + (UTIL - w) / 2, y, w, h);
    y += h + 6;
  }

  if (d.fotos.length) {
    titulo("Fotos da execução");
    const larg = (UTIL - 6) / 2;
    const alt = larg * 0.75;
    d.fotos.forEach((f, i) => {
      if (i % 2 === 0) garantir(alt + 8);
      const x = MARGEM + (i % 2) * (larg + 6);
      doc.addImage(f.dataUrl, "JPEG", x, y, larg, alt);
      doc.setFontSize(8);
      cor(doc, CORES.secundario);
      if (f.legenda) doc.text(f.legenda, x, y + alt + 4, { maxWidth: larg });
      if (i % 2 === 1 || i === d.fotos.length - 1) y += alt + 8;
    });
  }

  if (d.acessos) {
    novaPagina();
    titulo("Acessos e senhas · confidencial");
    paragrafo("Entregue somente ao responsável pelo local. Troque as senhas padrão e guarde este documento em lugar seguro; não envie por e-mail ou mensagem sem proteção.", 8.5);
    tabela(["Acesso", "Equipamento", "Usuário", "Senha", "Endereço"], [44, 18, 32, 40, UTIL - 134],
      d.acessos.map((a) => [a.rotulo, a.onde, a.usuario, a.senha, a.endereco]));
  }

  garantir(40);
  titulo("Termo de entrega");
  paragrafo("Recebi a instalação descrita acima funcionando, com as orientações de uso e esta documentação.", 9);
  y += 12;
  doc.setDrawColor(...CORES.secundario);
  doc.line(MARGEM, y, MARGEM + 90, y);
  doc.line(MARGEM + 110, y, LARGURA - MARGEM, y);
  doc.setFontSize(8);
  doc.text("Nome e assinatura do responsável", MARGEM, y + 4);
  doc.text("Data", MARGEM + 110, y + 4);

  aplicarPapelTimbrado(doc, { logo: d.logo, rodape: `As-built ${p.numero}${d.acessos ? " · CONFIDENCIAL: contém senhas" : ""}` });
  return doc.output("arraybuffer");
}
