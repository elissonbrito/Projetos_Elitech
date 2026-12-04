import { useRef, useState } from "react";
import {
  NOMES_NIVEL, NOMES_PRIORIDADE, NOMES_STATUS_CHAMADO, NOMES_TIPO_CHAMADO, prioridade,
  type Chamado, type Nivel, type SituacaoSla, type TipoChamado,
} from "../../domain/chamado";
import { baixarArquivo } from "../../infra/foto";
import { AcaoComTexto, BotaoConfirmar, Cabecalho, Campo, Vazio, dataBR } from "../componentes";
import { ir, useCarregar, useExecutar, useSessao } from "../contexto";

const duracao = (min: number) => {
  const m = Math.abs(min);
  return m < 60 ? `${m} min` : m < 48 * 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${Math.round(m / 1440)} dias`;
};
const hora = (iso: string) => `${dataBR(iso)} ${new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}`;

function Prazo({ c, sla }: { c: Chamado; sla: SituacaoSla }) {
  if (c.status === "resolvido" || c.status === "fechado") return <span className={`chip ${sla.solucao.estourado ? "alerta" : ""}`}>{sla.solucao.estourado ? "Resolvido fora do prazo" : "Resolvido no prazo"}</span>;
  if (sla.solucao.pausado) return <span className="chip">Prazo pausado</span>;
  return <span className={`chip ${sla.solucao.estourado ? "alerta" : sla.solucao.minutosRestantes < 120 ? "aviso" : ""}`}>{sla.solucao.estourado ? `Atrasado ${duracao(sla.solucao.minutosRestantes)}` : `Vence em ${duracao(sla.solucao.minutosRestantes)}`}</span>;
}

export function PaginaChamados() {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const [todos, setTodos] = useState(false);
  const dados = useCarregar(async () => {
    await servicos.planos.gerarVencidos(); // preventivas vencidas viram chamado ao abrir a tela
    await servicos.chamados.apagarCapturasVencidas(); // capturas de rede com prazo vencido saem
    await servicos.portal.converterSolicitacoes().catch(() => undefined); // pedidos do portal (sem rede, fica para depois)
    const [lista, clientes] = await Promise.all([todos ? servicos.chamados.listar() : servicos.chamados.fila(), servicos.clientes.listar()]);
    const fora = (await servicos.monitoramento.painel()).filter((m) => m.estado === "down").length;
    return { lista, fora, nomeCliente: new Map(clientes.map((c) => [c.id, c.nome])) };
  }, [todos]);
  if (!dados) return <p className="carregando">Carregando…</p>;
  return (
    <>
      <Cabecalho titulo="Chamados"><a className="botao" href="#/chamados/novo">+ Novo</a></Cabecalho>
      <a className={`cartao faixa-monitor ${dados.fora ? "alerta" : ""}`} href="#/monitoramento">📡 Monitoramento · {dados.fora ? `${dados.fora} fora do ar` : "tudo no ar"}</a>
      <div className="segmentado">
        <button className={!todos ? "ativo" : ""} onClick={() => setTodos(false)}>Fila (abertos)</button>
        <button className={todos ? "ativo" : ""} onClick={() => setTodos(true)}>Todos</button>
      </div>
      {dados.lista.length === 0 && <Vazio>{todos ? "Nenhum chamado." : "Nenhum chamado aberto."}</Vazio>}
      <ul className="lista-cartoes">
        {dados.lista.map((c) => (
          <li key={c.id}>
            <a className="cartao" href={`#/chamados/${c.id}`}>
              <div className="linha-topo"><span className="numero">{c.numero}</span><Prazo c={c} sla={servicos.chamados.sla(c)} /></div>
              <strong>{c.titulo}</strong>
              <span className="secundario">{dados.nomeCliente.get(c.clienteId)} · {NOMES_PRIORIDADE[c.prioridade]} · {NOMES_STATUS_CHAMADO[c.status]}</span>
            </a>
          </li>
        ))}
      </ul>
      <section className="cartao linha-botoes coluna">
        <a className="botao secundario" href="#/chamados/planos">Planos de preventiva</a>
        <button className="botao secundario" onClick={async () => { const csv = await executar(() => servicos.chamados.csv()); if (csv) baixarArquivo(`chamados-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv;charset=utf-8"); }}>Exportar chamados (CSV)</button>
        <button className="botao secundario" onClick={async () => { const json = await executar(() => servicos.chamados.glpiJson()); if (json) baixarArquivo(`chamados-glpi-${new Date().toISOString().slice(0, 10)}.json`, json, "application/json"); }}>Exportar para o GLPI (JSON)</button>
      </section>
    </>
  );
}

/** Cliente → local → equipamentos (opcional). Reaproveitado no chamado e no plano. */
export function useEscolhaDeLocal(ativoInicial?: string) {
  const { servicos } = useSessao();
  const [sel, setSel] = useState({ clienteId: "", localId: "", ativoIds: [] as string[] });
  const dados = useCarregar(async () => {
    let atual = sel;
    if (ativoInicial && !sel.clienteId) {
      const a = await servicos.ativos.obter(ativoInicial);
      atual = { clienteId: a.clienteId, localId: a.localId, ativoIds: [a.id] };
      setSel(atual);
    }
    const [clientes, locais, ativos] = await Promise.all([
      servicos.clientes.listar(),
      atual.clienteId ? servicos.locais.doCliente(atual.clienteId) : Promise.resolve([]),
      atual.clienteId ? servicos.ativos.listar({ clienteId: atual.clienteId }) : Promise.resolve([]),
    ]);
    return { clientes: clientes.filter((c) => !c.anonimizadoEm), locais, ativos: ativos.filter((a) => !atual.localId || a.localId === atual.localId) };
  }, [sel.clienteId, sel.localId]);
  const campos = dados && (
    <>
      <Campo rotulo="Cliente">
        <select value={sel.clienteId} onChange={(e) => setSel({ clienteId: e.target.value, localId: "", ativoIds: [] })}>
          <option value="">Escolha…</option>
          {dados.clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
        </select>
      </Campo>
      {sel.clienteId && (
        <Campo rotulo="Local">
          <select value={sel.localId} onChange={(e) => setSel({ ...sel, localId: e.target.value, ativoIds: [] })}>
            <option value="">Escolha…</option>
            {dados.locais.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}
          </select>
        </Campo>
      )}
      {sel.localId && dados.ativos.length > 0 && (
        <fieldset className="lista-check">
          <legend>Equipamentos</legend>
          {dados.ativos.map((a) => (
            <label key={a.id} className="linha-check">
              <input type="checkbox" checked={sel.ativoIds.includes(a.id)} onChange={(e) => setSel({ ...sel, ativoIds: e.target.checked ? [...sel.ativoIds, a.id] : sel.ativoIds.filter((x) => x !== a.id) })} />
              {a.codigo} · {a.nome}
            </label>
          ))}
        </fieldset>
      )}
    </>
  );
  return { sel, campos };
}

function Niveis({ rotulo, valor, aoMudar }: { rotulo: string; valor: Nivel; aoMudar: (n: Nivel) => void }) {
  return (
    <div role="radiogroup" aria-label={rotulo}>
      <span className="rotulo-campo">{rotulo}</span>
      <div className="segmentado tres">
        {([1, 2, 3] as Nivel[]).map((n) => <button key={n} type="button" role="radio" aria-checked={valor === n} className={valor === n ? "ativo" : ""} onClick={() => aoMudar(n)}>{NOMES_NIVEL[n]}</button>)}
      </div>
    </div>
  );
}

export function NovoChamado({ ativoId }: { ativoId?: string }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const { sel, campos } = useEscolhaDeLocal(ativoId);
  const [d, setD] = useState({ tipo: "incidente" as TipoChamado, titulo: "", descricao: "", solicitante: "", urgencia: 2 as Nivel, impacto: 2 as Nivel });
  return (
    <>
      <Cabecalho titulo="Novo chamado" voltar="/chamados" />
      <section className="cartao">
        {campos}
        <Campo rotulo="Tipo">
          <select value={d.tipo} onChange={(e) => setD({ ...d, tipo: e.target.value as TipoChamado })}>
            {Object.entries(NOMES_TIPO_CHAMADO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Campo>
        <Campo rotulo="O que aconteceu"><input value={d.titulo} onChange={(e) => setD({ ...d, titulo: e.target.value })} placeholder="Ex.: Câmera da entrada sem imagem" /></Campo>
        <Campo rotulo="Detalhes"><textarea rows={3} value={d.descricao} onChange={(e) => setD({ ...d, descricao: e.target.value })} /></Campo>
        <Campo rotulo="Quem pediu" dica="Só o nome ou apelido. Sem CPF."><input value={d.solicitante} onChange={(e) => setD({ ...d, solicitante: e.target.value })} /></Campo>
        <Niveis rotulo="Urgência" valor={d.urgencia} aoMudar={(urgencia) => setD({ ...d, urgencia })} />
        <Niveis rotulo="Impacto" valor={d.impacto} aoMudar={(impacto) => setD({ ...d, impacto })} />
        <p className="dica">Prioridade: <strong>{NOMES_PRIORIDADE[prioridade(d.urgencia, d.impacto)]}</strong></p>
        <button className="botao largo" disabled={!sel.localId} onClick={async () => {
          const c = await executar(() => servicos.chamados.abrir({ ...d, ...sel }), "Chamado aberto.");
          if (c) ir(`/chamados/${c.id}`);
        }}>Abrir chamado</button>
      </section>
    </>
  );
}

export function PaginaChamado({ id }: { id: string }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const dados = useCarregar(async () => {
    const c = await servicos.chamados.obter(id);
    const [cliente, ativos] = await Promise.all([servicos.clientes.obter(c.clienteId), servicos.ativos.listar({ clienteId: c.clienteId })]);
    return { c, cliente, ativos: ativos.filter((a) => c.ativoIds.includes(a.id)) };
  }, [id]);
  const [nota, setNota] = useState("");
  const iperf = useRef<HTMLInputElement>(null);
  if (!dados) return <p className="carregando">Carregando…</p>;
  const { c, cliente, ativos } = dados;
  const sla = servicos.chamados.sla(c);
  const fechado = c.status === "fechado";

  return (
    <>
      <Cabecalho titulo={c.numero} voltar="/chamados" />
      <section className="cartao">
        <div className="linha-topo"><span className="chip">{NOMES_STATUS_CHAMADO[c.status]}</span><Prazo c={c} sla={sla} /></div>
        <strong>{c.titulo}</strong>
        <p className="secundario">{cliente.nome} · {NOMES_TIPO_CHAMADO[c.tipo]} · prioridade {NOMES_PRIORIDADE[c.prioridade]}{c.solicitante ? ` · pedido por ${c.solicitante}` : ""}</p>
        {c.descricao && <p>{c.descricao}</p>}
        {ativos.length > 0 && <p>{ativos.map((a) => <a key={a.id} className="chip" href={`#/ativos/${a.id}`}>{a.codigo} · {a.nome}</a>)}</p>}
        <p className="secundario">
          Aberto {hora(c.abertoEm)} · 1ª resposta {c.respondidoEm ? `${hora(c.respondidoEm)}${sla.resposta.estourado ? " (fora do prazo)" : ""}` : `até ${hora(sla.resposta.prazo)}`}
          {" · "}solução até {hora(sla.solucao.prazo)}
        </p>
        {c.solucao && <p className="dica"><strong>Solução:</strong> {c.solucao}</p>}
        {!fechado && (
          <div className="linha-botoes">
            {c.status === "aberto" && <button className="botao" onClick={() => executar(() => servicos.chamados.iniciar(c.id), "Atendimento iniciado.")}>Iniciar atendimento</button>}
            {c.status === "aguardando_cliente" && <button className="botao" onClick={() => executar(() => servicos.chamados.retomar(c.id))}>Retomar</button>}
            {["aberto", "em_atendimento"].includes(c.status) && <AcaoComTexto rotulo="Aguardar cliente" pergunta="O que falta do cliente?" confirmar="Pausar prazo" aoConfirmar={(m) => executar(() => servicos.chamados.aguardarCliente(c.id, m))} />}
            {c.status !== "resolvido" && <AcaoComTexto rotulo="Resolver" pergunta="O que foi feito?" confirmar="Resolver chamado" aoConfirmar={(s) => executar(() => servicos.chamados.resolver(c.id, s), "Chamado resolvido.")} />}
            {c.status === "resolvido" && <AcaoComTexto rotulo="Reabrir" pergunta="Por que voltou?" confirmar="Reabrir" aoConfirmar={(m) => executar(() => servicos.chamados.reabrir(c.id, m))} />}
            {c.status === "resolvido" && <BotaoConfirmar rotulo="Fechar" confirmacao="Fechar chamado (não muda mais)" aoConfirmar={() => executar(() => servicos.chamados.fechar(c.id), "Chamado fechado.")} />}
          </div>
        )}
      </section>
      <section className="cartao">
        <h2>Acompanhamento</h2>
        <ul className="linha-tempo">
          {[...c.acompanhamentos].reverse().map((a, i) => <li key={i} className={a.tipo}><small>{hora(a.quando)}</small> {a.texto}</li>)}
        </ul>
        {c.acompanhamentos.length === 0 && <p className="secundario">Nada ainda.</p>}
        {!fechado && (
          <>
            <form className="linha-campo" onSubmit={async (e) => { e.preventDefault(); if (await executar(() => servicos.chamados.acompanhar(c.id, nota))) setNota(""); }}>
              <input value={nota} onChange={(e) => setNota(e.target.value)} placeholder="O que foi visto ou feito…" aria-label="Novo acompanhamento" />
              <button className="botao secundario">+</button>
            </form>
            <input ref={iperf} type="file" accept=".json,application/json" hidden data-testid="entrada-iperf" onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) await executar(async () => servicos.chamados.medicaoIperf3(c.id, await f.text()), "Medição registrada.");
            }} />
            <button className="botao-link" onClick={() => iperf.current?.click()}>Anexar teste de banda (iperf3 -J)</button>
          </>
        )}
      </section>
      <Capturas chamado={c} fechado={fechado} />
    </>
  );
}

const tamanho = (b: number) => (b < 1024 * 1024 ? `${Math.ceil(b / 1024)} KB` : `${(b / 1024 / 1024).toFixed(1).replace(".", ",")} MB`);

/** Capturas do Wireshark: cifradas com a chave do cofre e apagadas sozinhas no prazo. */
function Capturas({ chamado: c, fechado }: { chamado: Chamado; fechado: boolean }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const entrada = useRef<HTMLInputElement>(null);
  const cofre = useCarregar(() => servicos.cofre.estado(), []);
  const lista = c.capturas ?? [];
  return (
    <section className="cartao">
      <h2>Capturas de rede (Wireshark)</h2>
      {lista.length === 0 && <p className="secundario">Nenhuma captura.</p>}
      <ul className="lista-simples">
        {lista.map((x) => (
          <li key={x.id}>
            <strong>{x.nome}</strong> <small className="secundario">{tamanho(x.bytes)} · apaga em {dataBR(x.expiraEm)}</small>{" "}
            <button className="botao-link" disabled={!cofre?.aberto} onClick={async () => {
              const r = await executar(() => servicos.chamados.baixarCaptura(c.id, x.id));
              if (r) baixarArquivo(r.nome, r.bytes, "application/vnd.tcpdump.pcap");
            }}>Baixar</button>{" · "}
            <BotaoConfirmar rotulo="Apagar" confirmacao="Apagar captura" aoConfirmar={() => executar(() => servicos.chamados.removerCaptura(c.id, x.id), "Captura apagada.")} />
          </li>
        ))}
      </ul>
      {!cofre?.aberto && <p className="aviso-inline">Para anexar ou baixar, <a href="#/cofre">abra o cofre</a>: a captura é cifrada com a chave dele.</p>}
      {!fechado && cofre?.aberto && (
        <>
          <input ref={entrada} type="file" accept=".pcapng,.pcap,.cap" hidden data-testid="entrada-captura" onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = "";
            if (f) await executar(async () => servicos.chamados.anexarCaptura(c.id, f.name, new Uint8Array(await f.arrayBuffer())), "Captura anexada (cifrada).");
          }} />
          <button className="botao secundario" onClick={() => entrada.current?.click()}>Anexar captura (.pcapng)</button>
        </>
      )}
      <p className="dica">Capturas podem ter senhas e dados pessoais: ficam cifradas no celular e na nuvem e são apagadas em 30 dias. Filtre no Wireshark só o necessário (até 8 MB).</p>
    </section>
  );
}

export function PaginaPlanos() {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const { sel, campos } = useEscolhaDeLocal();
  const [d, setD] = useState({ titulo: "", descricao: "", periodicidadeMeses: 6, proxima: new Date().toISOString().slice(0, 10) });
  const [novo, setNovo] = useState(false);
  const dados = useCarregar(async () => {
    const [planos, clientes] = await Promise.all([servicos.planos.listar(), servicos.clientes.listar()]);
    return { planos, nomeCliente: new Map(clientes.map((c) => [c.id, c.nome])) };
  }, []);
  if (!dados) return <p className="carregando">Carregando…</p>;
  return (
    <>
      <Cabecalho titulo="Preventivas" voltar="/chamados"><button className="botao" onClick={() => setNovo(!novo)}>+ Novo</button></Cabecalho>
      <p className="dica">Quando a data chega, o chamado preventivo é aberto sozinho ao entrar em Chamados.</p>
      {novo && (
        <section className="cartao">
          {campos}
          <Campo rotulo="O que fazer"><input value={d.titulo} onChange={(e) => setD({ ...d, titulo: e.target.value })} placeholder="Ex.: Limpeza das câmeras e teste do gravador" /></Campo>
          <Campo rotulo="Detalhes"><textarea rows={2} value={d.descricao} onChange={(e) => setD({ ...d, descricao: e.target.value })} /></Campo>
          <div className="grade-2">
            <Campo rotulo="A cada (meses)"><input type="number" min={1} max={24} value={d.periodicidadeMeses} onChange={(e) => setD({ ...d, periodicidadeMeses: Number(e.target.value) })} /></Campo>
            <Campo rotulo="Primeira visita"><input type="date" value={d.proxima} onChange={(e) => setD({ ...d, proxima: e.target.value })} /></Campo>
          </div>
          <button className="botao" disabled={!sel.localId} onClick={async () => { if (await executar(() => servicos.planos.criar({ ...d, ...sel }), "Plano criado.")) setNovo(false); }}>Salvar plano</button>
        </section>
      )}
      {dados.planos.length === 0 && <Vazio>Nenhum plano de preventiva.</Vazio>}
      <ul className="lista-cartoes">
        {dados.planos.map((p) => (
          <li key={p.id} className="cartao">
            <div className="linha-topo"><strong>{p.titulo}</strong><span className={`chip ${p.ativo ? "" : "alerta"}`}>{p.ativo ? `Próxima: ${dataBR(p.proxima)}` : "Pausado"}</span></div>
            <span className="secundario">{dados.nomeCliente.get(p.clienteId)} · a cada {p.periodicidadeMeses} {p.periodicidadeMeses === 1 ? "mês" : "meses"}</span>
            <button className="botao-link" onClick={() => executar(() => servicos.planos.ativar(p.id, !p.ativo))}>{p.ativo ? "Pausar" : "Reativar"}</button>
          </li>
        ))}
      </ul>
    </>
  );
}
