import { exigir, textoPreenchido } from "./erros";

export type TipoLocal = "residencia" | "restaurante" | "comercio" | "escritorio" | "condominio" | "industria" | "outro";
export const TIPOS_LOCAL: Record<TipoLocal, string> = {
  residencia: "Residência",
  restaurante: "Restaurante",
  comercio: "Comércio",
  escritorio: "Escritório",
  condominio: "Condomínio",
  industria: "Indústria/galpão",
  outro: "Outro",
};

/** Onde o serviço acontece. Um cliente pode ter vários locais (casa, loja, filial). */
export interface Local {
  id: string;
  organizacaoId: string;
  clienteId: string;
  nome: string;
  tipo: TipoLocal;
  endereco: string;
  observacoes: string;
  criadoEm: string;
  atualizadoEm: string;
  anonimizadoEm?: string;
}

export interface DadosLocal {
  nome: string;
  tipo: TipoLocal;
  endereco?: string;
  observacoes?: string;
}

export function criarLocal(
  dados: DadosLocal,
  ids: { id: string; organizacaoId: string; clienteId: string },
  agora: Date,
): Local {
  exigir(textoPreenchido(dados.nome), "LOCAL_NOME", "Dê um nome ao local (ex.: Loja, Casa, Filial Centro).");
  exigir(dados.tipo in TIPOS_LOCAL, "LOCAL_TIPO", "Tipo de local inválido.");
  const quando = agora.toISOString();
  return {
    ...ids,
    nome: dados.nome.trim(),
    tipo: dados.tipo,
    endereco: dados.endereco?.trim() ?? "",
    observacoes: dados.observacoes?.trim() ?? "",
    criadoEm: quando,
    atualizadoEm: quando,
  };
}

export function editarLocal(l: Local, dados: DadosLocal, agora: Date): Local {
  return { ...criarLocal(dados, l, agora), criadoEm: l.criadoEm };
}

export function anonimizarLocal(l: Local, agora: Date): Local {
  const quando = agora.toISOString();
  return { ...l, endereco: "", observacoes: "", anonimizadoEm: quando, atualizadoEm: quando };
}
