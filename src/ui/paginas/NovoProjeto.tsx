import { useState } from "react";
import { TIPOS_LOCAL, type TipoLocal } from "../../domain/local";
import { Cabecalho, Campo } from "../componentes";
import { FormCliente } from "../FormCliente";
import { ir, useCarregar, useExecutar, useSessao } from "../contexto";

export function NovoProjeto() {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const [clienteId, setClienteId] = useState("");
  const [localId, setLocalId] = useState("");
  const [titulo, setTitulo] = useState("");
  const [escopo, setEscopo] = useState("");
  const [escolhidos, setEscolhidos] = useState<string[]>([]);
  const clientes = useCarregar(() => servicos.clientes.listar());
  const locais = useCarregar(() => (clienteId ? servicos.locais.doCliente(clienteId) : Promise.resolve([])), [clienteId]);
  const modelos = servicos.projetos.modelos();

  const alternar = (id: string) => setEscolhidos((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));

  return (
    <>
      <Cabecalho titulo="Novo projeto" voltar="/" />
      <section className="cartao">
        <h2>1. Cliente</h2>
        <Campo rotulo="Cliente">
          <select value={clienteId} onChange={(e) => { setClienteId(e.target.value); setLocalId(""); }}>
            <option value="">Escolha…</option>
            {clientes?.filter((c) => !c.anonimizadoEm).map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </Campo>
        <NovoClienteRapido aoCriar={(id) => { setClienteId(id); setLocalId(""); }} />
      </section>

      {clienteId && (
        <section className="cartao">
          <h2>2. Local</h2>
          <Campo rotulo="Local do serviço">
            <select value={localId} onChange={(e) => setLocalId(e.target.value)}>
              <option value="">Escolha…</option>
              {locais?.map((l) => <option key={l.id} value={l.id}>{l.nome} · {TIPOS_LOCAL[l.tipo]}</option>)}
            </select>
          </Campo>
          <NovoLocalRapido clienteId={clienteId} aoCriar={setLocalId} />
        </section>
      )}

      {localId && (
        <section className="cartao">
          <h2>3. O que vamos fazer</h2>
          <Campo rotulo="Título do projeto">
            <input value={titulo} onChange={(e) => setTitulo(e.target.value)} placeholder="Ex.: CFTV do salão" />
          </Campo>
          <fieldset className="servicos">
            <legend>Tipos de serviço</legend>
            {modelos.map((m) => (
              <label key={m.id} className={`opcao-servico ${escolhidos.includes(m.id) ? "marcada" : ""}`}>
                <input type="checkbox" checked={escolhidos.includes(m.id)} onChange={() => alternar(m.id)} />
                <span><b>{m.frente}</b><small>{m.descricao}</small></span>
              </label>
            ))}
          </fieldset>
          <Campo rotulo="Escopo (o que o cliente pediu)" dica="Pode completar depois da visita técnica.">
            <textarea rows={3} value={escopo} onChange={(e) => setEscopo(e.target.value)} />
          </Campo>
          <button
            className="botao largo"
            onClick={async () => {
              const p = await executar(() => servicos.projetos.criar({ clienteId, localId, titulo, servicos: escolhidos, escopo }), "Projeto criado.");
              if (p) ir(`/projetos/${p.id}`);
            }}
          >
            Criar projeto
          </button>
        </section>
      )}
    </>
  );
}

function NovoClienteRapido({ aoCriar }: { aoCriar: (id: string) => void }) {
  const [aberto, setAberto] = useState(false);
  if (!aberto) return <button className="botao-link" onClick={() => setAberto(true)}>+ Cadastrar cliente novo</button>;
  return <FormCliente aoCancelar={() => setAberto(false)} aoSalvar={(c) => { aoCriar(c.id); setAberto(false); }} />;
}

export function NovoLocalRapido({ clienteId, aoCriar }: { clienteId: string; aoCriar: (id: string) => void }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [tipo, setTipo] = useState<TipoLocal>("comercio");
  const [endereco, setEndereco] = useState("");
  if (!aberto) return <button className="botao-link" onClick={() => setAberto(true)}>+ Cadastrar local novo</button>;
  return (
    <div className="caixa-acao">
      <Campo rotulo="Nome do local"><input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Loja, Casa, Filial Centro" /></Campo>
      <Campo rotulo="Tipo">
        <select value={tipo} onChange={(e) => setTipo(e.target.value as TipoLocal)}>
          {Object.entries(TIPOS_LOCAL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Campo>
      <Campo rotulo="Endereço"><input value={endereco} onChange={(e) => setEndereco(e.target.value)} /></Campo>
      <div className="linha-botoes">
        <button className="botao secundario" onClick={() => setAberto(false)}>Cancelar</button>
        <button className="botao" onClick={async () => {
          const l = await executar(() => servicos.locais.criar(clienteId, { nome, tipo, endereco }), "Local cadastrado.");
          if (l) { aoCriar(l.id); setAberto(false); setNome(""); setEndereco(""); }
        }}>Salvar local</button>
      </div>
    </div>
  );
}
