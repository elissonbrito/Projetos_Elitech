/** Erro de regra de negócio. O código é estável: os testes e a interface dependem dele. */
export class ErroDeDominio extends Error {
  constructor(
    public readonly codigo: string,
    mensagem: string,
  ) {
    super(mensagem);
    this.name = "ErroDeDominio";
  }
}

export function exigir(condicao: unknown, codigo: string, mensagem: string): asserts condicao {
  if (!condicao) throw new ErroDeDominio(codigo, mensagem);
}

export const textoPreenchido = (t: string | undefined | null): t is string => !!t && t.trim().length > 0;
