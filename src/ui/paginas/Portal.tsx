import { useCallback, useEffect, useState } from "react";
import type { PortalCliente } from "../../application/portas";
import { ErroDeDominio } from "../../domain/erros";
import { NOMES_NIVEL, NOMES_PRIORIDADE, NOMES_STATUS_CHAMADO, type Nivel, type Prioridade, type StatusChamado } from "../../domain/chamado";
import { TIPOS_NO, type TipoNo } from "../../domain/diagrama";
import { NOMES_ESTADO, type EstadoMonitor } from "../../domain/monitoramento";
import { progressoPortal, versaoParaAceite, type DadosPortal, type ProjetoPortal } from "../../domain/portal";
import { NOMES_STATUS_PROJETO, NOMES_STATUS_ETAPA, type Projeto, type StatusEtapa, type StatusProjeto } from "../../domain/projeto";
import { baixarArquivo, bytesParaDataUrl } from "../../infra/foto";
import simbolo from "../../assets/simbolo-elitech.png";
import { Campo, Progresso, Vazio, dataBR } from "../componentes";

type Aba = "projetos" | "equipamentos" | "chamados";

/** Portal do cliente: só o que é dele (o banco filtra). Sem dados no aparelho: tudo vem na hora da nuvem. */
export function Portal({ portal, organizacao, sair }: { portal: PortalCliente; organizacao: string; sair: () => void }) {
  const [dados, setDados] = useState<DadosPortal>();
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState<{ tipo: "ok" | "erro"; texto: string }>();
  const [aba, setAba] = useState<Aba>("projetos");
  const [pedindo, setPedindo] = useState(false);
  const carregar = useCallback(() => portal.meu().then(setDados, (e: Error) => setErro(e.message)), [portal]);
  useEffect(() => { carregar(); }, [carregar]);
  useEffect(() => { if (aviso) { const t = setTimeout(() => setAviso(undefined), 4000); return () => clearTimeout(t); } }, [aviso]);
  const executar = async (acao: () => Promise<unknown>, ok: string) => {
    try {
      await acao();
      setAviso({ tipo: "ok", texto: ok });
      await carregar();
      return true;
    } catch (e) {
      setAviso({ tipo: "erro", texto: e instanceof ErroDeDominio ? e.message : "Não foi possível. Tente de novo." });
      return false;
    }
  };

  return (
    <div className="moldura">
      <header className="topo">
        <span className="marca"><img src={simbolo} alt="" /><span><b className="eli">ELI</b><b className="tech">TECH</b> <small>Portal do cliente</small></span></span>
        <button className="botao-link" onClick={sair}>Sair</button>
      </header>
      <main className="conteudo">
        {erro && <Vazio>{erro}</Vazio>}
        {!dados && !erro && <p className="carregando">Carregando…</p>}
        {dados && (
          <>
            <h1 className="titulo-portal">Olá, {dados.cliente.nome}</h1>
            <p className="secundario">Atendimento por {organizacao}</p>
            {!pedindo ? <button className="botao largo" onClick={() => setPedindo(true)}>Pedir atendimento</button>
              : <PedirAtendimento dados={dados} aoCancelar={() => setPedindo(false)} aoEnviar={async (p) => { if (await executar(() => portal.solicitar(p), "Pedido enviado. A Elitech vai responder por aqui.")) setPedindo(false); }} />}
            {dados.solicitacoes.length > 0 && (
              <section className="cartao">
                <h2>Pedidos enviados</h2>
                <ul className="lista-simples">{dados.solicitacoes.map((s) => <li key={s.id}>{s.titulo} <small className="secundario">· {dataBR(s.criadaEm)} · aguardando a Elitech</small></li>)}</ul>
              </section>
            )}
            <div className="segmentado tres" role="tablist">
              {(["projetos", "equipamentos", "chamados"] as Aba[]).map((a) => (
                <button key={a} role="tab" aria-selected={aba === a} className={aba === a ? "ativo" : ""} onClick={() => setAba(a)}>
                  {{ projetos: "Projetos", equipamentos: "Equipamentos", chamados: "Chamados" }[a]}
                </button>
              ))}
            </div>
            {aba === "projetos" && <Projetos dados={dados} aoAceitar={(p, v, h) => executar(() => portal.aceitar(p, v, h), "Aceite registrado. Obrigado!")} />}
            {aba === "equipamentos" && <Equipamentos dados={dados} />}
            {aba === "chamados" && <Chamados dados={dados} />}
          </>
        )}
      </main>
      {aviso && <div className={`aviso aviso-${aviso.tipo}`} role="status" onClick={() => setAviso(undefined)}>{aviso.texto}</div>}
    </div>
  );
}

function PedirAtendimento({ dados, aoEnviar, aoCancelar }: { dados: DadosPortal; aoEnviar: (p: { localId: string; ativoId?: string; titulo: string; descricao: string; urgencia: Nivel }) => void; aoCancelar: () => void }) {
  const [d, setD] = useState({ localId: dados.locais[0]?.id ?? "", ativoId: "", titulo: "", descricao: "", urgencia: 2 as Nivel });
  const ativos = dados.ativos.filter((a) => a.localId === d.localId && a.status !== "descartado");
  return (
    <section className="cartao">
      <h2>Pedir atendimento</h2>
      {dados.locais.length > 1 && (
        <Campo rotulo="Onde"><select value={d.localId} onChange={(e) => setD({ ...d, localId: e.target.value, ativoId: "" })}>{dados.locais.map((l) => <option key={l.id} value={l.id}>{l.nome}</option>)}</select></Campo>
      )}
      {ativos.length > 0 && (
        <Campo rotulo="Equipamento (se souber)">
          <select value={d.ativoId} onChange={(e) => setD({ ...d, ativoId: e.target.value })}>
            <option value="">Não sei / outro</option>
            {ativos.map((a) => <option key={a.id} value={a.id}>{a.codigo} · {a.nome}</option>)}
          </select>
        </Campo>
      )}
      <Campo rotulo="O que está acontecendo"><input value={d.titulo} maxLength={120} onChange={(e) => setD({ ...d, titulo: e.target.value })} placeholder="Ex.: câmera da entrada sem imagem" /></Campo>
      <Campo rotulo="Detalhes (opcional)" dica="Não escreva senhas aqui."><textarea rows={3} maxLength={2000} value={d.descricao} onChange={(e) => setD({ ...d, descricao: e.target.value })} /></Campo>
      <div role="radiogroup" aria-label="Urgência">
        <span className="rotulo-campo">Urgência</span>
        <div className="segmentado tres">
          {([1, 2, 3] as Nivel[]).map((n) => <button key={n} type="button" role="radio" aria-checked={d.urgencia === n} className={d.urgencia === n ? "ativo" : ""} onClick={() => setD({ ...d, urgencia: n })}>{NOMES_NIVEL[n]}</button>)}
        </div>
      </div>
      <div className="linha-botoes">
        <button className="botao" disabled={d.titulo.trim().length < 3 || !d.localId} onClick={() => aoEnviar({ ...d, ativoId: d.ativoId || undefined })}>Enviar pedido</button>
        <button className="botao secundario" onClick={aoCancelar}>Cancelar</button>
      </div>
    </section>
  );
}

async function baixarProposta(p: ProjetoPortal, versao: number, nomeCliente: string) {
  const { gerarPropostaPdf } = await import("../../pdf/propostaPdf");
  const logo = await bytesParaDataUrl(new Uint8Array(await (await fetch(simbolo)).arrayBuffer()), "image/png");
  // Só os campos que a proposta usa (o portal não recebe o projeto inteiro).
  const projeto = { ...p, etapas: p.etapas, documentos: p.documentos.map((d) => ({ ...d, itens: d.itens.map((i) => ({ ...i, observacao: "" })) })) } as unknown as Projeto;
  baixarArquivo(`proposta-${p.numero}-v${versao}.pdf`, gerarPropostaPdf({ projeto, versao, nomeCliente, nomeLocal: "", tipoLocal: "", fotos: [], logo }), "application/pdf");
}

function Projetos({ dados, aoAceitar }: { dados: DadosPortal; aoAceitar: (projetoId: string, versao: number, hash: string) => Promise<boolean> }) {
  const [confirmando, setConfirmando] = useState<string>();
  if (!dados.projetos.length) return <Vazio>Nenhum projeto.</Vazio>;
  return (
    <ul className="lista-cartoes">
      {dados.projetos.map((p) => {
        const paraAceite = versaoParaAceite(p);
        const progresso = progressoPortal(p.etapas);
        return (
          <li key={p.id} className="cartao">
            <div className="linha-topo"><span className="numero">{p.numero}</span><span className="chip">{NOMES_STATUS_PROJETO[p.status as StatusProjeto] ?? p.status}</span></div>
            <strong>{p.titulo}</strong>
            <Progresso valor={progresso} />
            <details>
              <summary>Etapas</summary>
              <ul className="lista-simples">{p.etapas.map((e, i) => <li key={i}>{e.frente} · {e.nome} <small className="secundario">· {NOMES_STATUS_ETAPA[e.status as StatusEtapa] ?? e.status}{e.previstaFim ? ` · previsto ${dataBR(e.previstaFim)}` : ""}</small></li>)}</ul>
            </details>
            {p.documentos.length > 0 && (
              <div className="linha-botoes">
                {[...p.documentos].sort((a, b) => b.versao - a.versao).map((d) => (
                  <button key={d.versao} className="botao-link" onClick={() => baixarProposta(p, d.versao, dados.cliente.nome)}>
                    Proposta v{d.versao} (PDF){p.aceites.some((a) => a.versao === d.versao) ? " · aceita" : ""}{p.aprovadaVersao === d.versao ? " · aprovada" : ""}
                  </button>
                ))}
              </div>
            )}
            {paraAceite && (confirmando !== p.id ? (
              <button className="botao" onClick={() => setConfirmando(p.id)}>Aceitar a proposta v{paraAceite.versao}</button>
            ) : (
              <div className="caixa-acao">
                <p>Declaro que li a proposta <strong>{p.numero} versão {paraAceite.versao}</strong> (código {paraAceite.hash.slice(0, 12)}…) e aceito o escopo e a lista de itens. Os valores constam no orçamento enviado pela Elitech.</p>
                <div className="linha-botoes">
                  <button className="botao" onClick={async () => { if (await aoAceitar(p.id, paraAceite.versao, paraAceite.hash)) setConfirmando(undefined); }}>Confirmo o aceite</button>
                  <button className="botao secundario" onClick={() => setConfirmando(undefined)}>Voltar</button>
                </div>
              </div>
            ))}
          </li>
        );
      })}
    </ul>
  );
}

function Equipamentos({ dados }: { dados: DadosPortal }) {
  if (!dados.ativos.length) return <Vazio>Nenhum equipamento cadastrado.</Vazio>;
  const estado = new Map(dados.monitores.filter((m) => m.ativoId).map((m) => [m.ativoId!, m]));
  const hoje = new Date().toISOString().slice(0, 10);
  return (
    <ul className="lista-cartoes">
      {dados.ativos.map((a) => {
        const m = estado.get(a.id);
        return (
          <li key={a.id} className="cartao">
            <div className="linha-topo"><span className="numero">{a.codigo}</span>{m && <span className={`chip ${m.estado === "down" ? "alerta" : ""}`}>{NOMES_ESTADO[m.estado as EstadoMonitor]}</span>}</div>
            <strong>{TIPOS_NO[a.tipo as TipoNo]?.icone} {a.nome}</strong>
            <span className="secundario">{[a.fabricante, a.modelo].filter(Boolean).join(" ")}{a.numeroSerie ? ` · série ${a.numeroSerie}` : ""}</span>
            {a.garantiaAte && <small className={a.garantiaAte < hoje ? "alerta" : "secundario"}>Garantia {a.garantiaAte < hoje ? "vencida em" : "até"} {dataBR(a.garantiaAte)}</small>}
          </li>
        );
      })}
    </ul>
  );
}

function Chamados({ dados }: { dados: DadosPortal }) {
  if (!dados.chamados.length) return <Vazio>Nenhum chamado.</Vazio>;
  return (
    <ul className="lista-cartoes">
      {dados.chamados.map((c) => (
        <li key={c.id} className="cartao">
          <div className="linha-topo"><span className="numero">{c.numero}</span><span className="chip">{NOMES_STATUS_CHAMADO[c.status as StatusChamado] ?? c.status}</span></div>
          <strong>{c.titulo}</strong>
          <span className="secundario">Aberto {dataBR(c.abertoEm)} · prioridade {NOMES_PRIORIDADE[c.prioridade as Prioridade] ?? c.prioridade}</span>
          {c.solucao && <p className="dica"><strong>Solução:</strong> {c.solucao}</p>}
          {c.acompanhamentos.length > 0 && (
            <details><summary>Andamento</summary><ul className="linha-tempo">{[...c.acompanhamentos].reverse().map((a, i) => <li key={i} className={a.tipo}><small>{dataBR(a.quando)}</small> {a.texto}</li>)}</ul></details>
          )}
        </li>
      ))}
    </ul>
  );
}
