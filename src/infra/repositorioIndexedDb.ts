import { openDB, type IDBPDatabase } from "idb";
import type { ArmazenamentoArquivos, Pendencia, Repositorio, Repositorios } from "../application/portas";

/**
 * Dados no aparelho (IndexedDB): funciona offline e aguenta fotos.
 * Cada registro é guardado com a chave [coleção, organização, id].
 */
const NOME_BANCO = "elitech-projetos";

export type BancoLocal = IDBPDatabase;

export const abrirBancoLocal = () =>
  openDB(NOME_BANCO, 1, {
    upgrade(db) {
      const docs = db.createObjectStore("documentos", { keyPath: ["colecao", "organizacaoId", "id"] });
      docs.createIndex("porColecao", ["colecao", "organizacaoId"]);
      db.createObjectStore("arquivos");
    },
  });

class RepositorioIndexedDb<T extends { id: string }> implements Repositorio<T> {
  constructor(
    private readonly db: BancoLocal,
    private readonly colecao: string,
    private readonly organizacaoId: string,
  ) {}
  async obter(id: string) {
    const linha = await this.db.get("documentos", [this.colecao, this.organizacaoId, id]);
    return linha?.dados as T | undefined;
  }
  async listar() {
    const linhas = await this.db.getAllFromIndex("documentos", "porColecao", [this.colecao, this.organizacaoId]);
    return linhas.map((l) => l.dados as T);
  }
  async salvar(e: T) {
    await this.db.put("documentos", { colecao: this.colecao, organizacaoId: this.organizacaoId, id: e.id, dados: e });
  }
  async remover(id: string) {
    await this.db.delete("documentos", [this.colecao, this.organizacaoId, id]);
  }
}

export function criarRepositoriosIndexedDb(db: BancoLocal, organizacaoId: string): Repositorios {
  const r = <T extends { id: string }>(c: string) => new RepositorioIndexedDb<T>(db, c, organizacaoId);
  return { clientes: r("clientes"), locais: r("locais"), projetos: r("projetos"), auditoria: r("auditoria"), ativos: r("ativos"), cofre: r("cofre"), chamados: r("chamados"), planos: r("planos"), monitores: r("monitores"), catalogo: r("catalogo") };
}

export const pendenciasIndexedDb = (db: BancoLocal, organizacaoId: string): Repositorio<Pendencia> =>
  new RepositorioIndexedDb<Pendencia>(db, "pendencias", organizacaoId);

export class ArquivosIndexedDb implements ArmazenamentoArquivos {
  constructor(private readonly db: BancoLocal) {}
  async gravar(caminho: string, bytes: Uint8Array, tipoMime: string) {
    await this.db.put("arquivos", { bytes, tipoMime }, caminho);
  }
  async ler(caminho: string) {
    const a = await this.db.get("arquivos", caminho);
    return a?.bytes as Uint8Array | undefined;
  }
  async remover(caminho: string) {
    await this.db.delete("arquivos", caminho);
  }
}
