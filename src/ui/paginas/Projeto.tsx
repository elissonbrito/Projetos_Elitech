import { useState } from "react";
import { TIPOS_NO } from "../../domain/diagrama";
import { buscarNoCatalogo, descricaoDoItem, NOMES_CONFIANCA, type ItemCatalogo } from "../../domain/catalogo";
import { CATALOGO_SUGERIDO } from "../../data/catalogoSugerido";
import { TIPOS_LOCAL } from "../../domain/local";
import { etapaAtrasada, NOMES_TIPO_ITEM, type Projeto, type TipoItem } from "../../domain/projeto";
import { baixarArquivo, bytesParaDataUrl } from "../../infra/foto";
import simbolo from "../../assets/simbolo-elitech.png";
import { AcaoComTexto, BotaoConfirmar, Cabecalho, Campo, ChipEtapa, ChipStatus, dataBR, Progresso, Vazio } from "../componentes";
import { useCarregar, useExecutar, useSessao } from "../contexto";

const ABAS = [
  { id: "etapas", rotulo: "Etapas" },
  { id: "itens", rotulo: "Itens" },
  { id: "documentos", rotulo: "Documentos" },
  { id: "dados", rotulo: "Dados" },
];

export function PaginaProjeto({ id, aba = "etapas" }: { id: string; aba?: string }) {
  const { servicos } = useSessao();
  const dados = useCarregar(async () => {
    const projeto = await servicos.projetos.obter(id);
    const [cliente, local] = await Promise.all([servicos.clientes.obter(projeto.clienteId), servicos.locais.obter(projeto.localId)]);
    return { projeto, cliente, local };
  }, [id]);
  if (!dados) return <p className="carregando">Carregando…</p>;
  const { projeto: p, cliente, local } = dados;
  const r = servicos.projetos.resumo(p);

  return (
    <>
      <Cabecalho titulo={p.titulo} voltar="/" />
      <section className="cartao resumo-projeto">
        <div className="linha-topo">
          <span className="numero">{p.numero}</span>
          <ChipStatus status={p.status} />
        </div>
        <span className="secundario">{cliente.nome} · {local.nome} ({TIPOS_LOCAL[local.tipo]})</span>
        <Progresso valor={r.progresso} />
        <div className="linha-rodape">
          <span>{r.progresso}% concluído</span>
          {r.atrasadas > 0 && <span className="alerta">{r.atrasadas} atrasada(s)</span>}
          {p.motivoStatus && <span>Motivo: {p.motivoStatus}</span>}
        </div>
        <ProximoPasso projeto={p} />
      </section>
      <nav className="abas" role="tablist">
        {ABAS.map((a) => (
          <a key={a.id} role="tab" aria-selected={a.id === aba} className={a.id === aba ? "ativo" : ""} href={`#/projetos/${id}/${a.id}`}>
            {a.rotulo}
          </a>
        ))}
      </nav>
      {aba === "etapas" && <AbaEtapas projeto={p} />}
      {aba === "itens" && <AbaItens projeto={p} />}
      {aba === "documentos" && <AbaDocumentos projeto={p} nomeCliente={cliente.nome} nomeLocal={local.nome} tipoLocal={TIPOS_LOCAL[local.tipo]} />}
      {aba === "dados" && <AbaDados projeto={p} />}
    </>
  );
}

function ProximoPasso({ projeto: p }: { projeto: Projeto }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const [referencia, setReferencia] = useState("");
  const [versao, setVersao] = useState(0);
  const ultima = p.documentos.at(-1)?.versao ?? 0;

  switch (p.status) {
    case "levantamento":
      return <p className="dica">Faça a visita, liste os itens e gere o <a href={`#/projetos/${p.id}/documentos`}>documento para orçamento</a>.</p>;
    case "aguardando_aprovacao":
      return (
        <div className="caixa-acao">
          <p className="dica">Quando o cliente aprovar o orçamento, registre aqui.</p>
          <Campo rotulo="Número do orçamento aprovado">
            <input value={referencia} onChange={(e) => setReferencia(e.target.value)} placeholder="Ex.: ORC-2026-0042" />
          </Campo>
          <Campo rotulo="Versão do documento usada">
            <select value={versao || ultima} onChange={(e) => setVersao(Number(e.target.value))}>
              {p.documentos.map((d) => <option key={d.versao} value={d.versao}>Versão {d.versao} · {dataBR(d.emitidoEm)}</option>)}
            </select>
          </Campo>
          <div className="linha-botoes">
            <AcaoComTexto rotulo="Cliente recusou" pergunta="Motivo (opcional)" confirmar="Registrar recusa" aoConfirmar={(m) => executar(() => servicos.projetos.registrarRecusa(p.id, m))} />
            <button className="botao" onClick={() => executar(() => servicos.projetos.registrarAprovacao(p.id, { referenciaOrcamento: referencia, versaoDocumento: versao || ultima }), "Aprovação registrada.")}>
              Registrar aprovação
            </button>
          </div>
        </div>
      );
    case "aprovado":
      return <button className="botao largo" onClick={() => executar(() => servicos.projetos.iniciarExecucao(p.id), "Execução iniciada.")}>Iniciar execução</button>;
    case "em_execucao":
      return (
        <div className="linha-botoes">
          <AcaoComTexto rotulo="Pausar" pergunta="Por que pausar?" confirmar="Pausar" aoConfirmar={(m) => executar(() => servicos.projetos.pausar(p.id, m))} />
          <button className="botao" onClick={() => executar(() => servicos.projetos.concluir(p.id), "Projeto concluído!")}>Concluir projeto</button>
        </div>
      );
    case "pausado":
      return <button className="botao largo" onClick={() => executar(() => servicos.projetos.retomar(p.id))}>Retomar</button>;
    default:
      return <BotaoConfirmar rotulo="Reabrir projeto" confirmacao="Sim, reabrir" aoConfirmar={() => executar(() => servicos.projetos.reabrir(p.id), "Projeto reaberto.")} />;
  }
}

function AbaEtapas({ projeto: p }: { projeto: Projeto }) {
  const agora = new Date();
  return (
    <>
      {[...new Set(p.etapas.map((e) => e.frente))].map((frente) => (
        <section key={frente}>
          <h2 className="titulo-secao">{frente}</h2>
          <ul className="lista-etapas">
            {p.etapas.filter((e) => e.frente === frente).map((e) => {
              const feitos = e.checklist.filter((c) => c.feito).length;
              return (
                <li key={e.id}>
                  <a className={`cartao cartao-etapa fase-${e.fase}`} href={`#/projetos/${p.id}/etapas/${e.id}`}>
                    <span className="ordem">{e.ordem}</span>
                    <span className="corpo">
                      <strong>{e.nome}</strong>
                      <small>
                        {feitos}/{e.checklist.length} itens · {e.fotos.length} foto(s)
                        {e.fase === "levantamento" ? " · antes do orçamento" : ""}
                        {e.previstaFim ? ` · até ${dataBR(e.previstaFim)}` : ""}
                      </small>
                    </span>
                    {etapaAtrasada(e, agora) ? <span className="chip alerta">Atrasada</span> : <ChipEtapa status={e.status} />}
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </>
  );
}

const UNIDADES = ["un", "m", "h", "vb", "par", "cx", "kit"];

function AbaItens({ projeto: p }: { projeto: Projeto }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const vazio = { tipo: "equipamento" as TipoItem, descricao: "", fabricante: "", codigo: "", quantidade: "1", unidade: "un" };
  const [novo, setNovo] = useState(vazio);
  const [busca, setBusca] = useState("");
  const editavel = ["levantamento", "aguardando_aprovacao", "recusado"].includes(p.status);
  const importados = useCarregar(() => servicos.catalogo.listar(), []);
  const achados = busca.trim().length >= 2 ? buscarNoCatalogo([...(importados ?? []), ...CATALOGO_SUGERIDO], busca).slice(0, 6) : [];
  const usar = (i: ItemCatalogo) => {
    setNovo({ ...novo, tipo: i.tipoItem, unidade: i.unidade, descricao: descricaoDoItem(i), fabricante: i.fabricante, codigo: i.codigo || i.modelo });
    setBusca("");
  };

  return (
    <>
      {!editavel && <p className="dica">Itens travados: o cliente já aprovou com base nesta lista.</p>}
      <div className="linha-botoes">
        <a className="botao secundario" href={`#/plantas/${p.id}`}>▦ Planta</a>
        <a className="botao secundario" href={`#/diagrama/${p.id}`}>⇄ Diagrama</a>
        <a className="botao secundario" href={`#/racks/${p.id}`}>▥ Rack</a>
        <a className="botao secundario" href={`#/calculadoras/${p.id}`}>∑ Calculadoras</a>
        <a className="botao secundario" href={`#/ativos/projeto/${p.id}`}>▣ Ativos</a>
      </div>
      {p.itens.length === 0 && <Vazio>Nenhum item ainda. Liste o que o projeto precisa (sem preço).</Vazio>}
      {(Object.keys(NOMES_TIPO_ITEM) as TipoItem[]).map((tipo) => {
        const itens = p.itens.filter((i) => i.tipo === tipo);
        if (itens.length === 0) return null;
        return (
          <section key={tipo}>
            <h2 className="titulo-secao">{NOMES_TIPO_ITEM[tipo]}</h2>
            <ul className="lista-itens">
              {itens.map((i) => (
                <li key={i.id} className="cartao item">
                  <div className="corpo">
                    <strong>{i.descricao}</strong>
                    <small>{[i.fabricante, i.codigo].filter(Boolean).join(" · ")}{i.origem !== "manual" ? ` · gerado por ${i.origem}` : ""}</small>
                  </div>
                  <input
                    className="quantidade"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="any"
                    aria-label={`Quantidade de ${i.descricao}`}
                    defaultValue={i.quantidade}
                    disabled={!editavel}
                    onBlur={(e) => Number(e.target.value) !== i.quantidade && executar(() => servicos.projetos.editarItem(p.id, i.id, { quantidade: Number(e.target.value) }))}
                  />
                  <span className="unidade">{i.unidade}</span>
                  {editavel && <button className="botao-icone" aria-label={`Remover ${i.descricao}`} onClick={() => executar(() => servicos.projetos.removerItem(p.id, i.id))}>✕</button>}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {editavel && (
        <section className="cartao">
          <h2>Incluir item</h2>
          <Campo rotulo="Buscar no catálogo sugerido">
            <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Ex.: câmera dome, switch poe, alarme" />
          </Campo>
          {achados.length > 0 && (
            <ul className="lista-catalogo" aria-label="Sugestões do catálogo">
              {achados.map((i) => (
                <li key={i.id}>
                  <button className="cartao item-catalogo" onClick={() => usar(i)}>
                    <strong>{i.fabricante} {i.modelo}</strong>
                    <small>{i.especificacoes}</small>
                    <small className="dica">{i.quandoUsar} · {NOMES_CONFIANCA[i.confianca]}</small>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {busca.trim().length >= 2 && achados.length === 0 && <p className="dica">Nada no catálogo. Preencha à mão.</p>}
          <p className="dica">Catálogo é sugestão: confira estoque e preço no distribuidor.</p>
          <div className="grade-2">
            <Campo rotulo="Tipo">
              <select value={novo.tipo} onChange={(e) => setNovo({ ...novo, tipo: e.target.value as TipoItem })}>
                {Object.entries(NOMES_TIPO_ITEM).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Campo>
            <Campo rotulo="Unidade">
              <select value={novo.unidade} onChange={(e) => setNovo({ ...novo, unidade: e.target.value })}>
                {UNIDADES.map((u) => <option key={u}>{u}</option>)}
              </select>
            </Campo>
          </div>
          <Campo rotulo="Descrição"><input value={novo.descricao} onChange={(e) => setNovo({ ...novo, descricao: e.target.value })} placeholder="Ex.: Câmera IP bullet 2MP" /></Campo>
          <div className="grade-2">
            <Campo rotulo="Fabricante"><input value={novo.fabricante} onChange={(e) => setNovo({ ...novo, fabricante: e.target.value })} /></Campo>
            <Campo rotulo="Código/modelo"><input value={novo.codigo} onChange={(e) => setNovo({ ...novo, codigo: e.target.value })} /></Campo>
          </div>
          <Campo rotulo="Quantidade"><input type="number" inputMode="decimal" min="0" step="any" value={novo.quantidade} onChange={(e) => setNovo({ ...novo, quantidade: e.target.value })} /></Campo>
          <button className="botao largo" onClick={async () => {
            const ok = await executar(() => servicos.projetos.incluirItem(p.id, { ...novo, quantidade: Number(novo.quantidade.replace(",", ".")) }), "Item incluído.");
            if (ok) setNovo({ ...vazio, tipo: novo.tipo, unidade: novo.unidade });
          }}>Incluir</button>
        </section>
      )}
    </>
  );
}

async function dataUrlDoLogo(): Promise<string> {
  const bytes = new Uint8Array(await (await fetch(simbolo)).arrayBuffer());
  return bytesParaDataUrl(bytes, "image/png");
}

function AbaDocumentos(p: { projeto: Projeto; nomeCliente: string; nomeLocal: string; tipoLocal: string }) {
  const { servicos, avisar } = useSessao();
  const executar = useExecutar();
  const [escopo, setEscopo] = useState(p.projeto.escopo);
  const [responsavel, setResponsavel] = useState(p.projeto.responsavelTecnico ?? "");
  const projeto = p.projeto;
  const editavel = ["levantamento", "aguardando_aprovacao", "recusado"].includes(projeto.status);
  const aceites = useCarregar(() => servicos.portal.aceites(projeto.id).catch(() => []), [projeto.id]);

  const baixarPdf = async (versao: number) => {
    try {
      const fotos: { legenda: string; dataUrl: string }[] = [];
      for (const e of projeto.etapas.filter((x) => x.fase === "levantamento")) {
        for (const f of e.fotos) {
          const bytes = await servicos.etapas.lerFoto(projeto, e.id, f.id);
          if (bytes) fotos.push({ legenda: f.legenda, dataUrl: await bytesParaDataUrl(bytes, f.tipoMime) });
        }
      }
      const { gerarPropostaPdf } = await import("../../pdf/propostaPdf");
      const pdf = gerarPropostaPdf({ projeto, versao, nomeCliente: p.nomeCliente, nomeLocal: p.nomeLocal, tipoLocal: p.tipoLocal, fotos, logo: await dataUrlDoLogo() });
      baixarArquivo(`proposta-${projeto.numero}-v${versao}.pdf`, pdf, "application/pdf");
    } catch (e) {
      console.error(e);
      avisar({ tipo: "erro", texto: "Não foi possível gerar o PDF." });
    }
  };

  return (
    <>
      <section className="cartao">
        <h2>Escopo</h2>
        <Campo rotulo="O que será entregue" dica="Vai para a proposta técnica e para a lista do orçamento.">
          <textarea rows={4} value={escopo} disabled={!editavel} onChange={(e) => setEscopo(e.target.value)} />
        </Campo>
        {editavel && escopo !== projeto.escopo && (
          <button className="botao secundario" onClick={() => executar(() => servicos.projetos.definirEscopo(projeto.id, escopo), "Escopo salvo.")}>Salvar escopo</button>
        )}
        <Campo rotulo="Responsável técnico (opcional)" dica="Nome e registro CREA/CFT. Sai na proposta a partir da próxima versão.">
          <input value={responsavel} maxLength={120} disabled={!editavel} onChange={(e) => setResponsavel(e.target.value)} />
        </Campo>
        {editavel && responsavel.trim() !== (projeto.responsavelTecnico ?? "") && (
          <button className="botao secundario" onClick={() => executar(() => servicos.projetos.definirResponsavelTecnico(projeto.id, responsavel), "Responsável técnico salvo.")}>
            Salvar responsável técnico
          </button>
        )}
      </section>
      {editavel && (
        <button className="botao largo" onClick={() => executar(() => servicos.projetos.emitirDocumento(projeto.id), "Documento gerado. Agora monte o orçamento a partir dele.")}>
          Gerar documento para orçamento {projeto.documentos.length ? `(versão ${projeto.documentos.length + 1})` : ""}
        </button>
      )}
      {["em_execucao", "concluido"].includes(projeto.status) && <AsBuilt projeto={projeto} />}
      {projeto.documentos.length === 0 && <Vazio>Nenhuma versão emitida ainda.</Vazio>}
      <ul className="lista-cartoes">
        {[...projeto.documentos].reverse().map((d) => (
          <li key={d.versao} className="cartao">
            <div className="linha-topo">
              <strong>Versão {d.versao}</strong>
              <span className="secundario">{dataBR(d.emitidoEm)} · {d.itens.length} itens</span>
            </div>
            {projeto.aprovacao?.versaoDocumento === d.versao && <p className="dica">Aprovada · orçamento {projeto.aprovacao.referenciaOrcamento}</p>}
            {(aceites ?? []).filter((a) => a.versao === d.versao).map((a) => (
              <p key={a.email} className="dica">Aceita pelo cliente no portal em {new Date(a.quando).toLocaleString("pt-BR")} ({a.email}){a.hash !== d.hash ? " · ATENÇÃO: código diferente" : ""}</p>
            ))}
            <small className="hash" title="Código de integridade (SHA-256)">{d.hash.slice(0, 16)}…</small>
            <div className="linha-botoes">
              <button className="botao" onClick={() => baixarPdf(d.versao)}>Proposta (PDF)</button>
              <button className="botao secundario" onClick={async () => baixarArquivo(`lista-${projeto.numero}-v${d.versao}.csv`, await servicos.exportacoes.listaCsv(projeto.id, d.versao), "text/csv;charset=utf-8")}>Lista (CSV)</button>
              <button className="botao secundario" onClick={async () => baixarArquivo(`lista-${projeto.numero}-v${d.versao}.json`, await servicos.exportacoes.listaJson(projeto.id, d.versao), "application/json")}>Lista (JSON)</button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

/** As-built: equipamentos, ligações, plantas com pontos, fotos da execução e (opcional) senhas do cofre. */
function AsBuilt({ projeto }: { projeto: Projeto }) {
  const { servicos, avisar } = useSessao();
  const executar = useExecutar();
  const [comSenhas, setComSenhas] = useState(false);
  const [gerando, setGerando] = useState(false);
  const gerar = async () => {
    const dados = await executar(() => servicos.asBuilt.dados(projeto.id, { incluirSenhas: comSenhas }));
    if (!dados) return;
    setGerando(true);
    try {
      const { plantaComPontos, jpegDataUrl } = await import("../../infra/planta");
      const plantas = [];
      for (const pl of projeto.plantas ?? []) {
        const bytes = await servicos.plantas.ler(projeto, pl.id);
        if (!bytes) continue;
        const png = await plantaComPontos(bytes, pl.tipoMime, pl.pontos.map((x) => ({ ...x, cor: TIPOS_NO[x.tipo].cor, icone: TIPOS_NO[x.tipo].icone })));
        plantas.push({ nome: pl.nome, ...(await jpegDataUrl(png)) });
      }
      const fotos: { legenda: string; dataUrl: string }[] = [];
      for (const e of projeto.etapas.filter((x) => x.fase === "execucao")) {
        for (const f of e.fotos) {
          if (fotos.length >= 12) break;
          const bytes = await servicos.etapas.lerFoto(projeto, e.id, f.id);
          if (bytes) fotos.push({ legenda: f.legenda || e.nome, dataUrl: await bytesParaDataUrl(bytes, f.tipoMime) });
        }
      }
      const { gerarAsBuiltPdf } = await import("../../pdf/asBuiltPdf");
      const pdf = gerarAsBuiltPdf({ ...dados, plantas, fotos, logo: await dataUrlDoLogo() });
      baixarArquivo(`as-built-${projeto.numero}${comSenhas ? "-CONFIDENCIAL" : ""}.pdf`, pdf, "application/pdf");
    } catch (e) {
      console.error(e);
      avisar({ tipo: "erro", texto: "Não foi possível gerar o as-built." });
    } finally {
      setGerando(false);
    }
  };
  return (
    <section className="cartao">
      <h2>As-built (entrega)</h2>
      <p className="secundario">Equipamentos, ligações, plantas com os pontos, fotos da execução e termo de entrega.</p>
      <label className="linha-check"><input type="checkbox" checked={comSenhas} onChange={(e) => setComSenhas(e.target.checked)} /> Incluir as senhas do cofre (precisa estar aberto)</label>
      {comSenhas && <p className="aviso-inline">O PDF sai com as senhas em claro. Entregue só ao responsável e não mande por mensagem.</p>}
      <button className="botao" disabled={gerando} onClick={gerar}>{gerando ? "Gerando…" : "Gerar as-built (PDF)"}</button>
      {comSenhas && <a className="botao-link" href={`#/cofre/${projeto.clienteId}`}>Abrir o cofre</a>}
    </section>
  );
}

function AbaDados({ projeto: p }: { projeto: Projeto }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const [titulo, setTitulo] = useState(p.titulo);
  const [inicio, setInicio] = useState(p.previsaoInicio ?? "");
  const [entrega, setEntrega] = useState(p.previsaoEntrega ?? "");
  const exportar = async (nome: string, gerar: () => Promise<string>, tipo: string) => baixarArquivo(nome, await gerar(), tipo);

  return (
    <>
      <section className="cartao">
        <Campo rotulo="Título"><input value={titulo} onChange={(e) => setTitulo(e.target.value)} /></Campo>
        <div className="grade-2">
          <Campo rotulo="Início previsto"><input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></Campo>
          <Campo rotulo="Entrega prevista"><input type="date" value={entrega} onChange={(e) => setEntrega(e.target.value)} /></Campo>
        </div>
        <button className="botao" onClick={async () => {
          if (titulo !== p.titulo) await executar(() => servicos.projetos.renomear(p.id, titulo));
          await executar(() => servicos.projetos.definirPrevisao(p.id, inicio, entrega), "Dados salvos.");
        }}>Salvar</button>
      </section>
      <section className="cartao">
        <h2>Exportar</h2>
        <div className="linha-botoes coluna">
          <button className="botao secundario" onClick={() => exportar(`cronograma-${p.numero}.csv`, () => servicos.exportacoes.cronogramaCsv(p.id), "text/csv;charset=utf-8")}>Cronograma (GanttProject, CSV)</button>
          <button className="botao secundario" onClick={() => exportar(`agenda-${p.numero}.ics`, () => servicos.exportacoes.agendaIcs(p.id), "text/calendar")}>Agenda do celular (.ics)</button>
          <button className="botao secundario" onClick={() => exportar(`checklist-${p.numero}.md`, () => servicos.exportacoes.checklistMarkdown(p.id), "text/markdown")}>Checklist (texto)</button>
        </div>
        <p className="dica">Datas das etapas são definidas em cada etapa.</p>
      </section>
      {!["concluido", "cancelado"].includes(p.status) && (
        <section className="cartao">
          <AcaoComTexto rotulo="Cancelar projeto" classe="botao perigo" pergunta="Motivo do cancelamento" confirmar="Cancelar projeto" aoConfirmar={(m) => executar(() => servicos.projetos.cancelar(p.id, m), "Projeto cancelado.")} />
        </section>
      )}
    </>
  );
}
