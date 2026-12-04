import type { ArmazenamentoArquivos, NomeColecao, Pendencia, Repositorio, Repositorios } from "./portas";

export const idPendencia = (colecao: NomeColecao, entidadeId: string) => `${colecao}:${entidadeId}`;

/**
 * Envolve os repositórios do aparelho: toda gravação vira uma pendência de envio para a nuvem.
 * A pendência tem id fixo por registro, então várias alterações seguidas geram um só envio.
 */
export function comRegistroDePendencias(
  repos: Repositorios,
  pendencias: Repositorio<Pendencia>,
  relogio: () => Date,
): Repositorios {
  const registrar = (colecao: NomeColecao, entidadeId: string, tipo: Pendencia["tipo"]) =>
    pendencias.salvar({ id: idPendencia(colecao, entidadeId), tipo, colecao, entidadeId, criadaEm: relogio().toISOString(), tentativas: 0 });

  const envolver = <T extends { id: string }>(colecao: NomeColecao, repo: Repositorio<T>): Repositorio<T> => ({
    obter: (id) => repo.obter(id),
    listar: () => repo.listar(),
    async salvar(entidade) {
      await repo.salvar(entidade);
      await registrar(colecao, entidade.id, "salvar");
    },
    async remover(id) {
      await repo.remover(id);
      await registrar(colecao, id, "remover");
    },
  });

  return {
    clientes: envolver("clientes", repos.clientes),
    locais: envolver("locais", repos.locais),
    projetos: envolver("projetos", repos.projetos),
    auditoria: envolver("auditoria", repos.auditoria),
    ativos: envolver("ativos", repos.ativos),
    cofre: envolver("cofre", repos.cofre),
    chamados: envolver("chamados", repos.chamados),
    planos: envolver("planos", repos.planos),
    monitores: envolver("monitores", repos.monitores),
  };
}

/**
 * Envolve o armazenamento de arquivos do aparelho: cada foto gravada vira uma pendência de envio.
 * O caminho segue `organizacao/projeto/etapa/foto` (ver `caminhoDaFoto`).
 */
export function comRegistroDeArquivos(
  arquivos: ArmazenamentoArquivos,
  pendencias: Repositorio<Pendencia>,
  relogio: () => Date,
): ArmazenamentoArquivos {
  return {
    ler: (caminho) => arquivos.ler(caminho),
    remover: (caminho) => arquivos.remover(caminho),
    async gravar(caminho, bytes, tipoMime) {
      await arquivos.gravar(caminho, bytes, tipoMime);
      const [, projetoId, , fotoId] = caminho.split("/");
      await pendencias.salvar({
        id: `foto:${fotoId}`,
        tipo: "foto",
        colecao: "projetos",
        entidadeId: projetoId,
        fotoId,
        caminho,
        tipoMime,
        criadaEm: relogio().toISOString(),
        tentativas: 0,
      });
    },
  };
}
