import { useEffect, useState } from "react";
import {
  adicionarItem, alterarItem, conferirRack, consumoTotal, elevacao, moverItem, NOMES_TIPO_RACK, PROFUNDIDADES_RACK, removerItem,
  TAMANHOS_RACK, tamanhoSugerido, TIPOS_ITEM_RACK, usados, type ItemRack, type Rack, type TipoItemRack, type TipoRack,
} from "../../domain/rack";
import simbolo from "../../assets/simbolo-elitech.png";
import { baixarArquivo, bytesParaDataUrl } from "../../infra/foto";
import { BotaoConfirmar, Cabecalho, Campo, Vazio } from "../componentes";
import { useCarregar, useExecutar, useSessao } from "../contexto";

const ALTURA_U = 26; // px por U no desenho

export function PaginaRacks({ projetoId }: { projetoId: string }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const projeto = useCarregar(() => servicos.projetos.obter(projetoId), [projetoId]);
  const [rackId, setRackId] = useState<string>();
  const [novo, setNovo] = useState(false);
  if (!projeto) return <p className="carregando">Carregando…</p>;
  const racks = projeto.racks ?? [];
  const rack = racks.find((r) => r.id === rackId) ?? racks[0];

  return (
    <>
      <Cabecalho titulo="Racks" voltar={`/projetos/${projetoId}`}><button className="botao" onClick={() => setNovo(!novo)}>+ Rack</button></Cabecalho>
      {(novo || racks.length === 0) && (
        <NovoRack aoCriar={async (d) => {
          const r = await executar(() => servicos.racks.criar(projetoId, d), "Rack criado.");
          if (r) { setRackId(r.id); setNovo(false); }
        }} />
      )}
      {racks.length === 0 && <Vazio>Nenhum rack. Crie um e use "Montar automaticamente" para puxar os aparelhos do diagrama.</Vazio>}
      {racks.length > 1 && (
        <div className="linha-botoes" role="tablist" aria-label="Racks">
          {racks.map((r) => (
            <button key={r.id} role="tab" aria-selected={r.id === rack?.id} className={`botao ${r.id === rack?.id ? "" : "secundario"}`} onClick={() => setRackId(r.id)}>{r.nome}</button>
          ))}
        </div>
      )}
      {rack && <EditorRack key={rack.id} projetoId={projetoId} rack={rack} numero={projeto.numero} titulo={projeto.titulo} />}
    </>
  );
}

function NovoRack({ aoCriar }: { aoCriar: (d: { nome: string; tipo: TipoRack; alturaU: number; profundidadeMm: number }) => Promise<void> }) {
  const [d, setD] = useState({ nome: "", tipo: "parede" as TipoRack, alturaU: 12, profundidadeMm: 450 });
  const trocarTipo = (tipo: TipoRack) => setD({ ...d, tipo, alturaU: tipo === "parede" ? 12 : 24, profundidadeMm: PROFUNDIDADES_RACK[tipo][tipo === "parede" ? 1 : 0] });
  return (
    <section className="cartao">
      <h2>Novo rack</h2>
      <Campo rotulo="Nome do rack"><input value={d.nome} onChange={(e) => setD({ ...d, nome: e.target.value })} placeholder="Ex.: Rack principal" /></Campo>
      <div className="segmentado" role="radiogroup" aria-label="Tipo de rack">
        {(Object.keys(NOMES_TIPO_RACK) as TipoRack[]).map((t) => (
          <button key={t} type="button" role="radio" aria-checked={d.tipo === t} className={d.tipo === t ? "ativo" : ""} onClick={() => trocarTipo(t)}>{NOMES_TIPO_RACK[t]}</button>
        ))}
      </div>
      <div className="grade-2">
        <Campo rotulo="Altura"><select value={d.alturaU} onChange={(e) => setD({ ...d, alturaU: Number(e.target.value) })}>{TAMANHOS_RACK[d.tipo].map((u) => <option key={u} value={u}>{u}U</option>)}</select></Campo>
        <Campo rotulo="Profundidade"><select value={d.profundidadeMm} onChange={(e) => setD({ ...d, profundidadeMm: Number(e.target.value) })}>{PROFUNDIDADES_RACK[d.tipo].map((p) => <option key={p} value={p}>{p} mm</option>)}</select></Campo>
      </div>
      <p className="dica">Não sabe o tamanho? Escolha qualquer um: a montagem automática troca para o menor que cabe com 25% de folga.</p>
      <button className="botao" onClick={() => aoCriar(d)}>Criar rack</button>
    </section>
  );
}

function EditorRack({ projetoId, rack, numero, titulo }: { projetoId: string; rack: Rack; numero: string; titulo: string }) {
  const { servicos, avisar } = useSessao();
  const executar = useExecutar();
  const [sel, setSel] = useState<string>();
  const [novoTipo, setNovoTipo] = useState<TipoItemRack>("patch_panel");
  const item = rack.itens.find((i) => i.id === sel);
  const salvar = (r: () => Rack, ok?: string) => executar(async () => servicos.racks.salvar(projetoId, r()), ok);
  const alertas = conferirRack(rack);
  const sugerido = tamanhoSugerido(rack.tipo, usados(rack));

  // Delete apaga o item selecionado (fora de campos de texto).
  useEffect(() => {
    if (!sel) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key !== "Delete" || (e.target as HTMLElement).closest("input, textarea, select, [contenteditable]")) return;
      e.preventDefault();
      setSel(undefined);
      void executar(async () => servicos.racks.salvar(projetoId, removerItem(rack, sel)), "Item apagado.");
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [sel, rack, executar, servicos, projetoId]);

  return (
    <>
      <section className="cartao">
        <div className="linha-topo"><strong>{rack.nome}</strong><span className="chip">{NOMES_TIPO_RACK[rack.tipo]} · {rack.alturaU}U · {rack.profundidadeMm} mm</span></div>
        <p className="secundario">{usados(rack)} de {rack.alturaU}U ocupados · consumo estimado {consumoTotal(rack)} W{rack.cabos ? ` · ${rack.cabos} cabo(s) no patch panel` : ""}</p>
        <div className="linha-botoes">
          <button className="botao" onClick={async () => {
            const r = await executar(() => servicos.racks.montar(projetoId, rack.id));
            if (!r) return;
            const partes = [r.adicionados ? `${r.adicionados} item(ns) do diagrama` : "nada novo do diagrama", r.trocouAltura ? `rack trocado de ${r.trocouAltura.de}U para ${r.trocouAltura.para}U` : ""].filter(Boolean);
            avisar({ tipo: "ok", texto: `Montado: ${partes.join("; ")}.` });
          }}>Montar automaticamente</button>
          <button className="botao secundario" onClick={async () => {
            const { folhaDeMontagemPdf } = await import("../../pdf/rackPdf");
            const logo = await bytesParaDataUrl(new Uint8Array(await (await fetch(simbolo)).arrayBuffer()), "image/png");
            baixarArquivo(`montagem-${numero}-${rack.nome}.pdf`, folhaDeMontagemPdf({ rack, numero, titulo, logo }), "application/pdf");
          }}>Folha de montagem (PDF)</button>
        </div>
        <p className="dica">A montagem puxa do diagrama roteador, switches, gravador, servidor e nobreak, conta os cabos para os patch panels e arruma: fibra e roteador em cima, patch panel/organizador/switch alternados, gravador com 1U livre acima, nobreak e régua embaixo.</p>
      </section>

      <div className="rack-desenho" data-testid="rack" aria-label={`Desenho do ${rack.nome}`}>
        {elevacao(rack).map((l) => {
          const altura = (l.de - l.ate + 1) * ALTURA_U;
          const faixa = l.de === l.ate ? `U${l.de}` : `U${l.ate}–${l.de}`;
          if (!l.item) return <div key={`livre-${l.de}`} className="rack-livre" style={{ height: altura }}><small>{faixa}</small> livre</div>;
          const i = l.item;
          return (
            <button key={i.id} type="button" className={`rack-item ${i.id === sel ? "selecionado" : ""}`} style={{ height: altura, borderLeftColor: TIPOS_ITEM_RACK[i.tipo].cor }}
              onClick={() => setSel(i.id === sel ? undefined : i.id)} aria-pressed={i.id === sel}>
              <small>{faixa}</small> {i.nome}{i.bandeja ? " (bandeja)" : ""}
            </button>
          );
        })}
      </div>

      {item && <ItemSelecionado item={item} rack={rack} salvar={salvar} aoApagar={() => setSel(undefined)} />}

      <section className="cartao">
        <h2>Adicionar ao rack</h2>
        <div className="linha-campo">
          <select aria-label="Tipo do item" value={novoTipo} onChange={(e) => setNovoTipo(e.target.value as TipoItemRack)}>
            {(Object.keys(TIPOS_ITEM_RACK) as TipoItemRack[]).map((t) => <option key={t} value={t}>{TIPOS_ITEM_RACK[t].nome} ({TIPOS_ITEM_RACK[t].u}U)</option>)}
          </select>
          <button className="botao secundario" onClick={() => salvar(() => adicionarItem(rack, { id: crypto.randomUUID().slice(0, 8), tipo: novoTipo }), "Item adicionado.")}>Adicionar</button>
        </div>
      </section>

      <section className="cartao">
        <h2>Conferência</h2>
        {alertas.length === 0 ? <p className="secundario">Nada a apontar.</p> : alertas.map((a) => <p key={a} className="aviso-inline">{a}</p>)}
        {sugerido && sugerido !== rack.alturaU && (
          <p className="dica">Com 25% de folga, o tamanho ideal é <b>{sugerido}U</b>. Troque em "Dados do rack" e monte de novo.</p>
        )}
      </section>

      <section className="cartao">
        <h2>Orçamento</h2>
        <p className="secundario">Rack, patch panels, organizadores, régua, bandejas, porcas gaiola e patch cords. Equipamentos que já estão no diagrama não entram de novo.</p>
        <button className="botao secundario" onClick={() => executar(() => servicos.racks.aplicarItens(projetoId), "Itens dos racks aplicados ao projeto.")}>Gerar itens para o orçamento</button>
      </section>

      <DadosDoRack projetoId={projetoId} rack={rack} />
    </>
  );
}

function ItemSelecionado({ item, rack, salvar, aoApagar }: { item: ItemRack; rack: Rack; salvar: (r: () => Rack, ok?: string) => Promise<unknown>; aoApagar: () => void }) {
  const num = (v: string) => (v.trim() === "" ? undefined : Number(v.replace(",", ".")));
  return (
    <section className="cartao">
      <h2>{TIPOS_ITEM_RACK[item.tipo].nome}</h2>
      <div className="linha-botoes">
        <button className="botao secundario" onClick={() => salvar(() => moverItem(rack, item.id, 1))}>↑ Subir</button>
        <button className="botao secundario" onClick={() => salvar(() => moverItem(rack, item.id, -1))}>↓ Descer</button>
        <BotaoConfirmar rotulo="Apagar" classe="botao perigo" confirmacao="Apagar do rack" aoConfirmar={async () => { await salvar(() => removerItem(rack, item.id), "Item apagado."); aoApagar(); }} />
      </div>
      <Campo rotulo="Nome"><input key={`${item.id}-nome`} defaultValue={item.nome} onBlur={(e) => e.target.value !== item.nome && salvar(() => alterarItem(rack, item.id, { nome: e.target.value }))} /></Campo>
      <div className="grade-2">
        <Campo rotulo="Altura (U)"><input key={`${item.id}-u-${item.u}`} inputMode="numeric" defaultValue={item.u} onBlur={(e) => { const u = num(e.target.value); if (u && u !== item.u) void salvar(() => alterarItem(rack, item.id, { u })); }} /></Campo>
        {item.tipo === "nobreak" ? (
          <Campo rotulo="Potência (W)" dica="Na etiqueta: W, não VA."><input key={`${item.id}-pot-${item.potenciaW}`} inputMode="numeric" defaultValue={item.potenciaW ?? ""} onBlur={(e) => { const w = num(e.target.value); if (w !== item.potenciaW) void salvar(() => alterarItem(rack, item.id, { potenciaW: w })); }} /></Campo>
        ) : (
          <Campo rotulo="Consumo (W)" dica="Estimativa; ajuste pelo manual."><input key={`${item.id}-w-${item.consumoW}`} inputMode="numeric" defaultValue={item.consumoW ?? ""} onBlur={(e) => { const w = num(e.target.value); if (w !== item.consumoW) void salvar(() => alterarItem(rack, item.id, { consumoW: w })); }} /></Campo>
        )}
      </div>
      {["nvr", "dvr", "outro", "servidor"].includes(item.tipo) && (
        <label className="marcar"><input type="checkbox" checked={!!item.bandeja} onChange={(e) => salvar(() => alterarItem(rack, item.id, { bandeja: e.target.checked }))} /> Fica sobre bandeja (equipamento de mesa)</label>
      )}
      <Campo rotulo="Observação para a montagem"><input key={`${item.id}-nota`} defaultValue={item.nota ?? ""} placeholder="Ex.: portas 1 a 8 = câmeras" onBlur={(e) => e.target.value !== (item.nota ?? "") && salvar(() => alterarItem(rack, item.id, { nota: e.target.value }))} /></Campo>
      <p className="dica">No computador, a tecla Delete apaga o item selecionado.</p>
    </section>
  );
}

function DadosDoRack({ projetoId, rack }: { projetoId: string; rack: Rack }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const salvar = (r: Partial<Rack>, ok = "Rack atualizado.") => executar(() => servicos.racks.salvar(projetoId, { ...rack, ...r }), ok);
  const tamanhos = [...new Set([...TAMANHOS_RACK[rack.tipo], rack.alturaU])].sort((a, b) => a - b);
  return (
    <details className="cartao">
      <summary>Dados do rack</summary>
      <Campo rotulo="Nome"><input key={`nome-${rack.nome}`} defaultValue={rack.nome} onBlur={(e) => e.target.value !== rack.nome && salvar({ nome: e.target.value.trim() })} /></Campo>
      <div className="grade-2">
        <Campo rotulo="Tipo">
          <select value={rack.tipo} onChange={(e) => { const tipo = e.target.value as TipoRack; void salvar({ tipo, profundidadeMm: PROFUNDIDADES_RACK[tipo][0] }); }}>
            {(Object.keys(NOMES_TIPO_RACK) as TipoRack[]).map((t) => <option key={t} value={t}>{NOMES_TIPO_RACK[t]}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Altura"><select value={rack.alturaU} onChange={(e) => salvar({ alturaU: Number(e.target.value) })}>{tamanhos.map((u) => <option key={u} value={u}>{u}U</option>)}</select></Campo>
        <Campo rotulo="Profundidade"><select value={rack.profundidadeMm} onChange={(e) => salvar({ profundidadeMm: Number(e.target.value) })}>{[...new Set([...PROFUNDIDADES_RACK[rack.tipo], rack.profundidadeMm])].map((p) => <option key={p} value={p}>{p} mm</option>)}</select></Campo>
        <Campo rotulo="Cabos no patch panel"><input key={`cabos-${rack.cabos}`} inputMode="numeric" defaultValue={rack.cabos ?? ""} onBlur={(e) => { const n = e.target.value.trim() === "" ? undefined : Number(e.target.value); if (n !== rack.cabos) void salvar({ cabos: n }); }} /></Campo>
      </div>
      <p className="dica">Diminuir a altura com itens no alto dá erro: monte de novo depois de trocar, ou apague o que sobra.</p>
      <BotaoConfirmar rotulo="Excluir rack" classe="botao-link perigo-texto" confirmacao="Excluir este rack" aoConfirmar={() => executar(() => servicos.racks.remover(projetoId, rack.id), "Rack excluído.")} />
    </details>
  );
}
