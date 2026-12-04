import { useState } from "react";
import type { StatusProjeto } from "../../domain/projeto";
import { Cabecalho, ChipStatus, dataBR, Progresso, Vazio } from "../componentes";
import { useCarregar, useSessao } from "../contexto";

const FILTROS: { rotulo: string; status: StatusProjeto[] }[] = [
  { rotulo: "Em andamento", status: ["levantamento", "aguardando_aprovacao", "aprovado", "em_execucao", "pausado"] },
  { rotulo: "Aguardando cliente", status: ["aguardando_aprovacao"] },
  { rotulo: "Concluídos", status: ["concluido"] },
  { rotulo: "Todos", status: [] },
];

export function Projetos() {
  const { servicos } = useSessao();
  const [filtro, setFiltro] = useState(0);
  const dados = useCarregar(async () => {
    const [projetos, clientes] = await Promise.all([servicos.projetos.listar(), servicos.clientes.listar()]);
    return { projetos, nomes: new Map(clientes.map((c) => [c.id, c.nome])) };
  });
  const lista = dados?.projetos.filter((p) => FILTROS[filtro].status.length === 0 || FILTROS[filtro].status.includes(p.status)) ?? [];

  return (
    <>
      <Cabecalho titulo="Projetos">
        <a className="botao" href="#/projetos/novo">+ Novo</a>
      </Cabecalho>
      <div className="filtros" role="tablist">
        {FILTROS.map((f, i) => (
          <button key={f.rotulo} role="tab" aria-selected={i === filtro} className={i === filtro ? "ativo" : ""} onClick={() => setFiltro(i)}>
            {f.rotulo}
          </button>
        ))}
      </div>
      {dados && lista.length === 0 && <Vazio>Nenhum projeto aqui. Toque em “+ Novo” para começar um levantamento.</Vazio>}
      <ul className="lista-cartoes">
        {lista.map((p) => {
          const r = servicos.projetos.resumo(p);
          return (
            <li key={p.id}>
              <a className="cartao cartao-projeto" href={`#/projetos/${p.id}`}>
                <div className="linha-topo">
                  <span className="numero">{p.numero}</span>
                  <ChipStatus status={p.status} />
                </div>
                <strong>{p.titulo}</strong>
                <span className="secundario">{dados!.nomes.get(p.clienteId) ?? "Cliente"}</span>
                <Progresso valor={r.progresso} />
                <div className="linha-rodape">
                  <span>{r.progresso}% concluído</span>
                  {r.atrasadas > 0 && <span className="alerta">{r.atrasadas} etapa(s) atrasada(s)</span>}
                  {p.previsaoEntrega && <span>Entrega {dataBR(p.previsaoEntrega)}</span>}
                </div>
              </a>
            </li>
          );
        })}
      </ul>
    </>
  );
}
