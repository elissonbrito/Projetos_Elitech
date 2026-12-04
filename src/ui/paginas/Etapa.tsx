import { useEffect, useRef, useState } from "react";
import type { Etapa, FotoEtapa, ItemChecklist, Projeto } from "../../domain/projeto";
import { prepararFoto } from "../../infra/foto";
import { AcaoComTexto, BotaoConfirmar, Cabecalho, Campo, ChipEtapa, ChipStatus, Vazio } from "../componentes";
import { useCarregar, useExecutar, useSessao } from "../contexto";

export function PaginaEtapa({ projetoId, etapaId }: { projetoId: string; etapaId: string }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const [avisos, setAvisos] = useState<string[]>([]);
  const projeto = useCarregar(() => servicos.projetos.obter(projetoId), [projetoId]);
  const e = projeto?.etapas.find((x) => x.id === etapaId);
  if (!projeto) return <p className="carregando">Carregando…</p>;
  if (!e) return <Vazio>Etapa não encontrada.</Vazio>;

  const concluida = e.status === "concluida" || e.status === "nao_se_aplica";
  const obrigatoriosFeitos = e.checklist.filter((c) => c.obrigatorio && c.feito).length;
  const obrigatorios = e.checklist.filter((c) => c.obrigatorio).length;

  return (
    <>
      <Cabecalho titulo={e.nome} voltar={`/projetos/${projetoId}/etapas`} />
      <section className="cartao">
        <div className="linha-topo">
          <span className="secundario">{projeto.numero} · {e.frente}</span>
          <ChipEtapa status={e.status} />
        </div>
        {e.fase === "execucao" && !["aprovado", "em_execucao"].includes(projeto.status) && !concluida && (
          <p className="dica">Etapa de execução: libera quando o cliente aprovar. Projeto: <ChipStatus status={projeto.status} /></p>
        )}
        {e.motivo && <p className="dica">{e.status === "bloqueada" ? "Bloqueada: " : "Não se aplica: "}{e.motivo}</p>}
        {avisos.map((a) => <p key={a} className="aviso-inline">Atenção: {a}</p>)}
        <p className="secundario">Obrigatórios: {obrigatoriosFeitos}/{obrigatorios}{e.exigeFoto ? ` · foto obrigatória (${e.fotos.length})` : ""}</p>
        <div className="linha-botoes">
          {(e.status === "pendente" || e.status === "bloqueada") && (
            <button className="botao" onClick={async () => {
              const r = await executar(() => servicos.etapas.iniciar(projetoId, etapaId));
              if (r) setAvisos(r.avisos);
            }}>Iniciar</button>
          )}
          {!concluida && <button className="botao" onClick={() => executar(() => servicos.etapas.concluir(projetoId, etapaId), "Etapa concluída.")}>Concluir etapa</button>}
          {concluida && <BotaoConfirmar rotulo="Reabrir etapa" confirmacao="Sim, reabrir" aoConfirmar={() => executar(() => servicos.etapas.reabrir(projetoId, etapaId))} />}
        </div>
      </section>

      <section className="cartao">
        <h2>Checklist</h2>
        <ul className="checklist">
          {e.checklist.map((c) => (
            <ItemDoChecklist key={c.id} item={c} desabilitado={concluida} aoMarcar={(feito) => executar(() => servicos.etapas.marcarItem(projetoId, etapaId, c.id, feito))} />
          ))}
        </ul>
        {!concluida && <NovoItemChecklist aoIncluir={(t) => executar(() => servicos.etapas.acrescentarItem(projetoId, etapaId, t))} />}
      </section>

      <Fotos projeto={projeto} etapa={e} />

      <section className="cartao">
        <h2>Datas e anotações</h2>
        <Datas projeto={projeto} etapa={e} />
        <Anotacoes projeto={projeto} etapa={e} />
      </section>

      {!concluida && (
        <section className="cartao linha-botoes">
          {e.status !== "bloqueada" && <AcaoComTexto rotulo="Bloquear" pergunta="O que está impedindo?" confirmar="Bloquear etapa" aoConfirmar={(m) => executar(() => servicos.etapas.bloquear(projetoId, etapaId, m))} />}
          <AcaoComTexto rotulo="Não se aplica" pergunta="Por que esta etapa não se aplica?" confirmar="Confirmar" aoConfirmar={(m) => executar(() => servicos.etapas.naoSeAplica(projetoId, etapaId, m))} />
        </section>
      )}
    </>
  );
}

/** Marca na hora (resposta imediata ao toque) e volta atrás se a gravação for recusada. */
function ItemDoChecklist(p: { item: ItemChecklist; desabilitado: boolean; aoMarcar: (feito: boolean) => Promise<unknown> }) {
  const [feito, setFeito] = useState(p.item.feito);
  useEffect(() => setFeito(p.item.feito), [p.item.feito]);
  return (
    <li>
      <label className={feito ? "feito" : ""}>
        <input
          type="checkbox"
          checked={feito}
          disabled={p.desabilitado}
          onChange={async (ev) => {
            const novo = ev.target.checked;
            setFeito(novo);
            if ((await p.aoMarcar(novo)) === undefined) setFeito(!novo);
          }}
        />
        <span>{p.item.texto}{!p.item.obrigatorio && <small> (opcional)</small>}</span>
      </label>
    </li>
  );
}

function NovoItemChecklist({ aoIncluir }: { aoIncluir: (t: string) => Promise<unknown> }) {
  const [texto, setTexto] = useState("");
  return (
    <form className="linha-campo" onSubmit={async (ev) => { ev.preventDefault(); if (texto.trim()) { await aoIncluir(texto); setTexto(""); } }}>
      <input value={texto} onChange={(ev) => setTexto(ev.target.value)} placeholder="Acrescentar item…" aria-label="Novo item do checklist" />
      <button className="botao secundario">+</button>
    </form>
  );
}

function Fotos({ projeto, etapa }: { projeto: Projeto; etapa: Etapa }) {
  const { servicos, avisar } = useSessao();
  const executar = useExecutar();
  const entrada = useRef<HTMLInputElement>(null);
  const [legenda, setLegenda] = useState("");
  const [enviando, setEnviando] = useState(false);

  return (
    <section className="cartao">
      <h2>Fotos</h2>
      <div className="grade-fotos">
        {etapa.fotos.map((f) => <Miniatura key={f.id} projeto={projeto} etapaId={etapa.id} foto={f} />)}
      </div>
      {etapa.fotos.length === 0 && <p className="secundario">Nenhuma foto.</p>}
      <Campo rotulo="Legenda da próxima foto (opcional)">
        <input value={legenda} onChange={(ev) => setLegenda(ev.target.value)} placeholder="Ex.: Entrada principal" />
      </Campo>
      <input
        ref={entrada}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        data-testid="entrada-foto"
        onChange={async (ev) => {
          const arquivo = ev.target.files?.[0];
          ev.target.value = "";
          if (!arquivo) return;
          setEnviando(true);
          try {
            const foto = await prepararFoto(arquivo);
            const ok = await executar(() => servicos.etapas.anexarFoto(projeto.id, etapa.id, { ...foto, legenda }), "Foto anexada.");
            if (ok) setLegenda("");
          } catch {
            avisar({ tipo: "erro", texto: "Não foi possível ler esta imagem. Tente tirar a foto de novo." });
          } finally {
            setEnviando(false);
          }
        }}
      />
      <button className="botao largo" disabled={enviando} onClick={() => entrada.current?.click()}>
        {enviando ? "Preparando foto…" : "📷 Tirar ou escolher foto"}
      </button>
      <p className="dica">A localização (GPS) da foto é apagada antes de salvar.</p>
    </section>
  );
}

function Miniatura({ projeto, etapaId, foto }: { projeto: Projeto; etapaId: string; foto: FotoEtapa }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    let endereco: string | undefined;
    servicos.etapas.lerFoto(projeto, etapaId, foto.id).then((bytes) => {
      if (!bytes) return;
      endereco = URL.createObjectURL(new Blob([bytes as BlobPart], { type: foto.tipoMime }));
      setUrl(endereco);
    });
    return () => {
      if (endereco) URL.revokeObjectURL(endereco);
    };
  }, [servicos, projeto, etapaId, foto.id, foto.tipoMime]);
  return (
    <figure className="miniatura">
      {url ? <img src={url} alt={foto.legenda || "Foto da etapa"} /> : <div className="sem-imagem">foto</div>}
      <figcaption>
        {foto.legenda || "Sem legenda"}
        {!foto.enviada && <small> · no aparelho</small>}
      </figcaption>
      <BotaoConfirmar rotulo="Remover" classe="botao-link" confirmacao="Remover foto" aoConfirmar={() => executar(() => servicos.etapas.removerFoto(projeto.id, etapaId, foto.id))} />
    </figure>
  );
}

function Datas({ projeto, etapa }: { projeto: Projeto; etapa: Etapa }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const [inicio, setInicio] = useState(etapa.previstaInicio ?? "");
  const [fim, setFim] = useState(etapa.previstaFim ?? "");
  const mudou = inicio !== (etapa.previstaInicio ?? "") || fim !== (etapa.previstaFim ?? "");
  return (
    <>
      <div className="grade-2">
        <Campo rotulo="Início previsto"><input type="date" value={inicio} onChange={(ev) => setInicio(ev.target.value)} /></Campo>
        <Campo rotulo="Fim previsto"><input type="date" value={fim} onChange={(ev) => setFim(ev.target.value)} /></Campo>
      </div>
      {mudou && <button className="botao secundario" onClick={() => executar(() => servicos.etapas.definirPrevisao(projeto.id, etapa.id, inicio, fim), "Datas salvas.")}>Salvar datas</button>}
    </>
  );
}

function Anotacoes({ projeto, etapa }: { projeto: Projeto; etapa: Etapa }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const [texto, setTexto] = useState(etapa.observacoes);
  return (
    <>
      <Campo rotulo="Anotações" dica="Não escreva senhas aqui: elas vão para o cofre (fase 6).">
        <textarea rows={3} value={texto} onChange={(ev) => setTexto(ev.target.value)} />
      </Campo>
      {texto !== etapa.observacoes && <button className="botao secundario" onClick={() => executar(() => servicos.etapas.anotar(projeto.id, etapa.id, texto), "Anotação salva.")}>Salvar anotação</button>}
    </>
  );
}
