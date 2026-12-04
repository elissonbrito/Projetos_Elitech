import assert from "node:assert/strict";
import { DataTable, Given, Then, When } from "@cucumber/cucumber";
import { parse as lerYaml } from "yaml";
import type { Ativo, TipoAcesso } from "../../src/domain/ativo";
import type { TipoNo } from "../../src/domain/diagrama";
import type { RedeIp } from "../../src/domain/redes";
import { enquadrar, lerDxf, type DesenhoDxf } from "../../src/domain/dxf";
import { calibrar, distancia, marcarPonto, novaPlanta } from "../../src/domain/planta";
import { comLeituraDaNuvem } from "../../src/application/pendencias";
import { ArquivosEmMemoria } from "../../src/infra/repositorioMemoria";
import type { Mundo } from "../support/mundo";

// ---------- endereçamento ----------

const redesDaTabela = (t: DataTable): RedeIp[] =>
  t.hashes().map((r) => ({ id: "", nome: r.nome, ...(r.vlan ? { vlan: Number(r.vlan) } : {}), cidr: r.faixa, gateway: r.gateway }));
const salvarRedes = (m: Mundo, t: DataTable) => m.servicos.projetos.salvarRedes(m.projetoId, redesDaTabela(t));

Given("que salvei as redes:", async function (this: Mundo, t: DataTable) { await salvarRedes(this, t); });
When("salvo as redes:", async function (this: Mundo, t: DataTable) { await salvarRedes(this, t); });
When("tento salvar as redes:", async function (this: Mundo, t: DataTable) { await this.tentar(() => salvarRedes(this, t)); });
Then("o projeto deve ter {int} redes", async function (this: Mundo, n: number) { assert.equal((await this.projeto()).redes?.length, n); });

const cadastrarNoProjeto = (m: Mundo, nome: string, tipo: string, ip: string, vlan: number) =>
  m.servicos.ativos.cadastrar({ clienteId: m.ultimoClienteId, localId: m.ultimoLocalId, projetoId: m.projetoId, nome, tipo: tipo as TipoNo, ip, vlan });
Given("que cadastrei no projeto o ativo {string} do tipo {string} com IP {string} e VLAN {int}", async function (this: Mundo, n: string, t: string, ip: string, v: number) {
  await cadastrarNoProjeto(this, n, t, ip, v);
});
When("tento cadastrar no projeto o ativo {string} do tipo {string} com IP {string} e VLAN {int}", async function (this: Mundo, n: string, t: string, ip: string, v: number) {
  await this.tentar(() => cadastrarNoProjeto(this, n, t, ip, v));
});

let conferencia: string[] = [];
When("confiro o endereçamento", async function (this: Mundo) { conferencia = await this.servicos.projetos.conferirEnderecamento(this.projetoId); });
Then("a conferência deve avisar {string}", function (trecho: string) {
  assert.ok(conferencia.some((a) => a.includes(trecho)), JSON.stringify(conferencia, null, 1));
});

const ativo = async (m: Mundo, nome: string): Promise<Ativo> => {
  const a = (await m.servicos.ativos.listar()).find((x) => x.nome === nome);
  assert.ok(a, `Ativo ${nome} não encontrado`);
  return a;
};
When("informo o acesso {string} com identificador {string} no ativo {string}", async function (this: Mundo, tipo: string, id: string, nome: string) {
  await this.servicos.ativos.editar((await ativo(this, nome)).id, { acesso: { tipo: tipo as TipoAcesso, identificador: id } });
});
When("tento informar o acesso {string} com identificador {string} no ativo {string}", async function (this: Mundo, tipo: string, id: string, nome: string) {
  const a = await ativo(this, nome);
  await this.tentar(() => this.servicos.ativos.editar(a.id, { acesso: { tipo: tipo as TipoAcesso, identificador: id } }));
});
When("retiro o acesso do ativo {string}", async function (this: Mundo, nome: string) {
  await this.servicos.ativos.editar((await ativo(this, nome)).id, { acesso: null });
});
Then("o ativo {string} deve ter o acesso {string} {string}", async function (this: Mundo, nome: string, tipo: string, id: string) {
  assert.deepEqual((await ativo(this, nome)).acesso, { tipo, identificador: id });
});
Then("o ativo {string} não deve ter acesso remoto", async function (this: Mundo, nome: string) {
  assert.equal((await ativo(this, nome)).acesso, undefined);
});

// ---------- capturas ----------

/** pcapng mínimo: bloco de cabeçalho + bytes "sensíveis" reconhecíveis. */
const PCAP = new Uint8Array([0x0a, 0x0d, 0x0d, 0x0a, ...new TextEncoder().encode("SENHA=segredo123 ".repeat(8))]);
const chamado = async (m: Mundo) => (await m.servicos.chamados.listar())[0];
const capturaPorNome = async (m: Mundo, nome: string) => (await chamado(m)).capturas!.find((c) => c.nome === nome)!;
const anexar = async (m: Mundo, nome: string, bytes = PCAP) => m.servicos.chamados.anexarCaptura((await chamado(m)).id, nome, bytes);
let baixada: Uint8Array | undefined;

Given("que anexei a captura {string} ao chamado", async function (this: Mundo, n: string) { await anexar(this, n); });
When("anexo a captura {string} ao chamado", async function (this: Mundo, n: string) { await anexar(this, n); });
When("tento anexar o arquivo {string} que não é captura ao chamado", async function (this: Mundo, n: string) {
  await this.tentar(() => anexar(this, n, new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...new Array(40).fill(1)])));
});
When("baixo a captura {string}", async function (this: Mundo, n: string) {
  baixada = (await this.servicos.chamados.baixarCaptura((await chamado(this)).id, (await capturaPorNome(this, n)).id)).bytes;
});
When("tento baixar a captura {string}", async function (this: Mundo, n: string) {
  const c = await chamado(this);
  const id = (await capturaPorNome(this, n)).id;
  await this.tentar(async () => { baixada = (await this.servicos.chamados.baixarCaptura(c.id, id)).bytes; });
});
Then("o chamado deve ter {int} captura que apaga em {int} dias", async function (this: Mundo, n: number, dias: number) {
  const caps = (await chamado(this)).capturas ?? [];
  assert.equal(caps.length, n);
  assert.equal(Math.round((Date.parse(caps[0].expiraEm) - Date.parse(caps[0].criadaEm)) / 86_400_000), dias);
});
Then("o chamado deve ter {int} captura", async function (this: Mundo, n: number) { assert.equal((await chamado(this)).capturas?.length ?? 0, n); });
const arquivosDeCaptura = (m: Mundo) => [...m.arquivosLocais.arquivos.entries()].filter(([k]) => k.includes("/capturas/"));
Then("o arquivo guardado não deve conter o conteúdo original", function (this: Mundo) {
  const [[, a]] = arquivosDeCaptura(this);
  assert.equal(a.tipoMime, "application/octet-stream");
  assert.ok(!Buffer.from(a.bytes).toString("latin1").includes("SENHA=segredo123"));
});
Then("recebo exatamente o arquivo original", function () { assert.deepEqual(baixada, PCAP); });
Then("nenhum arquivo de captura deve ficar guardado", function (this: Mundo) { assert.equal(arquivosDeCaptura(this).length, 0); });
When("passam {int} dias", function (this: Mundo, d: number) { this.instante += d * 86_400_000; });
When("abro a tela de chamados", async function (this: Mundo) { await this.servicos.chamados.apagarCapturasVencidas(); });
Then("o histórico do chamado deve dizer {string}", async function (this: Mundo, t: string) {
  assert.ok((await chamado(this)).acompanhamentos.some((a) => a.texto.includes(t)));
});

// ---------- Fing ----------

let resumoVarredura: { origem: string; novos: number; atualizados: number } | undefined;
const importar = (m: Mundo, texto: string) =>
  m.servicos.ativos.importarVarredura(texto, { clienteId: m.ultimoClienteId, localId: m.ultimoLocalId, projetoId: m.projetoId });
Given("que importei a varredura:", async function (this: Mundo, t: string) { await importar(this, t); });
When("importo a varredura:", async function (this: Mundo, t: string) { resumoVarredura = await importar(this, t); });
When("tento importar a varredura:", async function (this: Mundo, t: string) { await this.tentar(() => importar(this, t)); });
Then("a varredura deve ser reconhecida como {string} com {int} novos", function (origem: string, n: number) {
  assert.equal(resumoVarredura?.origem, origem);
  assert.equal(resumoVarredura?.novos, n);
});

// ---------- NetBox ----------

let netbox: { dispositivos: string; ips: string } = { dispositivos: "", ips: "" };
When("exporto para o NetBox", async function (this: Mundo) { netbox = await this.servicos.ativos.netboxCsv({ projetoId: this.projetoId }); });
Then("o CSV de aparelhos do NetBox deve conter a linha que começa com {string}", function (inicio: string) {
  assert.ok(netbox.dispositivos.split("\r\n").some((l) => l.startsWith(inicio)), netbox.dispositivos);
});
Then("o CSV de IPs do NetBox deve conter {string}", function (t: string) { assert.ok(netbox.ips.includes(t), netbox.ips); });

let ultimoYaml = "";
const categoria = "Rede" as const;
When("importo o tipo de aparelho do NetBox na categoria {string}:", async function (this: Mundo, cat: string, yaml: string) {
  ultimoYaml = yaml;
  await this.servicos.catalogo.importarNetbox(lerYaml(yaml), { categoria: cat as typeof categoria, tipoNo: "switch_poe" });
});
When("importo de novo o mesmo modelo", async function (this: Mundo) {
  await this.servicos.catalogo.importarNetbox(lerYaml(ultimoYaml), { categoria, tipoNo: "switch_poe" });
});
Then("o catálogo importado deve ter {string} com código {string} e {string}", async function (this: Mundo, nome: string, codigo: string, espec: string) {
  const i = (await this.servicos.catalogo.listar()).find((x) => `${x.fabricante} ${x.modelo}` === nome);
  assert.ok(i, "modelo não importado");
  assert.equal(i.codigo, codigo);
  assert.equal(i.especificacoes, espec);
  assert.equal(i.confianca, "netbox");
});
Then("o catálogo importado deve ter {int} modelo", async function (this: Mundo, n: number) { assert.equal((await this.servicos.catalogo.listar()).length, n); });

// ---------- GLPI ----------

let glpi: { input: Record<string, unknown>[] } = { input: [] };
let glpiTexto = "";
When("exporto os chamados para o GLPI", async function (this: Mundo) {
  glpiTexto = await this.servicos.chamados.glpiJson();
  glpi = JSON.parse(glpiTexto);
});
Then("o JSON do GLPI deve ter {int} chamado com tipo {int}, status {int} e prioridade {int}", function (n: number, tipo: number, status: number, prio: number) {
  assert.equal(glpi.input.length, n);
  assert.deepEqual([glpi.input[0].type, glpi.input[0].status, glpi.input[0].priority], [tipo, status, prio]);
  assert.match(String(glpi.input[0].externalid), /^CHM-/);
});
Then("o JSON do GLPI não deve conter {string}", function (t: string) { assert.ok(!glpiTexto.includes(t)); });

// ---------- draw.io ----------

Given("que o diagrama tem {string} ligado por UTP de {int} m à {string} e por fibra de {int} m ao {string}", async function (this: Mundo, a: string, m1: number, b: string, m2: number, c: string) {
  await this.servicos.projetos.salvarDiagrama(this.projetoId, {
    nos: [
      { id: "n1", tipo: "switch_poe", rotulo: a, x: 100, y: 100 },
      { id: "n2", tipo: "camera", rotulo: b, x: 300, y: 100 },
      { id: "n3", tipo: "roteador", rotulo: c, x: 100, y: 300 },
    ],
    ligacoes: [
      { id: "l1", origem: "n1", destino: "n2", tipo: "utp", metros: m1 },
      { id: "l2", origem: "n1", destino: "n3", tipo: "fibra", metros: m2 },
    ],
  });
});

let resumoDrawio: { aparelhos: number; ligacoes: number; ignorados: number } | undefined;
const projetoNovo = async (m: Mundo) => {
  const p = await m.servicos.projetos.criar({ clienteId: m.ultimoClienteId, localId: m.ultimoLocalId, titulo: "Importado", servicos: ["rede"] });
  m.projetoId = p.id;
};
When("exporto o diagrama para .drawio e importo o arquivo num projeto novo", async function (this: Mundo) {
  const arquivo = await this.servicos.exportacoes.drawio(this.projetoId);
  await projetoNovo(this);
  resumoDrawio = await this.servicos.projetos.importarDrawio(this.projetoId, arquivo);
});

/** Página como o draw.io grava por padrão: XML → encodeURIComponent → deflate → base64. */
async function compactar(xml: string): Promise<string> {
  const fluxo = new Blob([encodeURIComponent(xml)]).stream().pipeThrough(new CompressionStream("deflate-raw"));
  return Buffer.from(await new Response(fluxo).arrayBuffer()).toString("base64");
}
When("importo um .drawio compactado feito no draw.io", async function (this: Mundo) {
  const modelo = `<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>` +
    `<object label="NVR &lt;b&gt;Hikvision&lt;/b&gt;" id="a"><mxCell style="shape=mxgraph.cisco.storage.relational_database;html=1;" vertex="1" parent="1"><mxGeometry x="40" y="60" width="80" height="60" as="geometry"/></mxCell></object>` +
    `<mxCell id="b" value="Cam portaria" style="shape=image;image=img/camera.svg;" vertex="1" parent="1"><mxGeometry x="300" y="60" width="50" height="50" as="geometry"/></mxCell>` +
    `<mxCell id="e1" style="endArrow=none;" edge="1" parent="1" source="a" target="b"><mxGeometry relative="1" as="geometry"/></mxCell>` +
    `<mxCell id="e1l" value="Cat6 40 m" style="edgeLabel;html=1;" vertex="1" connectable="0" parent="e1"><mxGeometry x="-0.1" relative="1" as="geometry"/></mxCell>` +
    `<mxCell id="t" value="Planta térreo" style="text;html=1;" vertex="1" parent="1"><mxGeometry x="10" y="10" width="80" height="20" as="geometry"/></mxCell>` +
    `<mxCell id="e2" edge="1" parent="1" source="a"><mxGeometry relative="1" as="geometry"/></mxCell>` +
    `</root></mxGraphModel>`;
  const arquivo = `<mxfile host="app.diagrams.net"><diagram id="p1" name="Página-1">${await compactar(modelo)}</diagram></mxfile>`;
  await projetoNovo(this);
  resumoDrawio = await this.servicos.projetos.importarDrawio(this.projetoId, arquivo);
});
Then("o diagrama importado deve ter {int} aparelhos e {int} ligações", async function (this: Mundo, n: number, l: number) {
  const d = (await this.projeto()).diagrama!;
  assert.equal(d.nos.length, n);
  assert.equal(d.ligacoes.length, l);
});
const ligacaoAte = async (m: Mundo, nome: string) => {
  const d = (await m.projeto()).diagrama!;
  const no = d.nos.find((n) => n.rotulo === nome);
  assert.ok(no, `aparelho ${nome} não importado: ${d.nos.map((n) => n.rotulo).join(", ")}`);
  return d.ligacoes.find((x) => x.destino === no.id || x.origem === no.id)!;
};
Then("a ligação até {string} deve ser {string} com {int} m", async function (this: Mundo, nome: string, tipo: string, metros: number) {
  const l = await ligacaoAte(this, nome);
  assert.deepEqual([l.tipo, l.metros], [tipo, metros]);
});
Then("o aparelho {string} deve ser do tipo {string}", async function (this: Mundo, nome: string, tipo: string) {
  assert.equal((await this.projeto()).diagrama!.nos.find((n) => n.rotulo === nome)?.tipo, tipo);
});
Then("a importação deve ignorar {int} elementos", function (n: number) { assert.equal(resumoDrawio?.ignorados, n); });

// ---------- DXF ----------

const dxf = (pares: (string | number)[]) => pares.join("\n") + "\n";
let desenho: DesenhoDxf | undefined;
When("leio um DXF em milímetros com uma parede de 10 m e uma porta em bloco girado", function () {
  desenho = lerDxf(dxf([
    0, "SECTION", 2, "HEADER", 9, "$INSUNITS", 70, 4, 0, "ENDSEC",
    0, "SECTION", 2, "BLOCKS",
    0, "BLOCK", 2, "PORTA", 10, 0, 20, 0, 0, "LINE", 8, "0", 10, 0, 20, 0, 11, 900, 21, 0, 0, "ENDBLK",
    0, "ENDSEC",
    0, "SECTION", 2, "ENTITIES",
    0, "LWPOLYLINE", 8, "PAREDES", 90, 4, 70, 1, 10, 0, 20, 0, 10, 10000, 20, 0, 10, 10000, 20, 5000, 10, 0, 20, 5000,
    0, "INSERT", 2, "PORTA", 10, 2000, 20, 0, 41, 2, 42, 2, 50, 90,
    0, "TEXT", 10, 500, 20, 4000, 40, 250, 1, "Sala",
    0, "ENDSEC", 0, "EOF",
  ]));
});
Then("o desenho deve estar em metros por unidade {numero}", function (n: number) { assert.equal(desenho?.metrosPorUnidade, n); });
Then("a porta do bloco deve ir de \\({int}, {int}) a \\({int}, {int})", function (x1: number, y1: number, x2: number, y2: number) {
  const porta = desenho!.linhas.find((l) => l.length === 2)!;
  assert.deepEqual(porta.map((p) => [Math.round(p.x), Math.round(p.y)]), [[x1, y1], [x2, y2]]);
});
Then("a parede de {int} m deve medir {int} m na planta gerada", function (_m: number, metros: number) {
  const q = enquadrar(desenho!);
  const ini = q.paraPixel({ x: 0, y: 0 });
  const fim = q.paraPixel({ x: 10000, y: 0 });
  let pl = novaPlanta({ id: "p", nome: "Térreo", tipoMime: "image/png", largura: q.largura, altura: q.altura, sha256: "x", metrosPorPixel: q.metrosPorPixel }, 0, new Date());
  pl = marcarPonto(pl, { id: "a", tipo: "outro", rotulo: "A", x: ini.x / q.largura, y: ini.y / q.altura });
  pl = marcarPonto(pl, { id: "b", tipo: "outro", rotulo: "B", x: fim.x / q.largura, y: fim.y / q.altura });
  assert.equal(distancia(pl, "a", "b"), metros);
  void calibrar;
});
When("tento ler um DXF binário", async function (this: Mundo) {
  await this.tentar(async () => lerDxf("AutoCAD Binary DXF\r\n\u001a\u0000..."));
});

// ---------- arquivos na nuvem ----------

Then("um arquivo que só está na nuvem é baixado e guardado no aparelho", async function () {
  const [aqui, nuvem] = [new ArquivosEmMemoria(), new ArquivosEmMemoria()];
  await nuvem.gravar("org/p/e/f", new Uint8Array([1, 2, 3]), "image/jpeg");
  const a = comLeituraDaNuvem(aqui, aqui, nuvem, () => true);
  assert.deepEqual(await a.ler("org/p/e/f"), new Uint8Array([1, 2, 3]));
  assert.ok(aqui.arquivos.has("org/p/e/f"));
  const semRede = comLeituraDaNuvem(new ArquivosEmMemoria(), new ArquivosEmMemoria(), nuvem, () => false);
  assert.equal(await semRede.ler("org/p/e/f"), undefined);
});

When("apago a foto {string} da etapa {string}", async function (this: Mundo, legenda: string, etapa: string) {
  const e = await this.etapa(etapa);
  await this.servicos.etapas.removerFoto(this.projetoId, e.id, e.fotos.find((f) => f.legenda === legenda)!.id);
});
Then("a nuvem não deve guardar mais nenhum arquivo", function (this: Mundo) {
  assert.deepEqual([...this.arquivosRemotos.arquivos.keys()], []);
});
Given("que existe o chamado {string} com uma captura anexada", async function (this: Mundo, titulo: string) {
  await this.servicos.cofre.criar("frase longa do cofre");
  const c = await this.servicos.chamados.abrir({ clienteId: this.ultimoClienteId, localId: this.ultimoLocalId, tipo: "incidente", titulo, urgencia: 2, impacto: 2 });
  await this.servicos.chamados.anexarCaptura(c.id, "x.pcapng", PCAP);
});
Then("a nuvem deve guardar {int} arquivo de captura", function (this: Mundo, n: number) {
  assert.equal([...this.arquivosRemotos.arquivos.keys()].filter((k) => k.includes("/capturas/")).length, n);
});

When("importo do draw.io o {string} ligado à {string} por {string}", async function (this: Mundo, a: string, b: string, lig: string) {
  const arquivo = `<mxfile><diagram name="p"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>` +
    `<mxCell id="a" value="${a}" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="0" y="0" width="120" height="60" as="geometry"/></mxCell>` +
    `<mxCell id="b" value="${b}" style="rounded=1;" vertex="1" parent="1"><mxGeometry x="300" y="0" width="120" height="60" as="geometry"/></mxCell>` +
    `<mxCell id="e" value="${lig}" style="endArrow=none;" edge="1" parent="1" source="a" target="b"><mxGeometry relative="1" as="geometry"/></mxCell>` +
    `</root></mxGraphModel></diagram></mxfile>`;
  await projetoNovo(this);
  resumoDrawio = await this.servicos.projetos.importarDrawio(this.projetoId, arquivo);
});
