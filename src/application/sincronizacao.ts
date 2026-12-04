import { marcarFotoEnviada, mesclarProjetos, type Projeto } from "../domain/projeto";
import { idPendencia } from "./pendencias";
import { COLECOES, type ArmazenamentoArquivos, type NomeColecao, type Pendencia, type Repositorio, type Repositorios } from "./portas";

export interface PortasSincronizacao {
  /** Repositórios do aparelho SEM o registro de pendências (o sincronizador grava direto). */
  local: Repositorios;
  remoto: Repositorios;
  pendencias: Repositorio<Pendencia>;
  arquivosLocais: ArmazenamentoArquivos;
  arquivosRemotos: ArmazenamentoArquivos;
  online: () => boolean;
}

export interface ResumoSincronizacao {
  offline: boolean;
  enviados: number;
  falhas: number;
  recebidos: number;
  pendentes: number;
}

type ComData = { id: string; atualizadoEm?: string; quando?: string };

const dataDe = (x: ComData) => x.atualizadoEm ?? x.quando ?? "";

/** Mensagem de erro sem dados pessoais: só o código/mensagem técnica, curta. */
function erroSeguro(e: unknown): string {
  const err = e as { code?: string; codigo?: string; message?: string };
  return [err.codigo ?? err.code, err.message].filter(Boolean).join(": ").slice(0, 200) || "falha desconhecida";
}

export function criarSincronizador(p: PortasSincronizacao) {
  const repoLocal = (c: NomeColecao) => p.local[c] as unknown as Repositorio<ComData>;
  const repoRemoto = (c: NomeColecao) => p.remoto[c] as unknown as Repositorio<ComData>;
  let emAndamento: Promise<ResumoSincronizacao> | null = null;

  async function enviarRegistro(pend: Pendencia): Promise<void> {
    if (pend.tipo === "remover") return repoRemoto(pend.colecao).remover(pend.entidadeId);
    const local = await repoLocal(pend.colecao).obter(pend.entidadeId);
    if (!local) return;
    if (pend.colecao !== "projetos") return repoRemoto(pend.colecao).salvar(local);
    const remoto = await p.remoto.projetos.obter(pend.entidadeId);
    const mesclado = remoto ? mesclarProjetos(local as Projeto, remoto) : (local as Projeto);
    await p.remoto.projetos.salvar(mesclado);
    await p.local.projetos.salvar(mesclado);
  }

  async function enviarFoto(pend: Pendencia): Promise<void> {
    const bytes = await p.arquivosLocais.ler(pend.caminho!);
    if (!bytes) throw new Error("arquivo da foto não encontrado no aparelho");
    await p.arquivosRemotos.gravar(pend.caminho!, bytes, pend.tipoMime ?? "image/jpeg");
    if (pend.colecao !== "projetos") return; // captura de chamado: não há marca de "enviada"
    const projeto = await p.local.projetos.obter(pend.entidadeId);
    if (!projeto) return;
    await p.local.projetos.salvar(marcarFotoEnviada(projeto, pend.fotoId!));
    await p.pendencias.salvar({
      id: idPendencia("projetos", projeto.id),
      tipo: "salvar",
      colecao: "projetos",
      entidadeId: projeto.id,
      criadaEm: pend.criadaEm,
      tentativas: 0,
    });
  }

  /** Fotos primeiro: assim o projeto sobe já marcando a foto como enviada. */
  const ordem = (a: Pendencia, b: Pendencia) =>
    Number(b.tipo === "foto") - Number(a.tipo === "foto") || a.criadaEm.localeCompare(b.criadaEm);

  async function enviarPendencias(resumo: ResumoSincronizacao): Promise<void> {
    const jaFalharam = new Set<string>();
    for (let rodada = 0; rodada < 3; rodada++) {
      const lista = (await p.pendencias.listar()).filter((x) => !jaFalharam.has(x.id)).sort(ordem);
      if (lista.length === 0) return;
      for (const pend of lista) {
        try {
          await (pend.tipo === "foto" ? enviarFoto(pend) : pend.tipo === "remover_arquivo" ? p.arquivosRemotos.remover(pend.caminho!) : enviarRegistro(pend));
          const atual = await p.pendencias.obter(pend.id);
          if (atual && atual.criadaEm === pend.criadaEm && atual.tentativas === pend.tentativas) await p.pendencias.remover(pend.id);
          resumo.enviados++;
        } catch (e) {
          jaFalharam.add(pend.id);
          await p.pendencias.salvar({ ...pend, tentativas: pend.tentativas + 1, ultimoErro: erroSeguro(e) });
          resumo.falhas++;
        }
      }
    }
  }

  async function receber(resumo: ResumoSincronizacao): Promise<void> {
    const pendentes = new Set((await p.pendencias.listar()).map((x) => idPendencia(x.colecao, x.entidadeId)));
    for (const colecao of COLECOES) {
      for (const remoto of await repoRemoto(colecao).listar()) {
        const local = await repoLocal(colecao).obter(remoto.id);
        if (!local) {
          await repoLocal(colecao).salvar(remoto);
          resumo.recebidos++;
        } else if (colecao === "projetos") {
          const mesclado = mesclarProjetos(local as Projeto, remoto as Projeto);
          if (JSON.stringify(mesclado) !== JSON.stringify(local)) {
            await p.local.projetos.salvar(mesclado);
            resumo.recebidos++;
          }
        } else if (!pendentes.has(idPendencia(colecao, remoto.id)) && dataDe(remoto) > dataDe(local)) {
          await repoLocal(colecao).salvar(remoto);
          resumo.recebidos++;
        }
      }
    }
  }

  async function executar(): Promise<ResumoSincronizacao> {
    const resumo: ResumoSincronizacao = { offline: false, enviados: 0, falhas: 0, recebidos: 0, pendentes: 0 };
    if (!p.online()) {
      resumo.offline = true;
    } else {
      await enviarPendencias(resumo);
      if (resumo.falhas === 0) await receber(resumo);
    }
    resumo.pendentes = (await p.pendencias.listar()).length;
    return resumo;
  }

  return {
    /** Uma sincronização por vez; chamadas simultâneas aguardam a mesma. */
    sincronizar(): Promise<ResumoSincronizacao> {
      emAndamento ??= executar().finally(() => (emAndamento = null));
      return emAndamento;
    },
    pendentes: () => p.pendencias.listar(),
  };
}

export type Sincronizador = ReturnType<typeof criarSincronizador>;
