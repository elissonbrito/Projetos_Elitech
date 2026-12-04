/** Gera uma proposta técnica de exemplo (dados fictícios) para conferir o visual: npx tsx scripts/gerar-amostra.ts <pasta> */
import { readFileSync, writeFileSync } from "node:fs";
import { MODELOS_PADRAO } from "../src/data/modelosPadrao";
import { sha256Hex } from "../src/domain/integridade";
import * as P from "../src/domain/projeto";
import { gerarPropostaPdf } from "../src/pdf/propostaPdf";

const pasta = process.argv[2] ?? "privado";
let t = Date.parse("2026-12-02T12:00:00Z");
const agora = () => new Date((t += 1000));
let n = 0;
const id = () => `id-${++n}`;

let p = P.criarProjeto({ id: "p1", organizacaoId: "local", numero: "PRJ-2026-0001", clienteId: "c1", localId: "l1", titulo: "CFTV do salão", modelos: MODELOS_PADRAO.slice(0, 2) }, id, agora());
p = P.definirEscopo(p, "Instalação de 8 câmeras IP no salão, cozinha, caixa e entrada, com gravação contínua de 30 dias e acesso pelo celular do responsável. Ponto de rede para o caixa e Wi-Fi para clientes.", agora());
for (const [tipo, descricao, quantidade, unidade, fabricante, codigo] of [
  ["equipamento", "Câmera IP bullet 2MP com infravermelho 30 m", 6, "un", "Intelbras", "VIP 1230 B G4"],
  ["equipamento", "Câmera IP dome 2MP", 2, "un", "Intelbras", "VIP 1230 D G5"],
  ["equipamento", "Gravador NVR 8 canais com HD 2 TB", 1, "un", "", ""],
  ["equipamento", "Switch PoE 8 portas", 1, "un", "", ""],
  ["material", "Cabo UTP Cat6 (caixa)", 210.5, "m", "", ""],
  ["material", "Conector RJ45 Cat6", 20, "un", "", ""],
  ["servico", "Instalação e configuração de câmera", 8, "un", "", ""],
] as const) p = P.incluirItem(p, { tipo, descricao, quantidade, unidade, fabricante, codigo }, id(), agora());
p = P.definirPrevisaoEtapa(p, p.etapas[2].id, "2026-12-10", "2026-12-12", agora());
p = P.emitirDocumento(p, await sha256Hex(P.conteudoDoDocumento(p.numero, p.escopo, p.itens)), agora());
const logo = `data:image/png;base64,${readFileSync("src/assets/simbolo-elitech.png").toString("base64")}`;
const pdf = gerarPropostaPdf({ projeto: p, versao: 1, nomeCliente: "Restaurante Exemplo", nomeLocal: "Salão principal", tipoLocal: "Restaurante", fotos: [], logo });
writeFileSync(`${pasta}/proposta-exemplo.pdf`, Buffer.from(pdf));
console.log(`${pasta}/proposta-exemplo.pdf`);
