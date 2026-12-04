import { useEffect, useState } from "react";
import type { Associacao, Usuario } from "../application/portas";
import { aceitarConvites, autenticacao, CONTEXTO_LOCAL, criarPortalCliente, montarSessao, type Sessao } from "../composition";
import simbolo from "../assets/simbolo-elitech.png";
import { ProvedorSessao, useRota, useSessao } from "./contexto";
import { Login } from "./paginas/Login";
import { Projetos } from "./paginas/Projetos";
import { NovoProjeto } from "./paginas/NovoProjeto";
import { PaginaProjeto } from "./paginas/Projeto";
import { PaginaEtapa } from "./paginas/Etapa";
import { Clientes } from "./paginas/Clientes";
import { PaginaCliente } from "./paginas/Cliente";
import { Calculadoras } from "./paginas/Calculadoras";
import { PaginaRacks } from "./paginas/Racks";
import { PaginaDiagrama } from "./paginas/Diagrama";
import { PaginaPlantas } from "./paginas/Planta";
import { AbrirPorEtiqueta, PaginaAtivo, PaginaAtivos } from "./paginas/Ativos";
import { CALCULADORAS } from "../domain/calculos";
import { Ajustes } from "./paginas/Ajustes";
import { Portal } from "./paginas/Portal";
import { PaginaCofre } from "./paginas/Cofre";
import { PaginaMonitoramento } from "./paginas/Monitoramento";
import { NovoChamado, PaginaChamado, PaginaChamados, PaginaPlanos } from "./paginas/Chamados";

type Estado =
  | { fase: "carregando" }
  | { fase: "login" }
  | { fase: "sem-acesso"; usuario: Usuario }
  | { fase: "portal"; organizacao: string; organizacaoId: string }
  | { fase: "pronto"; sessao: Sessao; organizacao: string };

/** Sem Supabase abre direto (dados no aparelho). Com Supabase, exige login e uma organização. */
export function App() {
  const [estado, setEstado] = useState<Estado>({ fase: "carregando" });

  useEffect(() => {
    if (!autenticacao) {
      montarSessao(CONTEXTO_LOCAL).then((sessao) => setEstado({ fase: "pronto", sessao, organizacao: "Neste aparelho" }));
      return;
    }
    const abrir = async (usuario: Usuario | null) => {
      if (!usuario) return setEstado({ fase: "login" });
      await aceitarConvites(); // convite ao portal com e-mail confirmado vira acesso
      const todas = await autenticacao!.associacoes();
      const equipe = todas.filter((a: Associacao) => a.papel !== "cliente");
      const comoCliente = todas.find((a: Associacao) => a.papel === "cliente");
      if (equipe.length === 0 && comoCliente)
        return setEstado({ fase: "portal", organizacao: comoCliente.organizacaoNome, organizacaoId: comoCliente.organizacaoId });
      if (equipe.length === 0) return setEstado({ fase: "sem-acesso", usuario });
      const escolhida = equipe.find((a) => a.organizacaoId === localStorage.getItem("elitech-projetos:organizacao")) ?? equipe[0];
      const sessao = await montarSessao({ organizacaoId: escolhida.organizacaoId, usuarioId: usuario.id });
      setEstado({ fase: "pronto", sessao, organizacao: escolhida.organizacaoNome });
    };
    autenticacao.usuarioAtual().then(abrir);
    return autenticacao.aoMudar((u) => {
      if (!u) setEstado({ fase: "login" });
    });
  }, []);

  if (estado.fase === "carregando") return <p className="carregando">Carregando…</p>;
  if (estado.fase === "login") return <Login autenticacao={autenticacao!} aoEntrar={() => location.reload()} />;
  if (estado.fase === "portal")
    return <Portal portal={criarPortalCliente(estado.organizacaoId)!} organizacao={estado.organizacao} sair={() => autenticacao!.sair()} />;
  if (estado.fase === "sem-acesso")
    return (
      <main className="tela-login">
        <div className="cartao caixa-login">
          <img src={simbolo} alt="Elitech" />
          <h1>Acesso não liberado</h1>
          <p>O usuário {estado.usuario.email} ainda não faz parte de uma equipe. Fale com o administrador.</p>
          <button className="botao secundario" onClick={() => autenticacao!.sair()}>Sair</button>
        </div>
      </main>
    );
  return (
    <ProvedorSessao sessao={estado.sessao} organizacaoNome={estado.organizacao} sair={autenticacao ? () => autenticacao!.sair() : undefined}>
      <Moldura />
    </ProvedorSessao>
  );
}

function Conteudo({ rota }: { rota: string }) {
  const [a, b, c, d] = rota.split("/").filter(Boolean);
  if (a === "projetos" && b === "novo") return <NovoProjeto />;
  if (a === "projetos" && b && c === "etapas" && d) return <PaginaEtapa projetoId={b} etapaId={d} />;
  if (a === "projetos" && b) return <PaginaProjeto id={b} aba={c} />;
  if (a === "clientes" && b) return <PaginaCliente id={b} />;
  if (a === "clientes") return <Clientes />;
  if (a === "ajustes") return <Ajustes />;
  if (a === "cofre") return <PaginaCofre clienteId={b} />;
  if (a === "monitoramento") return <PaginaMonitoramento />;
  if (a === "chamados" && b === "novo") return <NovoChamado ativoId={c} />;
  if (a === "chamados" && b === "planos") return <PaginaPlanos />;
  if (a === "chamados" && b) return <PaginaChamado id={b} />;
  if (a === "chamados") return <PaginaChamados />;
  if (a === "a" && b) return <AbrirPorEtiqueta codigo={b} />;
  if (a === "ativos" && b === "projeto" && c) return <PaginaAtivos projetoId={c} />;
  if (a === "ativos" && b) return <PaginaAtivo id={b} />;
  if (a === "ativos") return <PaginaAtivos />;
  if (a === "plantas" && b) return <PaginaPlantas projetoId={b} plantaId={c} />;
  if (a === "diagrama" && b) return <PaginaDiagrama projetoId={b} />;
  if (a === "racks" && b) return <PaginaRacks projetoId={b} />;
  if (a === "calculadoras") return b && b in CALCULADORAS ? <Calculadoras tipo={b} /> : <Calculadoras projetoId={b} tipo={c} />;
  return <Projetos />;
}

const MENU = [
  { rota: "/", rotulo: "Projetos", icone: "▦" },
  { rota: "/clientes", rotulo: "Clientes", icone: "☺" },
  { rota: "/chamados", rotulo: "Chamados", icone: "☎" },
  { rota: "/ativos", rotulo: "Ativos", icone: "▣" },
  { rota: "/calculadoras", rotulo: "Cálculos", icone: "∑" },
  { rota: "/ajustes", rotulo: "Ajustes", icone: "⚙" },
];

function Moldura() {
  const rota = useRota();
  const { sincronizador, sincronizacao } = useSessao();
  const ativo = (r: string) => (r === "/" ? rota === "/" || rota.startsWith("/projetos") : rota.startsWith(r));
  return (
    <div className="moldura">
      <header className="topo">
        <a href="#/" className="marca">
          <img src={simbolo} alt="" />
          <span>
            <b className="eli">ELI</b>
            <b className="tech">TECH</b> <small>Projetos</small>
          </span>
        </a>
        {sincronizador && (
          <a href="#/ajustes" className={`selo-sinc ${sincronizacao.offline ? "offline" : sincronizacao.pendentes ? "pendente" : "ok"}`}>
            {sincronizacao.offline ? "Sem internet" : sincronizacao.emAndamento ? "Enviando…" : sincronizacao.pendentes ? `${sincronizacao.pendentes} a enviar` : "Em dia"}
          </a>
        )}
      </header>
      <main className="conteudo">
        <Conteudo rota={rota} />
      </main>
      <nav className="menu-inferior" aria-label="Menu principal">
        {MENU.map((m) => (
          <a key={m.rota} href={`#${m.rota}`} className={ativo(m.rota) ? "ativo" : ""}>
            <span aria-hidden>{m.icone}</span>
            {m.rotulo}
          </a>
        ))}
      </nav>
    </div>
  );
}
