import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import type { Sessao } from "../composition";
import type { ResumoSincronizacao } from "../application/sincronizacao";
import { ErroDeDominio } from "../domain/erros";

export type Aviso = { tipo: "ok" | "erro" | "info"; texto: string };

interface ValorSessao extends Sessao {
  /** Muda a cada alteração: as telas recarregam o que mostram. */
  versao: number;
  recarregar: () => void;
  avisar: (a: Aviso) => void;
  sincronizacao: { pendentes: number; offline: boolean; ultima?: ResumoSincronizacao; emAndamento: boolean };
  sincronizarAgora: () => Promise<void>;
  organizacaoNome: string;
  sair?: () => Promise<void>;
}

const Contexto = createContext<ValorSessao | null>(null);

export function useSessao(): ValorSessao {
  const v = useContext(Contexto);
  if (!v) throw new Error("useSessao fora do ProvedorSessao");
  return v;
}

export function ProvedorSessao(p: { sessao: Sessao; organizacaoNome: string; sair?: () => Promise<void>; children: ReactNode }) {
  const [versao, setVersao] = useState(0);
  const [aviso, setAviso] = useState<Aviso | null>(null);
  const [sinc, setSinc] = useState<ValorSessao["sincronizacao"]>({ pendentes: 0, offline: !navigator.onLine, emAndamento: false });
  const recarregar = useCallback(() => setVersao((v) => v + 1), []);

  const sincronizarAgora = useCallback(async () => {
    const s = p.sessao.sincronizador;
    if (!s) return;
    setSinc((x) => ({ ...x, emAndamento: true }));
    try {
      const r = await s.sincronizar();
      setSinc({ pendentes: r.pendentes, offline: r.offline, ultima: r, emAndamento: false });
      if (r.recebidos > 0) setVersao((v) => v + 1);
    } catch {
      setSinc((x) => ({ ...x, emAndamento: false }));
    }
  }, [p.sessao.sincronizador]);

  useEffect(() => {
    if (!p.sessao.sincronizador) return;
    sincronizarAgora();
    const aoVoltar = () => sincronizarAgora();
    window.addEventListener("online", aoVoltar);
    window.addEventListener("offline", () => setSinc((x) => ({ ...x, offline: true })));
    const intervalo = setInterval(sincronizarAgora, 60_000);
    return () => {
      window.removeEventListener("online", aoVoltar);
      clearInterval(intervalo);
    };
  }, [p.sessao.sincronizador, sincronizarAgora]);

  // Depois de cada alteração, tenta enviar (se estiver online).
  useEffect(() => {
    if (versao === 0 || !p.sessao.sincronizador) return;
    const t = setTimeout(sincronizarAgora, 1500);
    return () => clearTimeout(t);
  }, [versao, p.sessao.sincronizador, sincronizarAgora]);

  useEffect(() => {
    if (!aviso) return;
    const t = setTimeout(() => setAviso(null), aviso.tipo === "erro" ? 6000 : 3500);
    return () => clearTimeout(t);
  }, [aviso]);

  return (
    <Contexto.Provider
      value={{ ...p.sessao, versao, recarregar, avisar: setAviso, sincronizacao: sinc, sincronizarAgora, organizacaoNome: p.organizacaoNome, sair: p.sair }}
    >
      {p.children}
      {aviso && (
        <div className={`aviso aviso-${aviso.tipo}`} role="status" onClick={() => setAviso(null)}>
          {aviso.texto}
        </div>
      )}
    </Contexto.Provider>
  );
}

/** Executa um caso de uso: mostra a mensagem de regra de negócio em caso de erro e recarrega as telas. */
export function useExecutar() {
  const { avisar, recarregar } = useSessao();
  return useCallback(
    async <T,>(acao: () => Promise<T>, sucesso?: string): Promise<T | undefined> => {
      try {
        const r = await acao();
        if (sucesso) avisar({ tipo: "ok", texto: sucesso });
        recarregar();
        return r;
      } catch (e) {
        avisar({ tipo: "erro", texto: e instanceof ErroDeDominio ? e.message : "Algo deu errado. Tente de novo." });
        if (!(e instanceof ErroDeDominio)) console.error(e);
        return undefined;
      }
    },
    [avisar, recarregar],
  );
}

/** Carrega dados de forma assíncrona e recarrega quando a sessão muda. */
export function useCarregar<T>(carregar: () => Promise<T>, deps: unknown[] = []): T | undefined {
  const { versao } = useSessao();
  const [valor, setValor] = useState<T>();
  useEffect(() => {
    let vivo = true;
    carregar().then((v) => vivo && setValor(v)).catch((e) => console.error(e));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [versao, ...deps]);
  return valor;
}

// ---------- rotas por hash (funciona em GitHub Pages e offline) ----------
export function useRota(): string {
  const [rota, setRota] = useState(() => location.hash.slice(1) || "/");
  useEffect(() => {
    const aoMudar = () => {
      setRota(location.hash.slice(1) || "/");
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", aoMudar);
    return () => window.removeEventListener("hashchange", aoMudar);
  }, []);
  return rota;
}

export const ir = (rota: string) => {
  location.hash = rota;
};
