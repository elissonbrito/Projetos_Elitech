import { useState } from "react";
import type { DadosCnpj } from "../application/portas";
import { BASES_LEGAIS, type BaseLegal, type Cliente } from "../domain/cliente";
import { formatarCnpj, validarCnpj } from "../domain/cnpj";
import { Campo } from "./componentes";
import { useExecutar, useSessao } from "./contexto";

/**
 * Cadastro de cliente: pessoa física (sem CPF) ou empresa (CNPJ).
 * Com internet, o CNPJ preenche o resto pela Receita; sem internet, tudo pode ser digitado.
 */
export function FormCliente({ aoSalvar, aoCancelar, completo = false }: { aoSalvar: (c: Cliente) => void; aoCancelar?: () => void; completo?: boolean }) {
  const { servicos, sincronizacao } = useSessao();
  const executar = useExecutar();
  const [tipo, setTipo] = useState<"PF" | "PJ">("PF");
  const [cnpj, setCnpj] = useState("");
  const [receita, setReceita] = useState<DadosCnpj>();
  const [consultando, setConsultando] = useState(false);
  const [d, setD] = useState({ nome: "", razaoSocial: "", telefone: "", email: "", baseLegal: "execucao_contrato" as BaseLegal, canal: "presencial" });
  const [criarSede, setCriarSede] = useState(true);
  const semInternet = sincronizacao.offline || !navigator.onLine;

  const consultar = async () => {
    setConsultando(true);
    const r = await executar(() => servicos.clientes.consultarCnpj(cnpj));
    setConsultando(false);
    if (!r) return;
    setReceita(r);
    setCnpj(formatarCnpj(r.cnpj));
    setD((x) => ({
      ...x,
      nome: x.nome || r.nomeFantasia || r.razaoSocial,
      razaoSocial: r.razaoSocial,
      telefone: x.telefone || r.telefone,
      email: x.email || r.email,
    }));
  };

  const salvar = async () => {
    const c = await executar(
      () =>
        servicos.clientes.cadastrar(
          {
            nome: d.nome,
            telefone: d.telefone,
            email: d.email,
            baseLegal: d.baseLegal,
            canal: d.canal,
            ...(tipo === "PJ"
              ? {
                  empresa: {
                    cnpj,
                    razaoSocial: d.razaoSocial || d.nome,
                    ...(receita && { nomeFantasia: receita.nomeFantasia, situacao: receita.situacao, atividadePrincipal: receita.atividadePrincipal, consultadoEm: new Date().toISOString() }),
                  },
                }
              : {}),
          },
          tipo === "PJ" && receita && criarSede ? { enderecoSede: receita.endereco } : {},
        ),
      "Cliente cadastrado.",
    );
    if (c) aoSalvar(c);
  };

  return (
    <div className="caixa-acao">
      <div className="segmentado" role="radiogroup" aria-label="Tipo de cliente">
        <button type="button" role="radio" aria-checked={tipo === "PF"} className={tipo === "PF" ? "ativo" : ""} onClick={() => setTipo("PF")}>Pessoa física</button>
        <button type="button" role="radio" aria-checked={tipo === "PJ"} className={tipo === "PJ" ? "ativo" : ""} onClick={() => setTipo("PJ")}>Empresa (CNPJ)</button>
      </div>

      {tipo === "PJ" && (
        <>
          <Campo rotulo="CNPJ" dica={semInternet ? "Sem internet: preencha à mão. Dá para atualizar pela Receita depois, na ficha do cliente." : "Aceita também o novo CNPJ com letras."}>
            <div className="linha-campo sem-margem">
              <input value={cnpj} inputMode="text" autoCapitalize="characters" onChange={(e) => { setCnpj(e.target.value); setReceita(undefined); }} placeholder="00.000.000/0000-00" />
              <button type="button" className="botao secundario" disabled={consultando || semInternet || !validarCnpj(cnpj)} onClick={consultar}>
                {consultando ? "Buscando…" : "Buscar"}
              </button>
            </div>
          </Campo>
          {receita && (
            <div className={receita.ativa ? "dica" : "aviso-inline"}>
              <b>{receita.razaoSocial}</b> · situação <b>{receita.situacao || "não informada"}</b>
              {!receita.ativa && " — confira antes de fechar negócio."}
              {receita.atividadePrincipal && <><br /><small>{receita.atividadePrincipal}</small></>}
              {receita.endereco && (
                <label className="marcar-linha">
                  <input type="checkbox" checked={criarSede} onChange={(e) => setCriarSede(e.target.checked)} />
                  <span>Criar o local “Sede” com {receita.endereco}</span>
                </label>
              )}
            </div>
          )}
          {!receita && <Campo rotulo="Razão social"><input value={d.razaoSocial} onChange={(e) => setD({ ...d, razaoSocial: e.target.value })} /></Campo>}
        </>
      )}

      <Campo rotulo={tipo === "PJ" ? "Nome no app (fantasia)" : "Nome"}><input value={d.nome} onChange={(e) => setD({ ...d, nome: e.target.value })} /></Campo>
      <div className="grade-2">
        <Campo rotulo="Telefone"><input type="tel" value={d.telefone} onChange={(e) => setD({ ...d, telefone: e.target.value })} /></Campo>
        <Campo rotulo="E-mail"><input type="email" value={d.email} onChange={(e) => setD({ ...d, email: e.target.value })} /></Campo>
      </div>
      <Campo rotulo="Base legal (LGPD)" dica="Na dúvida, “execução de contrato”: os dados servem para o serviço pedido.">
        <select value={d.baseLegal} onChange={(e) => setD({ ...d, baseLegal: e.target.value as BaseLegal })}>
          {Object.entries(BASES_LEGAIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </Campo>
      {completo && <Campo rotulo="Como o contato chegou"><input value={d.canal} onChange={(e) => setD({ ...d, canal: e.target.value })} placeholder="presencial, WhatsApp, indicação…" /></Campo>}
      <div className="linha-botoes">
        {aoCancelar && <button type="button" className="botao secundario" onClick={aoCancelar}>Cancelar</button>}
        <button type="button" className="botao" onClick={salvar}>Salvar cliente</button>
      </div>
    </div>
  );
}
