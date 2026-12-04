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
    catalogo: envolver("catalogo", repos.catalogo),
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
  /** `org/projeto/etapa|plantas/arquivo` ou `org/chamado/capturas/arquivo` (fase 10). */
  const partes = (caminho: string) => {
    const [, entidadeId, pasta, arquivoId] = caminho.split("/");
    return { entidadeId, arquivoId, colecao: (pasta === "capturas" ? "chamados" : "projetos") as NomeColecao };
  };
  const idRemocao = (caminho: string) => `remover-arquivo:${caminho}`;
  return {
    ler: (caminho) => arquivos.ler(caminho),
    /** Apaga no aparelho e agenda apagar na nuvem (o envio pendente, se houver, é cancelado). */
    async remover(caminho) {
      await arquivos.remover(caminho);
      const { entidadeId, arquivoId, colecao } = partes(caminho);
      await pendencias.remover(`foto:${arquivoId}`);
      await pendencias.salvar({ id: idRemocao(caminho), tipo: "remover_arquivo", colecao, entidadeId, caminho, criadaEm: relogio().toISOString(), tentativas: 0 });
    },
    async gravar(caminho, bytes, tipoMime) {
      await arquivos.gravar(caminho, bytes, tipoMime);
      const { entidadeId, arquivoId, colecao } = partes(caminho);
      await pendencias.remover(idRemocao(caminho));
      await pendencias.salvar({
        id: `foto:${arquivoId}`,
        tipo: "foto",
        colecao,
        entidadeId,
        fotoId: arquivoId,
        caminho,
        tipoMime,
        criadaEm: relogio().toISOString(),
        tentativas: 0,
      });
    },
  };
}

/**
 * Arquivo que não está no aparelho (foto tirada em outro celular, por exemplo) é buscado na nuvem
 * e guardado no aparelho para as próximas vezes. Sem internet, fica como "não disponível".
 */
export function comLeituraDaNuvem(
  arquivos: ArmazenamentoArquivos,
  locais: ArmazenamentoArquivos,
  remotos: ArmazenamentoArquivos,
  online: () => boolean,
): ArmazenamentoArquivos {
  return {
    gravar: (c, b, t) => arquivos.gravar(c, b, t),
    remover: (c) => arquivos.remover(c),
    async ler(caminho) {
      const aqui = await arquivos.ler(caminho);
      if (aqui || !online()) return aqui;
      try {
        const daNuvem = await remotos.ler(caminho);
        if (daNuvem) await locais.gravar(caminho, daNuvem, "application/octet-stream");
        return daNuvem;
      } catch {
        return undefined;
      }
    },
  };
}
