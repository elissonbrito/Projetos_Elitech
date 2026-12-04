import { useState, type ReactNode } from "react";
import { NOMES_STATUS_ETAPA, NOMES_STATUS_PROJETO, type StatusEtapa, type StatusProjeto } from "../domain/projeto";

export function Cabecalho(p: { titulo: string; voltar?: string; children?: ReactNode }) {
  return (
    <header className="cabecalho-pagina">
      {p.voltar && (
        <a className="voltar" href={`#${p.voltar}`} aria-label="Voltar">
          ‹
        </a>
      )}
      <h1>{p.titulo}</h1>
      {p.children && <div className="acoes-cabecalho">{p.children}</div>}
    </header>
  );
}

export const ChipStatus = ({ status }: { status: StatusProjeto }) => (
  <span className={`chip status-${status}`}>{NOMES_STATUS_PROJETO[status]}</span>
);

export const ChipEtapa = ({ status }: { status: StatusEtapa }) => (
  <span className={`chip etapa-${status}`}>{NOMES_STATUS_ETAPA[status]}</span>
);

export const Progresso = ({ valor }: { valor: number }) => (
  <div className="progresso" role="progressbar" aria-valuenow={valor} aria-valuemin={0} aria-valuemax={100} aria-label={`${valor}% concluído`}>
    <div style={{ width: `${valor}%` }} />
  </div>
);

export function Campo(p: { rotulo: string; dica?: string; children: ReactNode }) {
  return (
    <label className="campo">
      <span>{p.rotulo}</span>
      {p.children}
      {p.dica && <small>{p.dica}</small>}
    </label>
  );
}

/** Ação que pede um texto antes de confirmar (motivo, justificativa…). Sem janelas do navegador. */
export function AcaoComTexto(p: { rotulo: string; pergunta: string; confirmar: string; classe?: string; aoConfirmar: (texto: string) => Promise<unknown> }) {
  const [aberto, setAberto] = useState(false);
  const [texto, setTexto] = useState("");
  if (!aberto)
    return (
      <button className={p.classe ?? "botao secundario"} onClick={() => setAberto(true)}>
        {p.rotulo}
      </button>
    );
  return (
    <div className="caixa-acao">
      <Campo rotulo={p.pergunta}>
        <input autoFocus value={texto} onChange={(e) => setTexto(e.target.value)} />
      </Campo>
      <div className="linha-botoes">
        <button className="botao secundario" onClick={() => setAberto(false)}>
          Voltar
        </button>
        <button
          className="botao"
          onClick={async () => {
            await p.aoConfirmar(texto);
            setAberto(false);
            setTexto("");
          }}
        >
          {p.confirmar}
        </button>
      </div>
    </div>
  );
}

/** Pede um segundo toque antes de uma ação difícil de desfazer. */
export function BotaoConfirmar(p: { rotulo: string; confirmacao: string; classe?: string; aoConfirmar: () => Promise<unknown> }) {
  const [armado, setArmado] = useState(false);
  return armado ? (
    <div className="linha-botoes">
      <button className="botao secundario" onClick={() => setArmado(false)}>
        Não
      </button>
      <button className="botao perigo" onClick={async () => { await p.aoConfirmar(); setArmado(false); }}>
        {p.confirmacao}
      </button>
    </div>
  ) : (
    <button className={p.classe ?? "botao secundario"} onClick={() => setArmado(true)}>
      {p.rotulo}
    </button>
  );
}

export const Vazio = ({ children }: { children: ReactNode }) => <p className="vazio">{children}</p>;

export const dataBR = (iso?: string) => (iso ? iso.slice(0, 10).split("-").reverse().join("/") : "");
