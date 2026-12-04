import { useEffect, useMemo, useState } from "react";
import {
  addEdge, Background, Controls, Handle, Position, ReactFlow, useEdgesState, useNodesState,
  type Connection, type Edge, type Node, type NodeProps, type ReactFlowInstance,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { conferirDiagrama, TIPOS_LIGACAO, TIPOS_NO, type Diagrama, type TipoLigacao, type TipoNo } from "../../domain/diagrama";
import { baixarArquivo } from "../../infra/foto";
import { Cabecalho, Campo } from "../componentes";
import { useCarregar, useExecutar, useSessao } from "../contexto";

type DadosNo = { tipo: TipoNo; rotulo: string; portas?: number };
type DadosLig = { tipo: TipoLigacao; metros: number };

function NoAparelho({ data, selected }: NodeProps<Node<DadosNo>>) {
  const t = TIPOS_NO[data.tipo];
  return (
    <div className={`no-aparelho ${selected ? "selecionado" : ""}`} style={{ borderColor: t.cor }}>
      <Handle type="target" position={Position.Top} />
      <span className="icone" style={{ color: t.cor }}>{t.icone}</span>
      <span>{data.rotulo || t.nome}</span>
      <Handle type="source" position={Position.Bottom} />
    </div>
  );
}
const TIPOS_DE_NO = { aparelho: NoAparelho };

const rotuloLig = (d: DadosLig) => (d.tipo === "wifi" ? "Wi-Fi" : `${d.metros} m`);
const paraFlow = (d: Diagrama): { nos: Node<DadosNo>[]; ligs: Edge<DadosLig>[] } => ({
  nos: d.nos.map((n) => ({ id: n.id, type: "aparelho", position: { x: n.x, y: n.y }, data: { tipo: n.tipo, rotulo: n.rotulo, ...(n.portas ? { portas: n.portas } : {}) } })),
  ligs: d.ligacoes.map((l) => ({ id: l.id, source: l.origem, target: l.destino, label: rotuloLig(l), data: { tipo: l.tipo, metros: l.metros }, ...(l.tipo === "wifi" ? { style: { strokeDasharray: "6 4" } } : {}) })),
});
const deFlow = (nos: Node<DadosNo>[], ligs: Edge<DadosLig>[]): Diagrama => ({
  nos: nos.map((n) => ({ id: n.id, tipo: n.data.tipo, rotulo: n.data.rotulo, x: n.position.x, y: n.position.y, ...(n.data.portas ? { portas: n.data.portas } : {}) })),
  ligacoes: ligs.map((l) => ({ id: l.id, origem: l.source, destino: l.target, tipo: l.data?.tipo ?? "utp", metros: l.data?.metros ?? 0 })),
});

export function PaginaDiagrama({ projetoId }: { projetoId: string }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const projeto = useCarregar(() => servicos.projetos.obter(projetoId), [projetoId]);
  const [nos, setNos, aoMudarNos] = useNodesState<Node<DadosNo>>([]);
  const [ligs, setLigs, aoMudarLigs] = useEdgesState<Edge<DadosLig>>([]);
  const [sujo, setSujo] = useState(false);
  const [novoTipo, setNovoTipo] = useState<TipoNo>("camera");
  const [vista, setVista] = useState<ReactFlowInstance<Node<DadosNo>, Edge<DadosLig>>>();
  useEffect(() => {
    if (!projeto) return;
    const f = paraFlow(projeto.diagrama ?? { nos: [], ligacoes: [] });
    setNos(f.nos);
    setLigs(f.ligs);
    setSujo(false);
  }, [projeto]);

  const diagrama = useMemo(() => deFlow(nos, ligs), [nos, ligs]);
  const alertas = useMemo(() => conferirDiagrama(diagrama), [diagrama]);
  const noSel = nos.find((n) => n.selected);
  const ligSel = ligs.find((l) => l.selected);
  const mudou = () => setSujo(true);
  const novoId = () => crypto.randomUUID().slice(0, 8);

  if (!projeto) return <p className="carregando">Carregando…</p>;
  const editavelItens = ["levantamento", "aguardando_aprovacao", "recusado"].includes(projeto.status);
  const salvar = () => executar(() => servicos.projetos.salvarDiagrama(projetoId, diagrama), "Diagrama salvo.");

  const alterarNo = (d: Partial<DadosNo>) => { setNos((ns) => ns.map((n) => (n.id === noSel!.id ? { ...n, data: { ...n.data, ...d } } : n))); mudou(); };
  const alterarLig = (d: Partial<DadosLig>) => {
    setLigs((ls) => ls.map((l) => {
      if (l.id !== ligSel!.id) return l;
      const data = { ...(l.data as DadosLig), ...d };
      return { ...l, data, label: rotuloLig(data), style: data.tipo === "wifi" ? { strokeDasharray: "6 4" } : {} };
    }));
    mudou();
  };

  return (
    <>
      <Cabecalho titulo="Diagrama" voltar={`/projetos/${projetoId}/itens`} />
      <p className="secundario">{projeto.numero} · {projeto.titulo}{sujo && <b className="alerta"> · alterações não salvas</b>}</p>

      <div className="linha-campo sem-margem">
        <select aria-label="Tipo de aparelho" value={novoTipo} onChange={(e) => setNovoTipo(e.target.value as TipoNo)}>
          {Object.entries(TIPOS_NO).map(([k, v]) => <option key={k} value={k}>{v.icone} {v.nome}</option>)}
        </select>
        <button className="botao" onClick={() => {
          const n = nos.length;
          setNos((ns) => [...ns.map((x) => ({ ...x, selected: false })), { id: novoId(), type: "aparelho", position: { x: 40 + (n % 3) * 150, y: 40 + Math.floor(n / 3) * 110 }, data: { tipo: novoTipo, rotulo: "" }, selected: true }]);
          mudou();
          // Reenquadra para o aparelho novo não nascer fora da tela do celular.
          setTimeout(() => vista?.fitView({ padding: 0.2 }), 50);
        }}>+ Aparelho</button>
      </div>
      <p className="dica">Arraste do ponto de baixo de um aparelho até outro para ligar. Toque num aparelho ou numa ligação para editar.</p>

      <div className="area-diagrama" data-testid="diagrama">
        <ReactFlow
          nodes={nos}
          edges={ligs}
          nodeTypes={TIPOS_DE_NO}
          onNodesChange={aoMudarNos}
          onEdgesChange={aoMudarLigs}
          onNodeDragStop={mudou}
          onConnect={(c: Connection) => { setLigs((ls) => addEdge({ ...c, id: novoId(), label: "10 m", data: { tipo: "utp", metros: 10 } }, ls)); mudou(); }}
          fitView
          onInit={setVista}
          defaultEdgeOptions={{ type: "straight" }}
          deleteKeyCode={null}
        >
          <Background />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>

      {noSel && (
        <section className="cartao">
          <h2>{TIPOS_NO[noSel.data.tipo].nome}</h2>
          <Campo rotulo="Nome no desenho"><input value={noSel.data.rotulo} placeholder={TIPOS_NO[noSel.data.tipo].nome} onChange={(e) => alterarNo({ rotulo: e.target.value })} /></Campo>
          {TIPOS_NO[noSel.data.tipo].portas !== undefined && (
            <Campo rotulo="Portas"><input inputMode="numeric" value={noSel.data.portas ?? TIPOS_NO[noSel.data.tipo].portas} onChange={(e) => alterarNo({ portas: Number(e.target.value) || undefined })} /></Campo>
          )}
          <button className="botao-link perigo-texto" onClick={() => { setNos((ns) => ns.filter((n) => n.id !== noSel.id)); setLigs((ls) => ls.filter((l) => l.source !== noSel.id && l.target !== noSel.id)); mudou(); }}>Remover aparelho</button>
        </section>
      )}
      {ligSel && (
        <section className="cartao">
          <h2>Ligação</h2>
          <div className="grade-2">
            <Campo rotulo="Tipo">
              <select value={ligSel.data?.tipo} onChange={(e) => alterarLig({ tipo: e.target.value as TipoLigacao })}>
                {Object.entries(TIPOS_LIGACAO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Campo>
            {ligSel.data?.tipo !== "wifi" && <Campo rotulo="Metros"><input inputMode="decimal" value={ligSel.data?.metros} onChange={(e) => alterarLig({ metros: Number(e.target.value.replace(",", ".")) || 0 })} /></Campo>}
          </div>
          <button className="botao-link perigo-texto" onClick={() => { setLigs((ls) => ls.filter((l) => l.id !== ligSel.id)); mudou(); }}>Remover ligação</button>
        </section>
      )}

      <section className="cartao">
        <h2>Conferência</h2>
        {alertas.length === 0 ? <p className="secundario">Nada a apontar.</p> : alertas.map((a) => <p key={a} className="aviso-inline">{a}</p>)}
        <div className="linha-botoes coluna">
          <button className="botao" disabled={!sujo} onClick={salvar}>Salvar diagrama</button>
          {editavelItens && (
            <button className="botao secundario" onClick={async () => {
              if (sujo && !(await salvar())) return;
              await executar(() => servicos.projetos.aplicarDiagrama(projetoId), "Itens gerados a partir do diagrama.");
            }}>Gerar itens para o orçamento</button>
          )}
          <button className="botao secundario" onClick={async () => {
            if (sujo && !(await salvar())) return;
            const xml = await executar(() => servicos.exportacoes.drawio(projetoId));
            if (xml) baixarArquivo(`diagrama-${projeto.numero}.drawio`, xml, "application/xml");
          }}>Baixar para o draw.io</button>
        </div>
        <p className="dica">No draw.io (app ou diagrams.net) você exporta em PNG/PDF ou abre no Visio. Cabos e conectores gerados aqui substituem a conta da calculadora de cabeamento: use um dos dois.</p>
      </section>
    </>
  );
}
