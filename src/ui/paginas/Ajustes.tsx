import { AgentesMonitoramento } from "./Monitoramento";
import { useRef, useState } from "react";
import { CATEGORIAS_CATALOGO, type CategoriaCatalogo } from "../../domain/catalogo";
import { TIPOS_NO, type TipoNo } from "../../domain/diagrama";
import { BotaoConfirmar } from "../componentes";
import { modoNuvem } from "../../composition";
import { baixarArquivo } from "../../infra/foto";
import { Cabecalho, dataBR } from "../componentes";
import { useCarregar, useExecutar, useSessao } from "../contexto";

export function Ajustes() {
  const { servicos, sincronizador, sincronizacao, sincronizarAgora, organizacaoNome, sair } = useSessao();
  const pendencias = useCarregar(() => (sincronizador ? sincronizador.pendentes() : Promise.resolve([])));
  const auditoria = useCarregar(async () => (await servicos.auditoria.listar()).slice(0, 30));

  return (
    <>
      <Cabecalho titulo="Ajustes" />
      <section className="cartao">
        <h2>Onde ficam os dados</h2>
        <p>{modoNuvem ? `Nuvem (Supabase) · organização ${organizacaoNome}. Uma cópia fica no aparelho para trabalhar sem internet.` : "Só neste aparelho. Configure o Supabase para usar a nuvem e mais de um aparelho."}</p>
        {sincronizador && (
          <>
            <p>
              {sincronizacao.offline ? "Sem internet: as alterações ficam guardadas e sobem sozinhas quando a conexão voltar." : `Pendências de envio: ${sincronizacao.pendentes}.`}
            </p>
            {pendencias?.some((p) => p.ultimoErro) && (
              <ul className="lista-simples">
                {pendencias.filter((p) => p.ultimoErro).map((p) => <li key={p.id}><small>{p.colecao} · {p.tentativas} tentativa(s): {p.ultimoErro}</small></li>)}
              </ul>
            )}
            <button className="botao" disabled={sincronizacao.emAndamento} onClick={sincronizarAgora}>Sincronizar agora</button>
          </>
        )}
        {sair && <button className="botao secundario" onClick={sair}>Sair</button>}
      </section>
      <Orcamentos />
      <CatalogoNetbox />
      <AgentesMonitoramento />
      <section className="cartao">
        <h2>Cofre de senhas</h2>
        <p className="secundario">Senhas dos clientes cifradas com a sua senha mestra.</p>
        <a className="botao secundario" href="#/cofre">🔒 Abrir o cofre</a>
      </section>
      <section className="cartao">
        <h2>Modelos de etapas</h2>
        <ul className="lista-simples">
          {servicos.projetos.modelos().map((m) => <li key={m.id}><b>{m.frente}</b>: {m.etapas.map((e) => e.nome).join(" › ")}</li>)}
        </ul>
      </section>
      <section className="cartao">
        <h2>Atividade recente</h2>
        <p className="dica">A trilha registra ações e números, nunca dados pessoais.</p>
        <ul className="lista-simples auditoria">
          {auditoria?.map((e) => <li key={e.id}><small>{dataBR(e.quando)} {e.quando.slice(11, 16)}</small> {e.acao}{e.detalhe ? ` · ${e.detalhe}` : ""}</li>)}
        </ul>
      </section>
    </>
  );
}

/** Troca de clientes com o sistema de orçamentos, por arquivo (nenhum sistema chama o outro). */
function Orcamentos() {
  const { servicos, avisar } = useSessao();
  const executar = useExecutar();
  const arquivo = useRef<HTMLInputElement>(null);
  return (
    <section className="cartao">
      <h2>Sistema de orçamentos</h2>
      <p className="secundario">
        Os clientes são reconhecidos pelo CNPJ (empresas) ou pelo vínculo criado na primeira troca. Nada é apagado nem sobrescrito: só entra o que falta.
      </p>
      <input
        ref={arquivo}
        type="file"
        accept="application/json,.json"
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          const r = await executar(async () => servicos.clientes.importarDoOrcamento(await f.text()));
          if (r) alertaResumo(r);
        }}
      />
      <div className="linha-botoes coluna">
        <button className="botao secundario" onClick={() => arquivo.current?.click()}>Trazer clientes do backup do orçamento</button>
        <button
          className="botao secundario"
          onClick={async () => {
            const r = await executar(() => servicos.clientes.arquivoParaOrcamento());
            if (!r) return;
            if (r.quantidade === 0) return avisarNada();
            baixarArquivo(`clientes-para-orcamento-${new Date().toISOString().slice(0, 10)}.json`, r.conteudo, "application/json");
          }}
        >
          Gerar arquivo de clientes novos para o orçamento
        </button>
      </div>
      <p className="dica">No orçamento: Empresa → “Restaurar backup” e escolha o arquivo gerado. CPF não vai junto; o orçamento pede quando precisar do contrato.</p>
    </section>
  );

  function alertaResumo(r: { novos: number; vinculados: number; ignorados: number }) {
    avisar({ tipo: "ok", texto: `Clientes: ${r.novos} novo(s), ${r.vinculados} reconhecido(s), ${r.ignorados} ignorado(s).` });
  }
  function avisarNada() {
    avisar({ tipo: "info", texto: "Todos os clientes já estão no orçamento." });
  }
}

/** Modelos da NetBox Device Type Library (YAML, licença CC0) para o catálogo de itens. */
function CatalogoNetbox() {
  const { servicos, avisar } = useSessao();
  const executar = useExecutar();
  const arquivo = useRef<HTMLInputElement>(null);
  const [categoria, setCategoria] = useState<CategoriaCatalogo>("Rede");
  const [tipoNo, setTipoNo] = useState<TipoNo | "">("switch_poe");
  const lista = useCarregar(() => servicos.catalogo.listar(), []);
  return (
    <section className="cartao">
      <h2>Catálogo do NetBox</h2>
      <p className="secundario">Baixe o arquivo .yaml do modelo em github.com/netbox-community/devicetype-library (pasta device-types/fabricante) e importe aqui. Ele aparece na busca de itens do projeto.</p>
      <div className="grade-2">
        <label className="campo"><span className="rotulo-campo">Categoria</span>
          <select value={categoria} onChange={(e) => setCategoria(e.target.value as CategoriaCatalogo)}>
            {CATEGORIAS_CATALOGO.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="campo"><span className="rotulo-campo">Aparelho no diagrama</span>
          <select value={tipoNo} onChange={(e) => setTipoNo(e.target.value as TipoNo | "")}>
            <option value="">Nenhum</option>
            {Object.entries(TIPOS_NO).map(([k, v]) => <option key={k} value={k}>{v.nome}</option>)}
          </select>
        </label>
      </div>
      <input ref={arquivo} type="file" accept=".yaml,.yml" hidden data-testid="entrada-netbox" onChange={async (e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        let objeto: unknown;
        try {
          objeto = (await import("yaml")).parse(await f.text());
        } catch {
          avisar({ tipo: "erro", texto: "Não consegui ler este YAML." });
          return;
        }
        await executar(() => servicos.catalogo.importarNetbox(objeto, { categoria, ...(tipoNo ? { tipoNo } : {}) }), "Modelo incluído no catálogo.");
      }} />
      <button className="botao secundario" onClick={() => arquivo.current?.click()}>Importar modelo (.yaml)</button>
      {lista && lista.length > 0 && (
        <ul className="lista-simples">
          {lista.map((i) => (
            <li key={i.id}>
              <b>{i.fabricante} {i.modelo}</b>{i.codigo ? ` · ${i.codigo}` : ""} <small className="secundario">{i.categoria} · {i.especificacoes}</small>{" "}
              <BotaoConfirmar rotulo="Tirar" confirmacao="Tirar do catálogo" aoConfirmar={() => executar(() => servicos.catalogo.remover(i.id))} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
