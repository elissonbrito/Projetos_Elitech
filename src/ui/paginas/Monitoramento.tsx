import { useEffect, useState } from "react";
import { NOMES_ESTADO, type EstadoMonitor } from "../../domain/monitoramento";
import { BotaoConfirmar, Cabecalho } from "../componentes";
import { useCarregar, useExecutar, useSessao } from "../contexto";
import { useEscolhaDeLocal } from "./Chamados";

const COR: Record<EstadoMonitor, string> = { up: "#2e7d32", down: "#c62828", manutencao: "#8a6d00", desconhecido: "#8a94a3" };
const ha = (iso?: string) => {
  if (!iso) return "";
  const min = Math.round((Date.now() - Date.parse(iso)) / 60_000);
  return min < 60 ? `${min} min` : min < 2880 ? `${Math.floor(min / 60)} h` : `${Math.round(min / 1440)} dias`;
};
const pct = (n?: number) => (n === undefined ? "–" : `${String(n).replace(".", ",")}%`);

export function PaginaMonitoramento() {
  const { servicos, recarregar } = useSessao();
  const executar = useExecutar();
  const nuvem = servicos.monitoramento.agentes.disponivel();
  const [buscando, setBuscando] = useState(false);
  const dados = useCarregar(async () => {
    const [monitores, clientes, ativos] = await Promise.all([servicos.monitoramento.painel(), servicos.clientes.listar(), servicos.ativos.listar()]);
    return { monitores, nomeCliente: new Map(clientes.map((c) => [c.id, c.nome])), ativo: new Map(ativos.map((a) => [a.id, a])) };
  }, []);
  const buscar = async () => {
    setBuscando(true);
    const r = await executar(() => servicos.monitoramento.buscarDaNuvem());
    setBuscando(false);
    if (r && (r.quedas || r.voltas)) executar(async () => r, `${r.quedas} queda(s), ${r.voltas} volta(s), ${r.chamadosAbertos} chamado(s) aberto(s).`);
  };
  useEffect(() => { if (nuvem) buscar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  if (!dados) return <p className="carregando">Carregando…</p>;
  const fora = dados.monitores.filter((m) => m.estado === "down").length;

  return (
    <>
      <Cabecalho titulo="Monitoramento" voltar="/chamados">
        {nuvem && <button className="botao secundario" disabled={buscando} onClick={buscar}>{buscando ? "Buscando…" : "Atualizar"}</button>}
      </Cabecalho>
      <p className={fora ? "aviso-inline" : "secundario"}>{dados.monitores.length === 0 ? "Nenhum monitor ainda." : fora ? `${fora} fora do ar.` : "Tudo no ar."}</p>
      <ul className="lista-cartoes">
        {dados.monitores.map((m) => {
          const ativo = m.ativoId ? dados.ativo.get(m.ativoId) : undefined;
          return (
            <li key={m.id} className="cartao monitor">
              <div className="linha-topo">
                <strong><span className="bolinha" style={{ background: COR[m.estado] }} aria-hidden /> {m.nome}</strong>
                <span className="chip" style={{ color: COR[m.estado] }}>{NOMES_ESTADO[m.estado]}{m.desde ? ` há ${ha(m.desde)}` : ""}</span>
              </div>
              <span className="secundario">{dados.nomeCliente.get(m.clienteId)}{m.latenciaMs !== undefined ? ` · ${m.latenciaMs} ms` : ""} · 24 h: {pct(m.noAr24h)} · 7 dias: {pct(m.noAr7d)}</span>
              <div className="linha-botoes">
                {ativo && <a className="botao-link" href={`#/ativos/${ativo.id}`}>{ativo.codigo} · {ativo.nome}</a>}
                {m.estado === "down" && m.chamadoId && <a className="botao-link" href={`#/chamados/${m.chamadoId}`}>Ver chamado</a>}
                <BotaoConfirmar rotulo="Remover" classe="botao-link" confirmacao="Remover monitor" aoConfirmar={() => executar(() => servicos.monitoramento.remover(m.id))} />
              </div>
            </li>
          );
        })}
      </ul>
      <Metricas aoMudar={recarregar} />
      <p className="dica">O Uptime Kuma testa os equipamentos; o agente manda só o estado. Equipamento fora do ar abre chamado sozinho. Passo a passo em <code>docs/monitoramento.md</code>.</p>
    </>
  );
}

/** Cola o /metrics do Kuma: cadastra os monitores novos ou aplica a leitura de agora (sem nuvem). */
function Metricas({ aoMudar }: { aoMudar: () => void }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const { sel, campos } = useEscolhaDeLocal();
  const [texto, setTexto] = useState("");
  const [novos, setNovos] = useState<Awaited<ReturnType<typeof servicos.monitoramento.descobrir>>>([]);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  return (
    <section className="cartao">
      <h2>Métricas do Uptime Kuma</h2>
      <textarea rows={4} value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Métricas do Kuma" placeholder="Cole aqui o conteúdo de http://kuma:3001/metrics" />
      <div className="linha-botoes">
        <button className="botao secundario" disabled={!texto.trim()} onClick={async () => {
          const d = await executar(() => servicos.monitoramento.descobrir(texto));
          if (!d) return;
          setNovos(d);
          setMarcados(new Set(d.map((x) => x.chave)));
          if (!d.length) executar(async () => 1, "Nenhum monitor novo.");
        }}>Achar monitores novos</button>
        <button className="botao secundario" disabled={!texto.trim()} onClick={async () => {
          const r = await executar(() => servicos.monitoramento.importarMetricas(texto));
          if (r) executar(async () => r, `Leitura aplicada: ${r.quedas} queda(s), ${r.chamadosAbertos} chamado(s) aberto(s).`);
        }}>Aplicar leitura de agora</button>
      </div>
      {novos.length > 0 && (
        <div className="caixa-acao">
          {campos}
          {novos.map((n) => (
            <label key={n.chave} className="linha-check">
              <input type="checkbox" checked={marcados.has(n.chave)} onChange={(e) => { const s = new Set(marcados); if (e.target.checked) s.add(n.chave); else s.delete(n.chave); setMarcados(s); }} />
              {n.chave} <small className="secundario">{[n.tipo, n.hostname, n.ativoSugerido && `→ ${n.ativoSugerido.codigo}`].filter(Boolean).join(" · ")}</small>
            </label>
          ))}
          <button className="botao" disabled={!sel.localId || !marcados.size} onClick={async () => {
            let ok = 0;
            for (const n of novos.filter((x) => marcados.has(x.chave))) {
              const ativoId = n.ativoSugerido && n.ativoSugerido.clienteId === sel.clienteId ? n.ativoSugerido.id : undefined;
              if (await executar(() => servicos.monitoramento.cadastrar({ chave: n.chave, clienteId: sel.clienteId, localId: sel.localId, ...(ativoId ? { ativoId } : {}) }))) ok++;
            }
            setNovos([]);
            executar(async () => ok, `${ok} monitor(es) cadastrado(s).`);
            aoMudar();
          }}>Cadastrar selecionados</button>
        </div>
      )}
    </section>
  );
}

/** Ajustes: agentes (só com nuvem). O token aparece uma vez. */
export function AgentesMonitoramento() {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const disponivel = servicos.monitoramento.agentes.disponivel();
  const lista = useCarregar(() => servicos.monitoramento.agentes.listar().catch(() => []), []);
  const [nome, setNome] = useState("");
  const [token, setToken] = useState("");
  return (
    <section className="cartao">
      <h2>Agentes de monitoramento</h2>
      {!disponivel ? <p className="secundario">Disponível quando a nuvem estiver ligada. Sem nuvem, cole o /metrics do Kuma na tela de Monitoramento.</p> : (
        <>
          {token && (
            <div className="caixa-acao">
              <p>Token do agente (aparece <strong>só agora</strong>; guarde no arquivo de configuração do agente):</p>
              <p className="codigo-recuperacao" data-testid="token-agente">{token}</p>
              <button className="botao secundario" onClick={() => setToken("")}>Já guardei</button>
            </div>
          )}
          <ul className="lista-simples">
            {(lista ?? []).map((a) => (
              <li key={a.id}>
                <b>{a.nome}</b> <small className="secundario">{a.revogado ? "revogado" : a.ultimoUso ? `último envio ${new Date(a.ultimoUso).toLocaleString("pt-BR")}` : "nunca enviou"}</small>
                {!a.revogado && <BotaoConfirmar rotulo="Revogar" classe="botao-link" confirmacao="Revogar (o agente para de enviar)" aoConfirmar={() => executar(() => servicos.monitoramento.agentes.revogar(a.id))} />}
              </li>
            ))}
          </ul>
          <form className="linha-campo" onSubmit={async (e) => { e.preventDefault(); const r = await executar(() => servicos.monitoramento.agentes.criar(nome)); if (r) { setToken(r.token); setNome(""); } }}>
            <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Onde roda (ex.: VM Elitech)" aria-label="Nome do agente" />
            <button className="botao secundario">Criar</button>
          </form>
        </>
      )}
    </section>
  );
}
