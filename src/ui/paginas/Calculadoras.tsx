import { useEffect, useMemo, useState } from "react";
import { CALCULADORAS, COBERTURA_POR_AP_M2, FATOR_CENA, FATOR_CODEC, TAXA_BASE_MBPS, calcular, taxaEstimada, type TipoCalculo } from "../../domain/calculos";
import { ErroDeDominio } from "../../domain/erros";
import { Cabecalho, Campo } from "../componentes";
import { ir, useCarregar, useExecutar, useSessao } from "../contexto";

type Valor = string | number;
type Coluna = { chave: string; rotulo: string; numero?: boolean };
type Def = {
  campos: { chave: string; rotulo: string; opcoes?: string[] }[];
  lista?: { chave: string; rotulo: string; colunas: Coluna[]; nova: Record<string, Valor> };
  padrao: Record<string, unknown>;
};

/** Formulário de cada calculadora. Os padrões são os da prática de campo e podem ser mudados à vontade. */
const DEFS: Record<TipoCalculo, Def> = {
  cftv: {
    campos: [
      { chave: "horasPorDia", rotulo: "Horas por dia" }, { chave: "dias", rotulo: "Dias de gravação" },
      { chave: "percentualGravacao", rotulo: "% gravando (100 = contínua)" }, { chave: "margem", rotulo: "Margem (%)" },
      { chave: "canaisNvr", rotulo: "Canais do gravador" }, { chave: "bandaNvrMbps", rotulo: "Banda do gravador (Mbps)" }, { chave: "baiasNvr", rotulo: "Baias de HD" },
    ],
    lista: { chave: "cameras", rotulo: "Câmeras", colunas: [{ chave: "quantidade", rotulo: "Qtd.", numero: true }, { chave: "mbps", rotulo: "Mbps", numero: true }], nova: { quantidade: 1, mbps: 2 } },
    padrao: { cameras: [{ quantidade: 4, mbps: 2 }], horasPorDia: 24, dias: 30, percentualGravacao: 100, margem: 10, canaisNvr: 8, bandaNvrMbps: 80, baiasNvr: 1 },
  },
  poe: {
    campos: [{ chave: "orcamentoSwitchW", rotulo: "Orçamento PoE do switch (W)" }, { chave: "padraoSwitch", rotulo: "Padrão do switch", opcoes: ["af", "at", "bt3", "bt4"] }, { chave: "margemUso", rotulo: "Usar no máximo (%)" }],
    lista: { chave: "dispositivos", rotulo: "Dispositivos", colunas: [{ chave: "nome", rotulo: "Nome" }, { chave: "quantidade", rotulo: "Qtd.", numero: true }, { chave: "watts", rotulo: "W", numero: true }], nova: { nome: "Câmera", quantidade: 1, watts: 6 } },
    padrao: { dispositivos: [{ nome: "Câmera", quantidade: 4, watts: 6 }], orcamentoSwitchW: 65, padraoSwitch: "at", margemUso: 80 },
  },
  cabo: {
    campos: [{ chave: "folga", rotulo: "Folga (%)" }, { chave: "sobraPorPontaM", rotulo: "Sobra por ponta (m)" }],
    lista: { chave: "trechos", rotulo: "Trechos", colunas: [{ chave: "nome", rotulo: "Ponto" }, { chave: "metros", rotulo: "Metros", numero: true }], nova: { nome: "Ponto", metros: 20 } },
    padrao: { trechos: [{ nome: "Câmera 1", metros: 20 }], folga: 10, sobraPorPontaM: 0.5 },
  },
  dori: {
    campos: [{ chave: "resolucaoHorizontal", rotulo: "Resolução horizontal (px)" }, { chave: "hfovGraus", rotulo: "Ângulo horizontal (°)" }, { chave: "distanciaM", rotulo: "Distância até o alvo (m)" }],
    padrao: { resolucaoHorizontal: 1920, hfovGraus: 100, distanciaM: 10 },
  },
  energia: {
    campos: [
      { chave: "cargaW", rotulo: "Carga no nobreak (W)" }, { chave: "fatorPotencia", rotulo: "Fator de potência" }, { chave: "margem", rotulo: "Margem (%)" },
      { chave: "bateriaAh", rotulo: "Bateria (Ah)" }, { chave: "bateriaV", rotulo: "Bateria (V)" }, { chave: "baterias", rotulo: "Nº de baterias" }, { chave: "eficiencia", rotulo: "Eficiência (%)" },
    ],
    lista: { chave: "correntes12V", rotulo: "Consumo em 12 V", colunas: [{ chave: "quantidade", rotulo: "Qtd.", numero: true }, { chave: "amperes", rotulo: "A", numero: true }], nova: { quantidade: 1, amperes: 0.5 } },
    padrao: { cargaW: 150, fatorPotencia: 0.7, margem: 25, bateriaAh: 7, bateriaV: 12, baterias: 1, eficiencia: 80, correntes12V: [] },
  },
  wifi: {
    campos: [{ chave: "areaM2", rotulo: "Área (m²)" }, { chave: "paredes", rotulo: "Paredes", opcoes: Object.keys(COBERTURA_POR_AP_M2) }, { chave: "clientes", rotulo: "Aparelhos ao mesmo tempo" }, { chave: "clientesPorAp", rotulo: "Aparelhos por AP" }],
    padrao: { areaM2: 200, paredes: "alvenaria", clientes: 30, clientesPorAp: 30 },
  },
  rack: {
    campos: [{ chave: "organizadores", rotulo: "Organizadores (1 U cada)" }, { chave: "ventilacaoU", rotulo: "Ventilação (U)" }, { chave: "folga", rotulo: "Espaço livre (%)" }],
    lista: { chave: "equipamentos", rotulo: "Equipamentos", colunas: [{ chave: "nome", rotulo: "Nome" }, { chave: "quantidade", rotulo: "Qtd.", numero: true }, { chave: "alturaU", rotulo: "U", numero: true }], nova: { nome: "Equipamento", quantidade: 1, alturaU: 1 } },
    padrao: { equipamentos: [{ nome: "Switch", quantidade: 1, alturaU: 1 }, { nome: "Patch panel", quantidade: 1, alturaU: 1 }], organizadores: 1, ventilacaoU: 1, folga: 20 },
  },
};

const num = (v: string) => Number(v.replace(",", "."));

export function Calculadoras({ projetoId, tipo: tipoRota }: { projetoId?: string; tipo?: string }) {
  const { servicos } = useSessao();
  const executar = useExecutar();
  const projeto = useCarregar(() => (projetoId ? servicos.projetos.obter(projetoId) : Promise.resolve(undefined)), [projetoId]);
  const tipo = (tipoRota && tipoRota in CALCULADORAS ? tipoRota : "cftv") as TipoCalculo;
  const def = DEFS[tipo];
  const [entrada, setEntrada] = useState<Record<string, unknown>>(def.padrao);
  useEffect(() => setEntrada((projeto?.calculos?.[tipo]?.entrada as Record<string, unknown>) ?? DEFS[tipo].padrao), [tipo, projeto]);

  const resultado = useMemo(() => {
    try {
      return { ok: calcular(tipo, entrada) };
    } catch (e) {
      return { erro: e instanceof ErroDeDominio ? e.message : "Confira os valores." };
    }
  }, [tipo, entrada]);
  const editavel = projeto && ["levantamento", "aguardando_aprovacao", "recusado"].includes(projeto.status);
  const base = projetoId ? `/calculadoras/${projetoId}` : "/calculadoras";
  const lista = def.lista ? ((entrada[def.lista.chave] as Record<string, Valor>[]) ?? []) : [];
  const mudarLista = (linhas: Record<string, Valor>[]) => setEntrada({ ...entrada, [def.lista!.chave]: linhas });

  return (
    <>
      <Cabecalho titulo="Calculadoras" voltar={projetoId ? `/projetos/${projetoId}/itens` : undefined} />
      {projeto && <p className="secundario">Projeto {projeto.numero} · {projeto.titulo}</p>}
      <nav className="filtros">
        {(Object.keys(CALCULADORAS) as TipoCalculo[]).map((t) => (
          <a key={t} href={`#${base}/${t}`} className={t === tipo ? "ativo botao-filtro" : "botao-filtro"}>{CALCULADORAS[t].nome}</a>
        ))}
      </nav>

      <section className="cartao">
        {def.lista && (
          <>
            <h2>{def.lista.rotulo}</h2>
            <div className="linha-lista cabecalho-lista" aria-hidden="true">
              {def.lista.colunas.map((c) => <span key={c.chave} className={c.numero ? "curto" : ""}>{c.rotulo}</span>)}
              <span className="botao-icone" />
            </div>
            {lista.map((linha, i) => (
              <div key={i} className="linha-lista">
                {def.lista!.colunas.map((c) => (
                  <input key={c.chave} aria-label={`${c.rotulo} ${i + 1}`} inputMode={c.numero ? "decimal" : "text"} className={c.numero ? "curto" : ""}
                    value={String(linha[c.chave] ?? "")}
                    onChange={(e) => mudarLista(lista.map((l, j) => (j === i ? { ...l, [c.chave]: c.numero ? num(e.target.value) || e.target.value : e.target.value } : l)))} />
                ))}
                <button className="botao-icone" aria-label={`Remover linha ${i + 1}`} onClick={() => mudarLista(lista.filter((_, j) => j !== i))}>✕</button>
              </div>
            ))}
            <button className="botao-link" onClick={() => mudarLista([...lista, { ...def.lista!.nova }])}>+ Acrescentar</button>
            {tipo === "cftv" && <EstimarTaxa aoUsar={(mbps) => mudarLista([...lista, { quantidade: 1, mbps }])} />}
          </>
        )}
        <div className="grade-2">
          {def.campos.map((c) => (
            <Campo key={c.chave} rotulo={c.rotulo}>
              {c.opcoes ? (
                <select value={String(entrada[c.chave])} onChange={(e) => setEntrada({ ...entrada, [c.chave]: e.target.value })}>
                  {c.opcoes.map((o) => <option key={o}>{o}</option>)}
                </select>
              ) : (
                <input inputMode="decimal" value={String(entrada[c.chave] ?? "")} onChange={(e) => setEntrada({ ...entrada, [c.chave]: num(e.target.value) })} />
              )}
            </Campo>
          ))}
        </div>
      </section>

      <section className="cartao" aria-live="polite">
        <h2>Resultado</h2>
        {"erro" in resultado && <p className="erro">{resultado.erro}</p>}
        {resultado.ok && (
          <>
            <ul className="lista-simples resultado">
              {resultado.ok.linhas.map((l) => <li key={l.rotulo}><span>{l.rotulo}</span> <b>{l.valor}</b></li>)}
            </ul>
            {resultado.ok.alertas.map((a) => <p key={a} className="aviso-inline">{a}</p>)}
            {resultado.ok.itens.length > 0 && (
              <p className="secundario">Itens para o orçamento: {resultado.ok.itens.map((i) => `${i.quantidade} ${i.unidade} ${i.descricao}`).join(" · ")}</p>
            )}
            {projetoId && editavel && (
              <button className="botao largo" onClick={async () => {
                const ok = await executar(() => servicos.projetos.aplicarCalculo(projetoId, tipo, entrada), "Cálculo aplicado ao projeto.");
                if (ok) ir(`/projetos/${projetoId}/itens`);
              }}>Aplicar ao projeto</button>
            )}
            {projetoId && projeto && !editavel && <p className="dica">Itens travados: o cliente já aprovou. Use só para conferência.</p>}
            {!projetoId && <p className="dica">Para gerar itens, abra as calculadoras pela aba Itens de um projeto.</p>}
          </>
        )}
      </section>
    </>
  );
}

function EstimarTaxa({ aoUsar }: { aoUsar: (mbps: number) => void }) {
  const [e, setE] = useState({ megapixels: "2", codec: "H.265", fps: 15, cena: "media" });
  const mbps = taxaEstimada(e);
  return (
    <details className="caixa-acao">
      <summary>Não sei a taxa: estimar pela câmera</summary>
      <div className="grade-2">
        <Campo rotulo="Megapixels"><select value={e.megapixels} onChange={(x) => setE({ ...e, megapixels: x.target.value })}>{Object.keys(TAXA_BASE_MBPS).map((k) => <option key={k}>{k}</option>)}</select></Campo>
        <Campo rotulo="Codec"><select value={e.codec} onChange={(x) => setE({ ...e, codec: x.target.value })}>{Object.keys(FATOR_CODEC).map((k) => <option key={k}>{k}</option>)}</select></Campo>
        <Campo rotulo="Quadros por segundo"><input inputMode="numeric" value={e.fps} onChange={(x) => setE({ ...e, fps: num(x.target.value) || 1 })} /></Campo>
        <Campo rotulo="Movimento na cena"><select value={e.cena} onChange={(x) => setE({ ...e, cena: x.target.value })}>{Object.keys(FATOR_CENA).map((k) => <option key={k}>{k}</option>)}</select></Campo>
      </div>
      <button className="botao secundario" onClick={() => aoUsar(mbps)}>Usar {mbps.toLocaleString("pt-BR")} Mbps</button>
      <p className="dica">Estimativa. Se a câmera já está configurada, use a taxa dela.</p>
    </details>
  );
}
