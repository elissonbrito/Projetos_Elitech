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
p = P.registrarCalculo(p, "cftv", { cameras: [{ quantidade: 8, mbps: 2 }], horasPorDia: 24, dias: 30, percentualGravacao: 100, margem: 10, canaisNvr: 8, bandaNvrMbps: 80, baiasNvr: 1 }, agora());
p = P.registrarCalculo(p, "poe", { dispositivos: [{ nome: "Câmera", quantidade: 8, watts: 6 }], orcamentoSwitchW: 120, padraoSwitch: "at", margemUso: 80 }, agora());
p = P.salvarDiagrama(p, {
  nos: [
    { id: "i", tipo: "internet", rotulo: "Internet", x: 0, y: 0 },
    { id: "r", tipo: "roteador", rotulo: "Roteador", x: 220, y: 0 },
    { id: "s", tipo: "switch_poe", rotulo: "Switch PoE do rack", x: 440, y: 0 },
    { id: "n", tipo: "nvr", rotulo: "Gravador", x: 660, y: 0 },
    { id: "c1", tipo: "camera", rotulo: "Câmera entrada", x: 300, y: 180 },
    { id: "c2", tipo: "camera", rotulo: "Câmera caixa", x: 520, y: 180 },
    { id: "a", tipo: "ap", rotulo: "Wi-Fi clientes", x: 740, y: 180 },
  ],
  ligacoes: [
    { id: "l1", origem: "i", destino: "r", tipo: "fibra", metros: 30 },
    { id: "l2", origem: "r", destino: "s", tipo: "utp", metros: 2 },
    { id: "l3", origem: "s", destino: "n", tipo: "utp", metros: 1.5 },
    { id: "l4", origem: "s", destino: "c1", tipo: "utp", metros: 35 },
    { id: "l5", origem: "s", destino: "c2", tipo: "utp", metros: 22 },
    { id: "l6", origem: "s", destino: "a", tipo: "utp", metros: 18 },
  ],
}, agora());
{
  const RK = await import("../src/domain/rack");
  let r = RK.novoRack({ id: "rk1", nome: "Rack principal", tipo: "parede", alturaU: 12 }, 0);
  r = RK.montarAutomatico(RK.puxarDoDiagrama(r, p.diagrama!, [], id).rack, id).rack;
  r = { ...r, itens: r.itens.map((i) => (i.tipo === "patch_panel" ? { ...i, nota: "Portas 1 a 3: câmeras e Wi-Fi" } : i)) };
  p = P.salvarRacks(p, [r], agora());
  const { folhaDeMontagemPdf } = await import("../src/pdf/rackPdf");
  writeFileSync(`${pasta}/folha-montagem-exemplo.pdf`, Buffer.from(folhaDeMontagemPdf({ rack: r, numero: p.numero, titulo: p.titulo })));
}
p = P.emitirDocumento(p, await sha256Hex(P.conteudoDoDocumento(p.numero, p.escopo, p.itens)), agora());
const logo = `data:image/png;base64,${readFileSync("src/assets/simbolo-elitech.png").toString("base64")}`;
const pdf = gerarPropostaPdf({ projeto: p, versao: 1, nomeCliente: "Restaurante Exemplo", nomeLocal: "Salão principal", tipoLocal: "Restaurante", fotos: [], logo });
writeFileSync(`${pasta}/proposta-exemplo.pdf`, Buffer.from(pdf));
console.log(`${pasta}/proposta-exemplo.pdf`);
