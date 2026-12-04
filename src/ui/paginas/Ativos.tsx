import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { NOMES_ACESSO, NOMES_STATUS_ATIVO, diasDeGarantia, type Ativo, type StatusAtivo, type TipoAcesso } from "../../domain/ativo";
import { TIPOS_NO, type TipoNo } from "../../domain/diagrama";
import { baixarArquivo } from "../../infra/foto";
import { AcaoComTexto, Cabecalho, Campo, Vazio, dataBR } from "../componentes";
import { ir, useCarregar, useExecutar, useSessao } from "../contexto";

/** Endereço que vai no QR: abre o app direto na ficha do ativo. */
export const enderecoDoAtivo = (codigo: string) => `${location.origin}${location.pathname}#/a/${codigo}`;

const baixarEtiquetas = async (lista: Ativo[]) => {
  const { gerarEtiquetas } = await import("../../pdf/etiquetas");
  baixarArquivo(`etiquetas-${new Date().toISOString().slice(0, 10)}.pdf`, await gerarEtiquetas(lista, enderecoDoAtivo), "application/pdf");
};

/** Lista de ativos (de todos ou de um projeto), busca por etiqueta e entradas/saídas. */
export function PaginaAtivos({ projetoId }: { projetoId?: string }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const dados = useCarregar(async () => {
    const [ativos, clientes, vencendo, projeto] = await Promise.all([
      servicos.ativos.listar(projetoId ? { projetoId } : {}),
      servicos.clientes.listar(),
      servicos.ativos.garantiaVencendo(30),
      projetoId ? servicos.projetos.obter(projetoId) : Promise.resolve(undefined),
    ]);
    return { ativos, nomeCliente: new Map(clientes.map((c) => [c.id, c.nome])), vencendo, projeto };
  }, [projetoId]);
  const [busca, setBusca] = useState("");
  const [novo, setNovo] = useState(false);
  const nmap = useRef<HTMLInputElement>(null);
  if (!dados) return <p className="carregando">Carregando…</p>;
  const { ativos, nomeCliente, vencendo, projeto } = dados;
  const t = busca.trim().toLowerCase();
  const lista = ativos.filter((a) => !t || [a.codigo, a.nome, a.numeroSerie, a.ip, a.mac, a.modelo].some((v) => v.toLowerCase().includes(t)));

  return (
    <>
      <Cabecalho titulo={projeto ? "Ativos do projeto" : "Ativos"} voltar={projeto ? `/projetos/${projeto.id}/itens` : undefined}>
        {projeto && <button className="botao" onClick={() => setNovo(!novo)}>+ Novo</button>}
      </Cabecalho>
      {projeto && <p className="secundario">{projeto.numero} · {projeto.titulo}</p>}
      {!projeto && vencendo.length > 0 && (
        <section className="cartao">
          <h2>Garantia vencendo (30 dias)</h2>
          <ul className="lista-simples">{vencendo.map((a) => <li key={a.id}><a href={`#/ativos/${a.id}`}>{a.codigo} · {a.nome}</a> <small className="alerta">{dataBR(a.garantiaAte!)}</small></li>)}</ul>
        </section>
      )}
      {novo && projeto && <NovoAtivo clienteId={projeto.clienteId} localId={projeto.localId} projetoId={projeto.id} />}
      <form className="linha-campo sem-margem" onSubmit={async (e) => {
        e.preventDefault();
        const a = await executar(() => servicos.ativos.porCodigo(busca));
        if (a) ir(`/ativos/${a.id}`);
      }}>
        <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Etiqueta (AT-0001), nome, série, IP, MAC…" aria-label="Buscar ativo" />
        <button className="botao secundario">Abrir</button>
      </form>
      <p className="dica">Para abrir pelo QR, aponte a câmera do celular para a etiqueta.</p>
      {lista.length === 0 && <Vazio>Nenhum ativo.</Vazio>}
      <ul className="lista-cartoes">
        {lista.map((a) => (
          <li key={a.id}>
            <a className="cartao" href={`#/ativos/${a.id}`}>
              <div className="linha-topo"><span className="numero">{a.codigo}</span><span className={`chip ${a.status === "ativo" ? "" : "alerta"}`}>{NOMES_STATUS_ATIVO[a.status]}</span></div>
              <strong><span style={{ color: TIPOS_NO[a.tipo].cor }}>{TIPOS_NO[a.tipo].icone}</span> {a.nome}</strong>
              <span className="secundario">{[nomeCliente.get(a.clienteId), a.modelo, a.ip].filter(Boolean).join(" · ")}</span>
            </a>
          </li>
        ))}
      </ul>
      <section className="cartao linha-botoes coluna">
        {projeto && (
          <>
            <button className="botao secundario" onClick={async () => { const n = await executar(() => servicos.ativos.doDiagrama(projeto.id)); if (n !== undefined) executar(async () => n, n ? `${n} ativo(s) criados a partir do diagrama.` : "Nada novo no diagrama."); }}>Criar ativos a partir do diagrama</button>
            <input ref={nmap} type="file" accept=".xml,.csv,.json,text/xml,application/xml,text/csv,application/json" hidden data-testid="entrada-nmap" onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              const r = await executar(async () => servicos.ativos.importarVarredura(await f.text(), { clienteId: projeto.clienteId, localId: projeto.localId, projetoId: projeto.id }));
              if (r) executar(async () => r, `Varredura do ${r.origem}: ${r.novos} novo(s), ${r.atualizados} atualizado(s).`);
            }} />
            <button className="botao secundario" onClick={() => nmap.current?.click()}>Importar varredura (Nmap XML ou Fing CSV/JSON)</button>
          </>
        )}
        <button className="botao secundario" disabled={!lista.length} onClick={() => baixarEtiquetas(lista)}>Etiquetas QR (PDF, A4 70 × 37 mm)</button>
        <button className="botao secundario" disabled={!lista.length} onClick={async () => {
          const csv = await executar(() => servicos.ativos.inventarioCsv(projetoId ? { projetoId } : {}));
          if (csv) baixarArquivo(`inventario-${new Date().toISOString().slice(0, 10)}.csv`, csv, "text/csv");
        }}>Inventário CSV (Snipe-IT)</button>
        <button className="botao secundario" disabled={!lista.length} onClick={async () => {
          const r = await executar(() => servicos.ativos.netboxCsv(projetoId ? { projetoId } : {}));
          if (!r) return;
          const dia = new Date().toISOString().slice(0, 10);
          baixarArquivo(`netbox-aparelhos-${dia}.csv`, r.dispositivos, "text/csv");
          baixarArquivo(`netbox-ips-${dia}.csv`, r.ips, "text/csv");
        }}>NetBox (aparelhos e IPs, CSV)</button>
      </section>
      <p className="dica">NetBox: antes de importar, cadastre lá os fabricantes, modelos, funções e o site com os mesmos nomes.</p>
      {projeto && <p className="dica">Nmap: rode <code>nmap -sn -oX varredura.xml 192.168.0.0/24</code> na rede do cliente. Fing: exporte a lista de aparelhos em CSV ou JSON. Os nomes dos aparelhos são descartados (costumam ter nome de pessoa).</p>}
    </>
  );
}

function NovoAtivo(p: { clienteId: string; localId: string; projetoId: string }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const [d, setD] = useState({ tipo: "camera" as TipoNo, nome: "", fabricante: "", modelo: "", numeroSerie: "" });
  return (
    <section className="caixa-acao">
      <div className="grade-2">
        <Campo rotulo="Tipo">
          <select value={d.tipo} onChange={(e) => setD({ ...d, tipo: e.target.value as TipoNo })}>
            {Object.entries(TIPOS_NO).map(([k, v]) => <option key={k} value={k}>{v.nome}</option>)}
          </select>
        </Campo>
        <Campo rotulo="Nome"><input value={d.nome} onChange={(e) => setD({ ...d, nome: e.target.value })} placeholder="Ex.: Câmera entrada" /></Campo>
        <Campo rotulo="Fabricante"><input value={d.fabricante} onChange={(e) => setD({ ...d, fabricante: e.target.value })} /></Campo>
        <Campo rotulo="Modelo"><input value={d.modelo} onChange={(e) => setD({ ...d, modelo: e.target.value })} /></Campo>
      </div>
      <Campo rotulo="Nº de série"><input value={d.numeroSerie} onChange={(e) => setD({ ...d, numeroSerie: e.target.value })} /></Campo>
      <button className="botao" onClick={async () => { const a = await executar(() => servicos.ativos.cadastrar({ ...p, ...d }), "Ativo cadastrado."); if (a) ir(`/ativos/${a.id}`); }}>Salvar ativo</button>
    </section>
  );
}

/** Abre pelo QR: /a/AT-0001 → ficha. */
export function AbrirPorEtiqueta({ codigo }: { codigo: string }) {
  const { servicos } = useSessao();
  const [erro, setErro] = useState("");
  useEffect(() => {
    servicos.ativos.porCodigo(decodeURIComponent(codigo)).then((a) => ir(`/ativos/${a.id}`), (e: Error) => setErro(e.message));
  }, [servicos, codigo]);
  return erro ? <Vazio>{erro}</Vazio> : <p className="carregando">Abrindo {codigo}…</p>;
}

export function PaginaAtivo({ id }: { id: string }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const a = useCarregar(() => servicos.ativos.obter(id), [id]);
  const [qr, setQr] = useState("");
  const [d, setD] = useState<Record<string, string>>({});
  useEffect(() => { if (a) QRCode.toDataURL(enderecoDoAtivo(a.codigo), { margin: 1, width: 360 }).then(setQr); }, [a]);
  useEffect(() => { if (a) setD({ nome: a.nome, fabricante: a.fabricante, modelo: a.modelo, numeroSerie: a.numeroSerie, mac: a.mac, ip: a.ip, firmware: a.firmware, instaladoEm: a.instaladoEm ?? "", garantiaAte: a.garantiaAte ?? "", observacoes: a.observacoes }); }, [a]);
  if (!a) return <p className="carregando">Carregando…</p>;
  const dias = diasDeGarantia(a, new Date().toISOString().slice(0, 10));
  const campo = (k: string, rotulo: string, tipo = "text") => <Campo rotulo={rotulo}><input type={tipo} value={d[k] ?? ""} onChange={(e) => setD({ ...d, [k]: e.target.value })} /></Campo>;
  const mudou = Object.entries(d).some(([k, v]) => v !== ((a as unknown as Record<string, string | undefined>)[k] ?? ""));

  return (
    <>
      <Cabecalho titulo={a.codigo} voltar={a.projetoId ? `/ativos/projeto/${a.projetoId}` : "/ativos"} />
      <section className="cartao ficha-ativo">
        {qr && <img src={qr} alt={`QR da etiqueta ${a.codigo}`} className="qr" />}
        <div>
          <strong>{TIPOS_NO[a.tipo].icone} {a.nome}</strong>
          <p className="secundario">{TIPOS_NO[a.tipo].nome} · {NOMES_STATUS_ATIVO[a.status]}</p>
          {dias !== undefined && <p className={dias <= 30 ? "alerta" : "secundario"}>{dias < 0 ? "Garantia vencida" : `Garantia: ${dias} dia(s)`}</p>}
          <button className="botao-link" onClick={() => baixarEtiquetas([a])}>Imprimir etiqueta</button>{" · "}
          <a className="botao-link" href={`#/cofre/${a.clienteId}`}>Senhas (cofre)</a>{" · "}
          <a className="botao-link" href={`#/chamados/novo/${a.id}`}>Abrir chamado</a>
        </div>
      </section>
      <section className="cartao">
        <h2>Dados técnicos</h2>
        {campo("nome", "Nome")}
        <div className="grade-2">
          {campo("fabricante", "Fabricante")}{campo("modelo", "Modelo")}
          {campo("numeroSerie", "Nº de série")}{campo("firmware", "Firmware")}
          {campo("ip", "IP")}{campo("mac", "MAC")}
          {campo("instaladoEm", "Instalado em", "date")}{campo("garantiaAte", "Garantia até", "date")}
        </div>
        <Campo rotulo="Observações" dica="Senhas não: elas vão para o cofre (fase 6)."><textarea rows={2} value={d.observacoes ?? ""} onChange={(e) => setD({ ...d, observacoes: e.target.value })} /></Campo>
        {mudou && <button className="botao" onClick={() => executar(() => servicos.ativos.editar(a.id, d), "Ativo atualizado.")}>Salvar</button>}
      </section>
      <RedeEAcesso ativo={a} />
      <section className="cartao">
        <h2>Histórico</h2>
        <ul className="lista-simples">{[...a.historico].reverse().map((h, i) => <li key={i}><small>{dataBR(h.quando)}</small> {h.evento}</li>)}</ul>
        <div className="linha-botoes">
          <AcaoComTexto rotulo="Registrar serviço" pergunta="O que foi feito?" confirmar="Registrar" aoConfirmar={(t) => executar(() => servicos.ativos.registrarEvento(a.id, t))} />
          {(["manutencao", "substituido", "descartado"] as StatusAtivo[]).filter((s) => s !== a.status).map((s) => (
            <AcaoComTexto key={s} rotulo={NOMES_STATUS_ATIVO[s]} pergunta="Motivo" confirmar="Confirmar" aoConfirmar={(m) => executar(() => servicos.ativos.mudarStatus(a.id, s, m))} />
          ))}
          {a.status !== "ativo" && <button className="botao secundario" onClick={() => executar(() => servicos.ativos.mudarStatus(a.id, "ativo"))}>Voltou a funcionar</button>}
        </div>
      </section>
    </>
  );
}

/** VLAN e acesso remoto (só o identificador; senha e chave ficam no cofre). */
function RedeEAcesso({ ativo: a }: { ativo: Ativo }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const inicial = { vlan: a.vlan ? String(a.vlan) : "", tipo: (a.acesso?.tipo ?? "") as TipoAcesso | "", identificador: a.acesso?.identificador ?? "" };
  const [d, setD] = useState(inicial);
  useEffect(() => setD(inicial), [a.atualizadoEm]); // eslint-disable-line react-hooks/exhaustive-deps
  const mudou = JSON.stringify(d) !== JSON.stringify(inicial);
  return (
    <section className="cartao">
      <h2>Rede e acesso remoto</h2>
      <div className="grade-2">
        <Campo rotulo="VLAN"><input inputMode="numeric" value={d.vlan} onChange={(e) => setD({ ...d, vlan: e.target.value.replace(/\D/g, "") })} placeholder="1 a 4094" /></Campo>
        <Campo rotulo="Acesso remoto">
          <select value={d.tipo} onChange={(e) => setD({ ...d, tipo: e.target.value as TipoAcesso | "" })}>
            <option value="">Nenhum</option>
            {Object.entries(NOMES_ACESSO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Campo>
      </div>
      {d.tipo && (
        <Campo rotulo="Identificador" dica="Nome do nó, ID do RustDesk ou IP da VPN. Senha e chave privada vão no cofre.">
          <input value={d.identificador} maxLength={100} onChange={(e) => setD({ ...d, identificador: e.target.value })} />
        </Campo>
      )}
      {mudou && (
        <button className="botao" onClick={() => executar(() => servicos.ativos.editar(a.id, {
          vlan: d.vlan ? Number(d.vlan) : null,
          acesso: d.tipo ? { tipo: d.tipo, identificador: d.identificador } : null,
        }), "Rede e acesso salvos.")}>Salvar rede e acesso</button>
      )}
    </section>
  );
}
