import { MODELOS_PADRAO } from "./data/modelosPadrao";
import { comLeituraDaNuvem, comRegistroDeArquivos, comRegistroDePendencias } from "./application/pendencias";
import { criarServicos, type Servicos } from "./application/servicos";
import { criarSincronizador, type Sincronizador } from "./application/sincronizacao";
import type { Contexto } from "./application/portas";
import { criarConsultaCnpjBrasilApi } from "./infra/consultaCnpjBrasilApi";
import { abrirBancoLocal, ArquivosIndexedDb, criarRepositoriosIndexedDb, pendenciasIndexedDb } from "./infra/repositorioIndexedDb";
import { ArquivosSupabase, criarAgentesSupabase, criarAutenticacaoSupabase, criarPortalClienteSupabase, criarPortalEquipeSupabase, aceitarConvitesSupabase, criarClienteSupabase, criarFonteLeiturasSupabase, criarRepositoriosSupabase } from "./infra/supabase";

/** Dados abertos do CNPJ (BrasilAPI). Só o CNPJ sai do aparelho. */
const consultaCnpj = criarConsultaCnpjBrasilApi();

/**
 * Raiz de composição do navegador.
 * - Sem VITE_SUPABASE_URL/ANON_KEY: tudo fica no aparelho (IndexedDB), sem login.
 * - Com eles: dados no aparelho + fila de envio para o Supabase (funciona offline em campo).
 */
const supabase = criarClienteSupabase();
export const modoNuvem = supabase !== null;
export const autenticacao = supabase ? criarAutenticacaoSupabase(supabase) : null;

export const CONTEXTO_LOCAL: Contexto = { organizacaoId: "local", usuarioId: "tecnico-local" };

export interface Sessao {
  servicos: Servicos;
  sincronizador: Sincronizador | null;
}

const relogio = () => new Date();
const gerarId = () => crypto.randomUUID();

export async function montarSessao(contexto: Contexto): Promise<Sessao> {
  const db = await abrirBancoLocal();
  const local = criarRepositoriosIndexedDb(db, contexto.organizacaoId);
  const arquivosLocais = new ArquivosIndexedDb(db);
  if (!supabase) {
    return { servicos: criarServicos({ repos: local, arquivos: arquivosLocais, modelos: MODELOS_PADRAO, contexto, relogio, gerarId, consultaCnpj }), sincronizador: null };
  }
  const pendencias = pendenciasIndexedDb(db, contexto.organizacaoId);
  const arquivosRemotos = new ArquivosSupabase(supabase);
  const servicos = criarServicos({
    consultaCnpj,
    fonteLeituras: criarFonteLeiturasSupabase(supabase, contexto.organizacaoId),
    agentes: criarAgentesSupabase(supabase, contexto.organizacaoId),
    portal: criarPortalEquipeSupabase(supabase, contexto.organizacaoId),
    repos: comRegistroDePendencias(local, pendencias, relogio),
    arquivos: comLeituraDaNuvem(comRegistroDeArquivos(arquivosLocais, pendencias, relogio), arquivosLocais, arquivosRemotos, () => navigator.onLine),
    modelos: MODELOS_PADRAO,
    contexto,
    relogio,
    gerarId,
  });
  const sincronizador = criarSincronizador({
    local,
    remoto: criarRepositoriosSupabase(supabase, contexto.organizacaoId),
    pendencias,
    arquivosLocais,
    arquivosRemotos,
    online: () => navigator.onLine,
  });
  return { servicos, sincronizador };
}

/** Portal do cliente: só com nuvem; o banco decide o que ele vê. */
export const criarPortalCliente = (organizacaoId: string) => (supabase ? criarPortalClienteSupabase(supabase, organizacaoId) : null);
export const aceitarConvites = () => (supabase ? aceitarConvitesSupabase(supabase).catch(() => undefined) : Promise.resolve());
