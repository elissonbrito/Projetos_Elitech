import { useEffect, useRef, useState, type MouseEvent } from "react";
import { TIPOS_NO, type TipoNo } from "../../domain/diagrama";
import { contagem, type Coordenada, type Planta } from "../../domain/planta";
import type { Projeto } from "../../domain/projeto";
import { baixarArquivo } from "../../infra/foto";
import { plantaComPontos, prepararPlanta } from "../../infra/planta";
import { BotaoConfirmar, Cabecalho, Campo, Vazio } from "../componentes";
import { ErroDeDominio } from "../../domain/erros";
import { ir, useCarregar, useExecutar, useSessao } from "../contexto";

/** Lista de plantas do projeto + envio de uma nova (foto, imagem ou PDF). */
export function PaginaPlantas({ projetoId, plantaId }: { projetoId: string; plantaId?: string }) {
  const { servicos, avisar } = useSessao();
  const executar = useExecutar();
  const projeto = useCarregar(() => servicos.projetos.obter(projetoId), [projetoId]);
  const entrada = useRef<HTMLInputElement>(null);
  const [nome, setNome] = useState("");
  const [preparando, setPreparando] = useState(false);
  if (!projeto) return <p className="carregando">Carregando…</p>;
  const pl = plantaId ? projeto.plantas?.find((x) => x.id === plantaId) : undefined;
  if (plantaId && pl) return <EditorPlanta projeto={projeto} planta={pl} />;

  return (
    <>
      <Cabecalho titulo="Plantas" voltar={`/projetos/${projetoId}/itens`} />
      <p className="secundario">{projeto.numero} · {projeto.titulo}</p>
      {(projeto.plantas ?? []).length === 0 && <Vazio>Nenhuma planta ainda.</Vazio>}
      <ul className="lista-cartoes">
        {(projeto.plantas ?? []).map((x) => (
          <li key={x.id}>
            <a className="cartao" href={`#/plantas/${projetoId}/${x.id}`}>
              <strong>{x.nome}</strong>
              <span className="secundario">{x.pontos.length} ponto(s) · {x.metrosPorPixel ? "com escala" : "sem escala"}{x.enviada ? "" : " · no aparelho"}</span>
            </a>
          </li>
        ))}
      </ul>
      <section className="cartao">
        <h2>Nova planta</h2>
        <Campo rotulo="Nome (andar, setor…)"><input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Térreo" /></Campo>
        <input ref={entrada} type="file" accept="image/*,application/pdf,.dxf" hidden data-testid="entrada-planta" onChange={async (e) => {
          const arquivo = e.target.files?.[0];
          e.target.value = "";
          if (!arquivo) return;
          setPreparando(true);
          try {
            const img = await prepararPlanta(arquivo);
            const p = await executar(() => servicos.plantas.adicionar(projetoId, { nome: nome || arquivo.name.replace(/\.[^.]+$/, ""), ...img }),
              img.metrosPorPixel ? "Planta adicionada com a escala do desenho." : "Planta adicionada.");
            if (p) ir(`/plantas/${projetoId}/${p.plantas!.at(-1)!.id}`);
          } catch (erro) {
            avisar({ tipo: "erro", texto: erro instanceof ErroDeDominio ? erro.message : "Não foi possível ler este arquivo. Use foto, imagem (JPG/PNG), PDF ou DXF." });
          } finally {
            setPreparando(false);
          }
        }} />
        <button className="botao largo" disabled={preparando} onClick={() => entrada.current?.click()}>{preparando ? "Preparando…" : "Escolher foto, imagem, PDF ou DXF"}</button>
        <p className="dica">Do PDF entra a 1ª página. Dá para fotografar a planta em papel. A imagem é regravada sem localização (GPS).</p>
        <p className="dica">DXF (LibreCAD, AutoCAD): salve em texto (ASCII). Se o desenho tiver unidade (mm, cm ou m), a escala já entra pronta; senão, calibre com uma medida conhecida.</p>
      </section>
    </>
  );
}

type Modo = "ver" | "marcar" | "calibrar";

function EditorPlanta({ projeto, planta }: { projeto: Projeto; planta: Planta }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const [url, setUrl] = useState<string>();
  const [modo, setModo] = useState<Modo>("ver");
  const [tipo, setTipo] = useState<TipoNo>("camera");
  const [zoom, setZoom] = useState(1);
  const [selecionado, setSelecionado] = useState<string>();
  const [calib, setCalib] = useState<Coordenada[]>([]);
  const [metros, setMetros] = useState("");
  const [ate, setAte] = useState("");
  const [dist, setDist] = useState<number>();
  const pid = projeto.id;
  const org = projeto.organizacaoId;

  useEffect(() => {
    let endereco: string | undefined;
    // Depende só da planta (não do projeto inteiro): marcar um ponto não recarrega nem faz a imagem piscar.
    servicos.plantas.ler({ id: pid, organizacaoId: org } as Projeto, planta.id).then((b) => {
      if (!b) return;
      endereco = URL.createObjectURL(new Blob([b as BlobPart], { type: planta.tipoMime }));
      setUrl(endereco);
    });
    return () => { if (endereco) URL.revokeObjectURL(endereco); };
  }, [servicos, pid, org, planta.id, planta.tipoMime]);

  const ponto = planta.pontos.find((p) => p.id === selecionado);
  // Tecla Delete apaga o ponto selecionado (fora de campos de texto, onde Delete apaga letras).
  useEffect(() => {
    if (!selecionado) return;
    const aoTeclar = (e: KeyboardEvent) => {
      const alvo = e.target as HTMLElement;
      if (e.key !== "Delete" || alvo.closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      const id = selecionado;
      setSelecionado(undefined);
      void executar(() => servicos.plantas.removerPonto(pid, planta.id, id), "Ponto apagado.");
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [selecionado, executar, servicos, pid, planta.id]);
  const toque = async (e: MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const c = { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) };
    if (modo === "marcar") {
      await executar(() => servicos.plantas.marcarPonto(pid, planta.id, { tipo, rotulo: "", ...c }));
    } else if (modo === "calibrar") setCalib((x) => (x.length >= 2 ? [c] : [...x, c]));
    else if (ponto) await executar(() => servicos.plantas.alterarPonto(pid, planta.id, ponto.id, c));
  };

  const legenda = Object.entries(contagem(planta)) as [TipoNo, number][];
  return (
    <>
      <Cabecalho titulo={planta.nome} voltar={`/plantas/${pid}`} />
      <div className="segmentado tres" role="radiogroup" aria-label="Modo">
        {(["ver", "marcar", "calibrar"] as Modo[]).map((m) => (
          <button key={m} type="button" role="radio" aria-checked={modo === m} className={modo === m ? "ativo" : ""} onClick={() => { setModo(m); setCalib([]); }}>
            {{ ver: "Mover/editar", marcar: "Marcar ponto", calibrar: "Escala" }[m]}
          </button>
        ))}
      </div>
      {modo === "marcar" && (
        <>
          <Campo rotulo="Tipo do ponto" dica="Toque na planta para marcar.">
            <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoNo)}>
              {Object.entries(TIPOS_NO).map(([k, v]) => <option key={k} value={k}>{v.icone} {v.nome}</option>)}
            </select>
          </Campo>
          {planta.pontos.length > 0 && (
            <button className="botao-link" onClick={() => executar(() => servicos.plantas.removerPonto(pid, planta.id, planta.pontos[planta.pontos.length - 1].id), "Último ponto desfeito.")}>
              ↶ Desfazer último ponto ({planta.pontos[planta.pontos.length - 1].rotulo})
            </button>
          )}
        </>
      )}
      {modo === "calibrar" && (
        <div className="dica">
          Toque nas duas pontas de uma medida conhecida (uma parede inteira, por exemplo) e informe os metros.
          {calib.length === 2 && (
            <div className="linha-campo">
              <input inputMode="decimal" aria-label="Metros reais" placeholder="metros" value={metros} onChange={(e) => setMetros(e.target.value)} />
              <button className="botao" onClick={async () => {
                const ok = await executar(() => servicos.plantas.calibrar(pid, planta.id, calib[0], calib[1], Number(metros.replace(",", "."))), "Escala definida.");
                if (ok) { setCalib([]); setModo("ver"); }
              }}>Salvar escala</button>
            </div>
          )}
        </div>
      )}
      {modo === "ver" && <p className="dica">{ponto ? "Toque na planta para mover o ponto selecionado. Para apagar, tecla Delete ou o botão abaixo da planta." : "Toque num ponto para editar, mover ou apagar."}</p>}

      <div className="area-planta">
        <div className="planta-zoom" style={{ width: `${zoom * 100}%` }} onClick={toque} data-testid="planta">
          {url ? <img src={url} alt={`Planta ${planta.nome}`} draggable={false} /> : <div className="sem-imagem">planta</div>}
          {planta.pontos.map((p) => (
            <button key={p.id} type="button" className={`ponto ${p.id === selecionado ? "selecionado" : ""}`} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, background: TIPOS_NO[p.tipo].cor }}
              aria-label={p.rotulo} title={p.rotulo}
              onClick={(e) => { e.stopPropagation(); setSelecionado(p.id === selecionado ? undefined : p.id); setModo("ver"); setDist(undefined); }}>
              {TIPOS_NO[p.tipo].icone}
            </button>
          ))}
          {calib.map((c, i) => <span key={i} className="marca-escala" style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%` }} />)}
        </div>
      </div>
      <div className="linha-botoes">
        <button className="botao secundario" onClick={() => setZoom((z) => Math.max(1, z - 0.5))} aria-label="Diminuir">−</button>
        <button className="botao secundario" onClick={() => setZoom((z) => Math.min(4, z + 0.5))} aria-label="Aumentar">+</button>
        <span className="secundario">{planta.metrosPorPixel ? "Escala definida" : "Sem escala (defina para medir)"}</span>
      </div>

      {ponto && (
        <section className="cartao">
          <h2>{TIPOS_NO[ponto.tipo].nome}</h2>
          <Campo rotulo="Nome"><input defaultValue={ponto.rotulo} key={ponto.id} onBlur={(e) => e.target.value !== ponto.rotulo && executar(() => servicos.plantas.alterarPonto(pid, planta.id, ponto.id, { rotulo: e.target.value }))} /></Campo>
          {planta.pontos.length > 1 && (
            <div className="linha-campo">
              <select aria-label="Distância até" value={ate} onChange={(e) => { setAte(e.target.value); setDist(undefined); }}>
                <option value="">Distância até…</option>
                {planta.pontos.filter((p) => p.id !== ponto.id).map((p) => <option key={p.id} value={p.id}>{p.rotulo}</option>)}
              </select>
              <button className="botao secundario" disabled={!ate} onClick={async () => { const d = await executar(() => servicos.plantas.distancia(pid, planta.id, ponto.id, ate)); if (d !== undefined) setDist(d); }}>Medir</button>
            </div>
          )}
          {dist !== undefined && <p><b>{dist.toLocaleString("pt-BR")} m</b> em linha reta <small>(o cabo costuma passar por um caminho mais longo)</small></p>}
          <BotaoConfirmar rotulo="Apagar este ponto" classe="botao perigo" confirmacao="Apagar" aoConfirmar={async () => { await executar(() => servicos.plantas.removerPonto(pid, planta.id, ponto.id)); setSelecionado(undefined); }} />
        </section>
      )}

      <section className="cartao">
        <h2>Pontos</h2>
        {legenda.length === 0 ? <p className="secundario">Nenhum ponto marcado.</p> : (
          <>
            <ul className="lista-simples">{legenda.map(([t, n]) => <li key={t}><span style={{ color: TIPOS_NO[t].cor }}>{TIPOS_NO[t].icone}</span> {TIPOS_NO[t].nome}: <b>{n}</b></li>)}</ul>
            <details>
              <summary>Ver e apagar pontos ({planta.pontos.length})</summary>
              <ul className="lista-simples">
                {planta.pontos.map((p) => (
                  <li key={p.id}>
                    <span style={{ color: TIPOS_NO[p.tipo].cor }}>{TIPOS_NO[p.tipo].icone}</span>{" "}
                    <button className="botao-link" onClick={() => { setSelecionado(p.id); setModo("ver"); }}>{p.rotulo}</button>{" "}
                    <button className="botao-link perigo-texto" aria-label={`Apagar ${p.rotulo}`} onClick={async () => { await executar(() => servicos.plantas.removerPonto(pid, planta.id, p.id), `${p.rotulo} apagado.`); if (selecionado === p.id) setSelecionado(undefined); }}>✕ apagar</button>
                  </li>
                ))}
              </ul>
            </details>
          </>
        )}
        <div className="linha-botoes coluna">
          <button className="botao secundario" disabled={!planta.pontos.length} onClick={() => executar(() => servicos.plantas.levarAoDiagrama(pid, planta.id), "Pontos levados para o diagrama.")}>Levar pontos para o diagrama</button>
          <button className="botao secundario" disabled={!url} onClick={async () => {
            const bytes = await servicos.plantas.ler(projeto, planta.id);
            if (!bytes) return;
            const png = await plantaComPontos(bytes, planta.tipoMime, planta.pontos.map((p) => ({ ...p, cor: TIPOS_NO[p.tipo].cor, icone: TIPOS_NO[p.tipo].icone })));
            baixarArquivo(`planta-${projeto.numero}-${planta.nome}.png`, new Uint8Array(await png.arrayBuffer()), "image/png");
          }}>Baixar imagem com os pontos</button>
          <BotaoConfirmar rotulo="Excluir planta" classe="botao-link perigo-texto" confirmacao="Excluir planta e pontos" aoConfirmar={async () => { if (await executar(() => servicos.plantas.remover(pid, planta.id), "Planta excluída.")) ir(`/plantas/${pid}`); }} />
        </div>
      </section>
    </>
  );
}
