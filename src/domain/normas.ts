/**
 * Normas de referência por frente de serviço (explicadas em docs/normas.md).
 * Vão na proposta técnica para o cliente saber em que o serviço se baseia.
 */
export const NORMAS_POR_FRENTE: Record<string, string[]> = {
  CFTV: ["IEC 62676-4 (nitidez DORI)", "ABNT NBR 5410 (instalação elétrica)", "Lei 13.709/2018 (LGPD)"],
  "Rede estruturada": [
    "ABNT NBR 14565 / NBR 16264 (cabeamento estruturado)",
    "ABNT NBR 16415 (caminhos e espaços)",
    "ANSI/TIA-606 (identificação)",
    "ABNT NBR 5410 (instalação elétrica)",
  ],
  "Portão e alarme": ["IEC 60335-2-103 (segurança de motores de portão)", "ABNT NBR 5410 (instalação elétrica)"],
  Automação: ["ABNT NBR 5410 (instalação elétrica)"],
  "Computadores e servidor": ["Lei 13.709/2018 (LGPD)"],
  "Software e sites": ["Lei 13.709/2018 (LGPD)"],
  "Dados e dashboards": ["Lei 13.709/2018 (LGPD)"],
};

/** Normas das frentes do projeto, sem repetir, na ordem em que aparecem. */
export function normasDeReferencia(frentes: string[]): string[] {
  return [...new Set(frentes.flatMap((f) => NORMAS_POR_FRENTE[f] ?? []))];
}

export const LIMITE_RESPONSAVEL_TECNICO = 120;
