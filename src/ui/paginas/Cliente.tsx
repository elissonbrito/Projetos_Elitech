import { useState } from "react";
import { BASES_LEGAIS, type Cliente } from "../../domain/cliente";
import { formatarCnpj, validarCnpj } from "../../domain/cnpj";
import { TIPOS_LOCAL } from "../../domain/local";
import { baixarArquivo } from "../../infra/foto";
import { BotaoConfirmar, Cabecalho, Campo, ChipStatus, dataBR } from "../componentes";
import { useCarregar, useExecutar, useSessao } from "../contexto";
import { NovoLocalRapido } from "./NovoProjeto";

export function PaginaCliente({ id }: { id: string }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const dados = useCarregar(async () => {
    const [cliente, locais, projetos] = await Promise.all([servicos.clientes.obter(id), servicos.locais.doCliente(id), servicos.projetos.listar()]);
    return { cliente, locais, projetos: projetos.filter((p) => p.clienteId === id) };
  }, [id]);
  if (!dados) return <p className="carregando">Carregando…</p>;
  const { cliente: c, locais, projetos } = dados;

  return (
    <>
      <Cabecalho titulo={c.nome} voltar="/clientes" />
      {c.anonimizadoEm ? (
        <p className="dica">Dados pessoais eliminados em {dataBR(c.anonimizadoEm)} (pedido do titular).</p>
      ) : (
        <>
          <EditarCliente id={id} nome={c.nome} telefone={c.telefone} email={c.email} />
          <Empresa cliente={c} />
        </>
      )}
      <section className="cartao">
        <h2>Locais</h2>
        <ul className="lista-simples">
          {locais.map((l) => <li key={l.id}><b>{l.nome}</b> · {TIPOS_LOCAL[l.tipo]}{l.endereco && <small> · {l.endereco}</small>}</li>)}
        </ul>
        {!c.anonimizadoEm && <NovoLocalRapido clienteId={id} aoCriar={() => undefined} />}
      </section>
      <section className="cartao">
        <h2>Projetos</h2>
        <ul className="lista-simples">
          {projetos.map((p) => <li key={p.id}><a href={`#/projetos/${p.id}`}>{p.numero} · {p.titulo}</a> <ChipStatus status={p.status} /></li>)}
        </ul>
        {!c.anonimizadoEm && <a className="botao secundario" href="#/projetos/novo">+ Novo projeto</a>}
      </section>
      {!c.anonimizadoEm && <AcessoPortal clienteId={id} />}
      {!c.anonimizadoEm && (
        <section className="cartao linha-botoes">
          <a className="botao secundario" href={`#/cofre/${id}`}>🔒 Senhas (cofre)</a>
          <a className="botao secundario" href="#/ativos">▣ Ativos</a>
        </section>
      )}
      <section className="cartao">
        <h2>Privacidade (LGPD)</h2>
        <p className="secundario">Base legal: {BASES_LEGAIS[c.baseLegal.baseLegal]} · registrada em {dataBR(c.baseLegal.registradoEm)} ({c.baseLegal.canal})</p>
        <p className="secundario">Finalidade: {c.baseLegal.finalidade}</p>
        <div className="linha-botoes">
          <button className="botao secundario" onClick={async () => {
            const dadosTitular = await executar(() => servicos.clientes.exportarDados(id));
            if (dadosTitular) baixarArquivo(`dados-titular-${id.slice(0, 8)}.json`, JSON.stringify(dadosTitular, null, 2), "application/json");
          }}>Exportar dados do titular</button>
          {!c.anonimizadoEm && (
            <BotaoConfirmar rotulo="Eliminar dados pessoais" classe="botao perigo" confirmacao="Eliminar definitivamente" aoConfirmar={() => executar(() => servicos.clientes.anonimizar(id), "Dados pessoais eliminados.")} />
          )}
        </div>
      </section>
    </>
  );
}

function EditarCliente(p: { id: string; nome: string; telefone: string; email: string }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const [d, setD] = useState({ nome: p.nome, telefone: p.telefone, email: p.email });
  const mudou = d.nome !== p.nome || d.telefone !== p.telefone || d.email !== p.email;
  return (
    <section className="cartao">
      <Campo rotulo="Nome"><input value={d.nome} onChange={(e) => setD({ ...d, nome: e.target.value })} /></Campo>
      <div className="grade-2">
        <Campo rotulo="Telefone"><input type="tel" value={d.telefone} onChange={(e) => setD({ ...d, telefone: e.target.value })} /></Campo>
        <Campo rotulo="E-mail"><input type="email" value={d.email} onChange={(e) => setD({ ...d, email: e.target.value })} /></Campo>
      </div>
      {mudou && <button className="botao" onClick={() => executar(() => servicos.clientes.editar(p.id, d), "Cliente atualizado.")}>Salvar</button>}
    </section>
  );
}

/** Dados da empresa (Receita). Pessoa física pode virar empresa informando o CNPJ. */
function Empresa({ cliente: c }: { cliente: Cliente }) {
  const { servicos, sincronizacao } = useSessao();
  const executar = useExecutar();
  const [cnpj, setCnpj] = useState(c.empresa ? formatarCnpj(c.empresa.cnpj) : "");
  const semInternet = sincronizacao.offline || !navigator.onLine;

  const atualizarPelaReceita = async () => {
    const r = await executar(() => servicos.clientes.consultarCnpj(cnpj));
    if (!r) return;
    await executar(
      () =>
        servicos.clientes.editar(c.id, {
          nome: c.nome,
          telefone: c.telefone || r.telefone,
          email: c.email || r.email,
          empresa: { cnpj: r.cnpj, razaoSocial: r.razaoSocial, nomeFantasia: r.nomeFantasia, situacao: r.situacao, atividadePrincipal: r.atividadePrincipal, consultadoEm: new Date().toISOString() },
        }),
      "Dados da empresa atualizados pela Receita.",
    );
  };

  const e = c.empresa;
  return (
    <section className="cartao">
      <h2>{e ? "Empresa" : "É uma empresa?"}</h2>
      {e && (
        <ul className="lista-simples">
          <li><b>CNPJ</b> {formatarCnpj(e.cnpj)}</li>
          <li><b>Razão social</b> {e.razaoSocial}</li>
          {e.nomeFantasia && <li><b>Nome fantasia</b> {e.nomeFantasia}</li>}
          {e.situacao && <li><b>Situação</b> <span className={e.situacao === "ATIVA" ? "" : "alerta"}>{e.situacao}</span></li>}
          {e.atividadePrincipal && <li><b>Atividade</b> {e.atividadePrincipal}</li>}
          <li><small>{e.consultadoEm ? `Consultado na Receita em ${dataBR(e.consultadoEm)}` : "Digitado à mão (ainda não conferido na Receita)"}</small></li>
        </ul>
      )}
      {!e && (
        <Campo rotulo="CNPJ" dica="Informe para reconhecer o cliente no sistema de orçamentos.">
          <input value={cnpj} autoCapitalize="characters" onChange={(ev) => setCnpj(ev.target.value)} placeholder="00.000.000/0000-00" />
        </Campo>
      )}
      <div className="linha-botoes">
        <button className="botao secundario" disabled={semInternet || !validarCnpj(cnpj)} onClick={atualizarPelaReceita}>
          {e ? "Atualizar pela Receita" : "Buscar na Receita e salvar"}
        </button>
        {!e && (
          <button className="botao secundario" disabled={!validarCnpj(cnpj)} onClick={() => executar(() => servicos.clientes.editar(c.id, { nome: c.nome, empresa: { cnpj } }), "CNPJ salvo.")}>
            Salvar só o CNPJ
          </button>
        )}
      </div>
      {semInternet && <p className="dica">Sem internet: a consulta à Receita fica para depois.</p>}
      {c.vinculoOrcamento && (
        <p className="secundario">
          Vinculado ao sistema de orçamentos ({c.vinculoOrcamento.origem === "importado" ? "veio de lá" : "enviado daqui"} em {dataBR(c.vinculoOrcamento.desde)}).
        </p>
      )}
    </section>
  );
}

/** Convite ao portal (só com nuvem e só admin; o banco confere). */
function AcessoPortal({ clienteId }: { clienteId: string }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const convites = useCarregar(() => servicos.portal.convites(clienteId).catch(() => []), [clienteId]);
  const [email, setEmail] = useState("");
  if (!servicos.portal.disponivel()) return null;
  return (
    <section className="cartao">
      <h2>Acesso ao portal</h2>
      <p className="secundario">O cliente vê os projetos, equipamentos e chamados dele, pede atendimento e aceita propostas. Nunca vê anotações internas nem senhas.</p>
      <ul className="lista-simples">
        {(convites ?? []).map((c) => (
          <li key={c.email}>{c.email} <small className="secundario">· {c.aceitoEm ? "ativo" : "convidado (falta entrar)"}</small>{" "}
            <BotaoConfirmar rotulo="Tirar acesso" classe="botao-link" confirmacao="Tirar acesso" aoConfirmar={() => executar(() => servicos.portal.revogar(clienteId, c.email), "Acesso retirado.")} />
          </li>
        ))}
      </ul>
      <form className="linha-campo" onSubmit={async (e) => { e.preventDefault(); if ((await executar(() => servicos.portal.convidar(clienteId, email), "Convite registrado. Crie o login dele no Supabase (Invite user).")) !== undefined) setEmail(""); }}>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="e-mail do cliente" aria-label="E-mail para o portal" />
        <button className="botao secundario">Convidar</button>
      </form>
    </section>
  );
}
