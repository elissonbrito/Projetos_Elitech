import { useState } from "react";
import type { Autenticacao } from "../../application/portas";
import simbolo from "../../assets/simbolo-elitech.png";

export function Login(p: { autenticacao: Autenticacao; aoEntrar: () => void }) {
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);
  return (
    <main className="tela-login">
      <form
        className="cartao caixa-login"
        onSubmit={async (e) => {
          e.preventDefault();
          setEnviando(true);
          setErro("");
          try {
            await p.autenticacao.entrar(email.trim(), senha);
            p.aoEntrar();
          } catch {
            setErro("E-mail ou senha incorretos.");
          } finally {
            setEnviando(false);
          }
        }}
      >
        <img src={simbolo} alt="Elitech" />
        <h1>Elitech Projetos</h1>
        <label className="campo">
          <span>E-mail</span>
          <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="campo">
          <span>Senha</span>
          <input type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
        </label>
        {erro && <p className="erro">{erro}</p>}
        <button className="botao" disabled={enviando}>{enviando ? "Entrando…" : "Entrar"}</button>
      </form>
    </main>
  );
}
