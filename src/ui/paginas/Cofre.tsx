import { useEffect, useState } from "react";
import type { ConteudoSegredo } from "../../domain/cofre";
import { BotaoConfirmar, Cabecalho, Campo, Vazio } from "../componentes";
import { useCarregar, useExecutar, useSessao } from "../contexto";

/** Cofre de senhas: tudo cifrado no aparelho com a senha mestra. Tranca sozinho após 5 min sem uso. */
export function PaginaCofre({ clienteId }: { clienteId?: string }) {
  const { servicos, recarregar } = useSessao();
  const estado = useCarregar(() => servicos.cofre.estado(), []);
  const [codigo, setCodigo] = useState("");
  // Confere a tranca automática a cada 30 s (a tela volta para "abrir").
  useEffect(() => {
    const t = setInterval(async () => { if (estado?.aberto && !(await servicos.cofre.estado()).aberto) recarregar(); }, 30_000);
    return () => clearInterval(t);
  }, [servicos, estado, recarregar]);
  if (!estado) return <p className="carregando">Carregando…</p>;

  return (
    <>
      <Cabecalho titulo="Cofre de senhas" voltar={clienteId ? `/clientes/${clienteId}` : "/ajustes"}>
        {estado.aberto && !codigo && <button className="botao secundario" onClick={() => { servicos.cofre.trancar(); recarregar(); }}>🔒 Trancar</button>}
      </Cabecalho>
      {codigo ? <MostrarCodigo codigo={codigo} aoFechar={() => { setCodigo(""); recarregar(); }} />
        : !estado.criado ? <CriarCofre aoCriar={setCodigo} />
        : !estado.aberto ? <AbrirCofre aoRecuperar={setCodigo} />
        : <Acessos clienteId={clienteId} />}
    </>
  );
}

function MostrarCodigo({ codigo, aoFechar }: { codigo: string; aoFechar: () => void }) {
  return (
    <section className="cartao">
      <h2>Código de recuperação</h2>
      <p>Anote no papel e guarde fora do celular. É o único jeito de abrir o cofre se você esquecer a senha mestra. Ele <strong>não aparece de novo</strong>.</p>
      <p className="codigo-recuperacao" data-testid="codigo-recuperacao">{codigo}</p>
      <button className="botao largo" onClick={aoFechar}>Já anotei</button>
    </section>
  );
}

function CriarCofre({ aoCriar }: { aoCriar: (codigo: string) => void }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const [s, setS] = useState({ a: "", b: "" });
  return (
    <section className="cartao">
      <h2>Criar o cofre</h2>
      <p className="secundario">As senhas dos clientes ficam cifradas no aparelho e na nuvem. Sem a senha mestra ninguém lê, nem a Elitech nem o provedor da nuvem.</p>
      <Campo rotulo="Senha mestra" dica="Use uma frase com 10 caracteres ou mais."><input type="password" autoComplete="new-password" value={s.a} onChange={(e) => setS({ ...s, a: e.target.value })} /></Campo>
      <Campo rotulo="Repita a senha mestra"><input type="password" autoComplete="new-password" value={s.b} onChange={(e) => setS({ ...s, b: e.target.value })} /></Campo>
      {s.b && s.a !== s.b && <p className="alerta">As senhas não conferem.</p>}
      <button className="botao" disabled={!s.a || s.a !== s.b} onClick={async () => { const c = await executar(() => servicos.cofre.criar(s.a)); if (c) aoCriar(c); }}>Criar cofre</button>
    </section>
  );
}

function AbrirCofre({ aoRecuperar }: { aoRecuperar: (codigo: string) => void }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const [senha, setSenha] = useState("");
  const [esqueci, setEsqueci] = useState(false);
  const [r, setR] = useState({ codigo: "", nova: "" });
  return (
    <section className="cartao">
      <form onSubmit={async (e) => { e.preventDefault(); await executar(() => servicos.cofre.abrir(senha)); setSenha(""); }}>
        <Campo rotulo="Senha mestra"><input type="password" autoComplete="current-password" value={senha} onChange={(e) => setSenha(e.target.value)} /></Campo>
        <button className="botao">Abrir cofre</button>
      </form>
      <button className="botao-link" onClick={() => setEsqueci(!esqueci)}>Esqueci a senha mestra</button>
      {esqueci && (
        <div className="caixa-acao">
          <Campo rotulo="Código de recuperação"><input value={r.codigo} onChange={(e) => setR({ ...r, codigo: e.target.value })} placeholder="XXXX-XXXX-…" /></Campo>
          <Campo rotulo="Nova senha mestra"><input type="password" autoComplete="new-password" value={r.nova} onChange={(e) => setR({ ...r, nova: e.target.value })} /></Campo>
          <button className="botao" onClick={async () => { const c = await executar(() => servicos.cofre.recuperar(r.codigo, r.nova), "Cofre recuperado. Anote o código NOVO."); if (c) aoRecuperar(c); }}>Recuperar</button>
        </div>
      )}
    </section>
  );
}

const VAZIO: ConteudoSegredo = { rotulo: "", usuario: "", senha: "", endereco: "", observacoes: "" };

function Acessos({ clienteId: fixo }: { clienteId?: string }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const [clienteId, setClienteId] = useState(fixo ?? "");
  const dados = useCarregar(async () => {
    const [clientes, acessos, ativos] = await Promise.all([
      servicos.clientes.listar(),
      servicos.cofre.listar(clienteId ? { clienteId } : {}),
      clienteId ? servicos.ativos.listar({ clienteId }) : Promise.resolve([]),
    ]);
    return { clientes, acessos, ativos };
  }, [clienteId]);
  const [novo, setNovo] = useState<ConteudoSegredo & { ativoId: string }>({ ...VAZIO, ativoId: "" });
  const [revelado, setRevelado] = useState<Record<string, string>>({});
  const [troca, setTroca] = useState<{ atual: string; nova: string } | undefined>();
  if (!dados) return <p className="carregando">Abrindo…</p>;
  const nomeCliente = new Map(dados.clientes.map((c) => [c.id, c.nome]));
  const codigoAtivo = new Map(dados.ativos.map((a) => [a.id, a.codigo]));

  const revelar = async (id: string) => {
    const c = await executar(() => servicos.cofre.revelar(id));
    if (!c) return;
    setRevelado((r) => ({ ...r, [id]: c.senha }));
    setTimeout(() => setRevelado((r) => { const { [id]: _, ...resto } = r; return resto; }), 30_000);
  };

  return (
    <>
      {!fixo && (
        <Campo rotulo="Cliente">
          <select value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
            <option value="">Todos</option>
            {dados.clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
          </select>
        </Campo>
      )}
      {fixo && <p className="secundario">{nomeCliente.get(fixo)}</p>}
      {dados.acessos.length === 0 && <Vazio>Nenhum acesso guardado.</Vazio>}
      <ul className="lista-cartoes">
        {dados.acessos.map((a) => (
          <li key={a.id} className="cartao">
            <div className="linha-topo"><strong>{a.rotulo}</strong>{a.ativoId && <span className="numero">{codigoAtivo.get(a.ativoId) ?? ""}</span>}</div>
            {!clienteId && <span className="secundario">{nomeCliente.get(a.clienteId)}</span>}
            {a.usuario && <span>Usuário: <code>{a.usuario}</code></span>}
            {a.endereco && <span className="secundario">{a.endereco}</span>}
            <span>Senha: <code data-testid={`senha-${a.rotulo}`}>{revelado[a.id] ?? "••••••••"}</code></span>
            <div className="linha-botoes">
              {revelado[a.id] === undefined
                ? <button className="botao-link" onClick={() => revelar(a.id)}>Mostrar</button>
                : <button className="botao-link" onClick={() => navigator.clipboard?.writeText(revelado[a.id]).then(() => executar(async () => 1, "Copiada. Cole e depois limpe a área de transferência."))}>Copiar</button>}
              <BotaoConfirmar rotulo="Remover" classe="botao-link" confirmacao="Remover acesso" aoConfirmar={() => executar(() => servicos.cofre.remover(a.id))} />
            </div>
          </li>
        ))}
      </ul>
      {clienteId && (
        <section className="cartao">
          <h2>Guardar acesso</h2>
          <Campo rotulo="Nome do acesso"><input value={novo.rotulo} onChange={(e) => setNovo({ ...novo, rotulo: e.target.value })} placeholder="Ex.: Wi-Fi da loja, Gravador" /></Campo>
          <div className="grade-2">
            <Campo rotulo="Usuário"><input autoComplete="off" value={novo.usuario} onChange={(e) => setNovo({ ...novo, usuario: e.target.value })} /></Campo>
            <Campo rotulo="Senha"><input type="password" autoComplete="new-password" value={novo.senha} onChange={(e) => setNovo({ ...novo, senha: e.target.value })} /></Campo>
          </div>
          <Campo rotulo="Endereço (IP, site ou rede)"><input value={novo.endereco} onChange={(e) => setNovo({ ...novo, endereco: e.target.value })} /></Campo>
          {dados.ativos.length > 0 && (
            <Campo rotulo="Equipamento">
              <select value={novo.ativoId} onChange={(e) => setNovo({ ...novo, ativoId: e.target.value })}>
                <option value="">Nenhum</option>
                {dados.ativos.map((a) => <option key={a.id} value={a.id}>{a.codigo} · {a.nome}</option>)}
              </select>
            </Campo>
          )}
          <button className="botao" onClick={async () => {
            const { ativoId, ...c } = novo;
            const ok = await executar(() => servicos.cofre.salvar({ ...c, clienteId, ...(ativoId ? { ativoId } : {}) }), "Acesso guardado no cofre.");
            if (ok) setNovo({ ...VAZIO, ativoId: "" });
          }}>Guardar no cofre</button>
        </section>
      )}
      <section className="cartao">
        {!troca ? <button className="botao-link" onClick={() => setTroca({ atual: "", nova: "" })}>Trocar a senha mestra</button> : (
          <>
            <Campo rotulo="Senha mestra atual"><input type="password" value={troca.atual} onChange={(e) => setTroca({ ...troca, atual: e.target.value })} /></Campo>
            <Campo rotulo="Nova senha mestra"><input type="password" autoComplete="new-password" value={troca.nova} onChange={(e) => setTroca({ ...troca, nova: e.target.value })} /></Campo>
            <button className="botao" onClick={async () => { if ((await executar(() => servicos.cofre.trocarSenha(troca.atual, troca.nova), "Senha mestra trocada.")) !== undefined) setTroca(undefined); }}>Trocar</button>
          </>
        )}
      </section>
    </>
  );
}
