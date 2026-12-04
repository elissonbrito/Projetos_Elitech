import { useState } from "react";
import { formatarCnpj } from "../../domain/cnpj";
import { Cabecalho, Vazio } from "../componentes";
import { ir, useCarregar, useSessao } from "../contexto";
import { FormCliente } from "../FormCliente";

export function Clientes() {
  const { servicos } = useSessao();
  const clientes = useCarregar(() => servicos.clientes.listar());
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState(false);
  const termo = busca.toLowerCase();
  const soDigitos = busca.replace(/[^0-9a-z]/gi, "").toUpperCase();
  const lista =
    clientes?.filter(
      (c) =>
        c.nome.toLowerCase().includes(termo) ||
        c.empresa?.razaoSocial.toLowerCase().includes(termo) ||
        (soDigitos.length >= 4 && c.empresa?.cnpj.includes(soDigitos)),
    ) ?? [];

  return (
    <>
      <Cabecalho titulo="Clientes">
        <button className="botao" onClick={() => setAberto(!aberto)}>+ Novo</button>
      </Cabecalho>
      {aberto && <FormCliente completo aoCancelar={() => setAberto(false)} aoSalvar={(c) => ir(`/clientes/${c.id}`)} />}
      <input className="busca" type="search" placeholder="Buscar por nome, razão social ou CNPJ…" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar cliente" />
      {clientes && lista.length === 0 && <Vazio>Nenhum cliente encontrado.</Vazio>}
      <ul className="lista-cartoes">
        {lista.map((c) => (
          <li key={c.id}>
            <a className="cartao" href={`#/clientes/${c.id}`}>
              <strong>{c.nome}</strong>
              <span className="secundario">
                {[c.empresa && `CNPJ ${formatarCnpj(c.empresa.cnpj)}`, c.telefone, c.email].filter(Boolean).join(" · ") || "Sem contato"}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}
