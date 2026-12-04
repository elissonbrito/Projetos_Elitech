import { ErroDeDominio } from "./erros";
import { NOMES_STATUS_ETAPA, documentoDaVersao, type Etapa, type Projeto } from "./projeto";

// ---------- lista para orçamento (única ponte com qualquer sistema de orçamento) ----------

export const FORMATO_LISTA = "elitech.lista-orcamento";
export const VERSAO_FORMATO_LISTA = 1;

export interface ListaParaOrcamento {
  formato: typeof FORMATO_LISTA;
  versaoFormato: number;
  projeto: { numero: string; titulo: string };
  /**
   * Só o que identifica o cliente no orçamento: nome e, se empresa, CNPJ e razão social
   * (dados públicos); `idNoOrcamento` quando já vinculado. Contato e endereço não saem por aqui.
   */
  cliente: { nome: string; cnpj?: string; razaoSocial?: string; idNoOrcamento?: string };
  local: { nome: string; tipo: string };
  documento: { versao: number; emitidoEm: string; hash: string; escopo: string };
  itens: {
    tipo: string;
    fabricante: string;
    codigo: string;
    descricao: string;
    unidade: string;
    quantidade: number;
    origem: string;
    observacao: string;
  }[];
}

export function listaParaOrcamento(
  p: Projeto,
  versao: number,
  contexto: { nomeCliente: string; nomeLocal: string; tipoLocal: string; cnpj?: string; razaoSocial?: string; idNoOrcamento?: string },
): ListaParaOrcamento {
  const doc = documentoDaVersao(p, versao);
  if (!doc) throw new ErroDeDominio("VERSAO_INEXISTENTE", `Não existe documento na versão ${versao}.`);
  return {
    formato: FORMATO_LISTA,
    versaoFormato: VERSAO_FORMATO_LISTA,
    projeto: { numero: p.numero, titulo: p.titulo },
    cliente: {
      nome: contexto.nomeCliente,
      ...(contexto.cnpj ? { cnpj: contexto.cnpj, razaoSocial: contexto.razaoSocial ?? contexto.nomeCliente } : {}),
      ...(contexto.idNoOrcamento ? { idNoOrcamento: contexto.idNoOrcamento } : {}),
    },
    local: { nome: contexto.nomeLocal, tipo: contexto.tipoLocal },
    documento: { versao: doc.versao, emitidoEm: doc.emitidoEm, hash: doc.hash, escopo: doc.escopo },
    itens: doc.itens.map(({ tipo, fabricante, codigo, descricao, unidade, quantidade, origem, observacao }) => ({
      tipo, fabricante, codigo, descricao, unidade, quantidade, origem, observacao,
    })),
  };
}

const BOM = "﻿";

/** Texto que começa como fórmula (= + - @) ganha um apóstrofo: a planilha mostra o texto em vez de executar. */
const neutralizarFormula = (valor: string) => (/^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor);

/** Campo CSV: entre aspas quando tem separador, aspas ou quebra de linha. */
function campoCsv(valor: string, separador: string): string {
  const seguro = neutralizarFormula(valor);
  const precisa = seguro.includes(separador) || seguro.includes('"') || /[\r\n]/.test(seguro);
  return precisa ? `"${seguro.replace(/"/g, '""')}"` : seguro;
}

const linhaCsv = (campos: string[], separador: string) => campos.map((c) => campoCsv(c, separador)).join(separador);

const numeroBR = (n: number) => String(n).replace(".", ",");

/** CSV com ";" e vírgula decimal: abre direto no Excel/LibreOffice em português. */
export function listaParaOrcamentoCsv(lista: ListaParaOrcamento): string {
  const cabecalho = ["tipo", "fabricante", "codigo", "descricao", "unidade", "quantidade", "origem", "observacao"];
  const linhas = lista.itens.map((i) =>
    linhaCsv([i.tipo, i.fabricante, i.codigo, i.descricao, i.unidade, numeroBR(i.quantidade), i.origem, i.observacao], ";"),
  );
  return BOM + [cabecalho.join(";"), ...linhas].join("\r\n") + "\r\n";
}

// ---------- cronograma ----------

const diasEntre = (inicio: string, fim: string) => Math.round((Date.parse(fim) - Date.parse(inicio)) / 86_400_000) + 1;

const porcentagemEtapa = (e: Etapa) => (e.status === "concluida" || e.status === "nao_se_aplica" ? 100 : e.status === "em_andamento" ? 50 : 0);

const comDatas = (p: Projeto) => p.etapas.filter((e) => e.previstaInicio && e.previstaFim);

/** CSV no padrão de colunas do GanttProject (Projeto → Importar → CSV). Datas em AAAA-MM-DD. */
export function cronogramaCsv(p: Projeto): string {
  const cabecalho = "ID,Name,Begin date,End date,Duration,Completion,Notes";
  const linhas = comDatas(p).map((e, i) =>
    linhaCsv(
      [
        String(i + 1),
        `${e.frente} · ${e.nome}`,
        e.previstaInicio!,
        e.previstaFim!,
        String(diasEntre(e.previstaInicio!, e.previstaFim!)),
        String(porcentagemEtapa(e)),
        `${p.numero} · ${NOMES_STATUS_ETAPA[e.status]}`,
      ],
      ",",
    ),
  );
  return [cabecalho, ...linhas].join("\r\n") + "\r\n";
}

const dataIcs = (iso: string) => iso.replace(/-/g, "");
const diaSeguinte = (iso: string) => new Date(Date.parse(iso) + 86_400_000).toISOString().slice(0, 10);
const textoIcs = (t: string) => t.replace(/\\/g, "\\\\").replace(/[,;]/g, (c) => `\\${c}`).replace(/\r?\n/g, "\\n");

/** Agenda (.ics) com um evento de dia inteiro por etapa prevista. Sem endereço nem contato do cliente. */
export function agendaIcs(p: Projeto, agora: Date): string {
  const carimbo = agora.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const eventos = comDatas(p).flatMap((e) => [
    "BEGIN:VEVENT",
    `UID:${e.id}@elitech-projetos`,
    `DTSTAMP:${carimbo}`,
    `DTSTART;VALUE=DATE:${dataIcs(e.previstaInicio!)}`,
    `DTEND;VALUE=DATE:${dataIcs(diaSeguinte(e.previstaFim!))}`,
    `SUMMARY:${textoIcs(`${p.numero} · ${e.frente} · ${e.nome}`)}`,
    "END:VEVENT",
  ]);
  return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Elitech//Projetos//PT-BR", ...eventos, "END:VCALENDAR"].join("\r\n") + "\r\n";
}

/** Checklist do projeto em Markdown (para imprimir ou mandar por mensagem). */
export function checklistMarkdown(p: Projeto): string {
  const linhas = [`# ${p.numero} · ${p.titulo}`, ""];
  for (const e of p.etapas) {
    linhas.push(`## ${e.frente} · ${e.nome} (${NOMES_STATUS_ETAPA[e.status]})`);
    for (const c of e.checklist) linhas.push(`- [${c.feito ? "x" : " "}] ${c.texto}${c.obrigatorio ? "" : " _(opcional)_"}`);
    linhas.push("");
  }
  return linhas.join("\n");
}
