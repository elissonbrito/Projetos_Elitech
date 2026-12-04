import type { ArmazenamentoArquivos, Pendencia, Repositorio, Repositorios } from "../application/portas";

/** Banco em memória compartilhável entre "organizações" (cada uma enxerga só a sua parte). */
export class BancoEmMemoria {
  readonly tabelas = new Map<string, Map<string, unknown>>();
  tabela(nome: string) {
    let t = this.tabelas.get(nome);
    if (!t) this.tabelas.set(nome, (t = new Map()));
    return t;
  }
}

const copia = <T>(x: T): T => structuredClone(x);

export class RepositorioEmMemoria<T extends { id: string }> implements Repositorio<T> {
  constructor(
    private readonly banco: BancoEmMemoria,
    private readonly nome: string,
    private readonly organizacaoId: string,
  ) {}
  private get dados() {
    return this.banco.tabela(`${this.organizacaoId}:${this.nome}`) as Map<string, T>;
  }
  async obter(id: string) {
    const v = this.dados.get(id);
    return v === undefined ? undefined : copia(v);
  }
  async listar() {
    return [...this.dados.values()].map(copia);
  }
  async salvar(e: T) {
    this.dados.set(e.id, copia(e));
  }
  async remover(id: string) {
    this.dados.delete(id);
  }
}

export function criarRepositoriosEmMemoria(banco: BancoEmMemoria, organizacaoId: string): Repositorios {
  const r = <T extends { id: string }>(nome: string) => new RepositorioEmMemoria<T>(banco, nome, organizacaoId);
  return { clientes: r("clientes"), locais: r("locais"), projetos: r("projetos"), auditoria: r("auditoria"), ativos: r("ativos"), cofre: r("cofre"), chamados: r("chamados"), planos: r("planos"), monitores: r("monitores"), catalogo: r("catalogo") };
}

export const pendenciasEmMemoria = (banco: BancoEmMemoria, organizacaoId: string) =>
  new RepositorioEmMemoria<Pendencia>(banco, "pendencias", organizacaoId);

export class ArquivosEmMemoria implements ArmazenamentoArquivos {
  readonly arquivos = new Map<string, { bytes: Uint8Array; tipoMime: string }>();
  async gravar(caminho: string, bytes: Uint8Array, tipoMime: string) {
    this.arquivos.set(caminho, { bytes: bytes.slice(), tipoMime });
  }
  async ler(caminho: string) {
    return this.arquivos.get(caminho)?.bytes.slice();
  }
  async remover(caminho: string) {
    this.arquivos.delete(caminho);
  }
}
