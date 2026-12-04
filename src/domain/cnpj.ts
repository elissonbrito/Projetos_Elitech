/**
 * CNPJ numérico e alfanumérico (novo formato da Receita, a partir de julho/2026):
 * 12 caracteres [0-9A-Z] + 2 dígitos verificadores. Cada caractere vale (código ASCII − 48),
 * então para CNPJs só com números o cálculo é o mesmo de sempre.
 */
export const normalizarCnpj = (valor: string): string => valor.toUpperCase().replace(/[^0-9A-Z]/g, "");

const valor = (c: string) => c.charCodeAt(0) - 48;

function digito(base: string): number {
  let soma = 0;
  let peso = 2;
  for (let i = base.length - 1; i >= 0; i--) {
    soma += valor(base[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const resto = soma % 11;
  return resto < 2 ? 0 : 11 - resto;
}

export function validarCnpj(entrada: string): boolean {
  const c = normalizarCnpj(entrada);
  if (!/^[0-9A-Z]{12}\d{2}$/.test(c) || /^(.)\1+$/.test(c)) return false;
  return digito(c.slice(0, 12)) === Number(c[12]) && digito(c.slice(0, 13)) === Number(c[13]);
}

/** "11222333000181" → "11.222.333/0001-81". */
export function formatarCnpj(entrada: string): string {
  const c = normalizarCnpj(entrada);
  return c.length === 14 ? `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}` : entrada;
}
