/**
 * Testa supabase/schema.sql num Postgres embutido (PGlite), sem rede e sem tocar em banco real.
 * Simula o mínimo do Supabase (auth.users, auth.uid(), papéis anon/authenticated e Storage)
 * e confere RLS, isolamento entre organizações e as travas de integridade.
 */
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { MODELOS_PADRAO } from "../src/data/modelosPadrao";
import { sha256Hex } from "../src/domain/integridade";
import * as P from "../src/domain/projeto";

const ORG_A = "11111111-1111-1111-1111-111111111111";
const ORG_B = "22222222-2222-2222-2222-222222222222";
const ANA = "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa"; // técnica da organização A
const BETO = "bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb"; // admin da organização B
const CLARA = "cccccccc-cccc-cccc-cccc-cccccccccccc"; // cliente (portal) da organização B, e-mail confirmado
const DAVI = "dddddddd-dddd-dddd-dddd-dddddddddddd"; // e-mail NÃO confirmado

const SIMULACAO_SUPABASE = `
  create role anon nologin; create role authenticated nologin;
  create schema auth; create schema extensions; create schema storage;
  create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz);
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as
    $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema public, auth, storage, extensions to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  grant select, insert, update, delete on storage.objects to authenticated;
`;

let falhas = 0;
let total = 0;

async function caso(nome: string, fn: () => Promise<void>) {
  total++;
  try {
    await fn();
    console.log(`  ✔ ${nome}`);
  } catch (e) {
    falhas++;
    console.log(`  ✖ ${nome}\n      ${(e as Error).message}`);
  }
}

async function main() {
  const db = await PGlite.create({ extensions: { pgcrypto } });
  const schema = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");

  await db.exec(SIMULACAO_SUPABASE);
  await db.exec(schema);
  await db.exec(schema); // idempotente
  await db.exec(`
    insert into auth.users values ('${ANA}', 'ana@exemplo', now()), ('${BETO}', 'beto@exemplo', now()), ('${CLARA}', 'Clara@Cliente.com', now()), ('${DAVI}', 'davi@cliente.com', null);
    insert into public.organizacoes (id, nome) values ('${ORG_A}', 'Elitech'), ('${ORG_B}', 'Outra');
    insert into public.membros values ('${ORG_A}', '${ANA}', 'tecnico', null, now()), ('${ORG_B}', '${BETO}', 'admin', null, now());
  `);

  const como = async (usuario: string | null, sql: string, params: unknown[] = []) =>
    db.transaction(async (tx) => {
      await tx.exec(usuario ? `set local role authenticated; select set_config('request.jwt.claim.sub', '${usuario}', true);` : "set local role anon;");
      return tx.query(sql, params);
    });

  const deveFalhar = async (promessa: Promise<unknown>, trecho: RegExp) => {
    try {
      await promessa;
    } catch (e) {
      if (trecho.test((e as Error).message)) return;
      throw new Error(`falhou, mas com outra mensagem: ${(e as Error).message}`);
    }
    throw new Error("deveria ter sido recusado");
  };

  const relogio = (() => { let t = Date.parse("2026-12-02T12:00:00Z"); return () => new Date((t += 1000)); })();
  let n = 0;
  const id = () => `id-${++n}`;
  const cliente = { id: "c1", organizacaoId: ORG_A, nome: "Restaurante", telefone: "", email: "", observacoes: "" };
  const gravarProjeto = (p: P.Projeto, usuario = ANA) =>
    como(usuario, `insert into public.projetos (organizacao_id, id, dados) values ($1, $2, $3)
      on conflict (organizacao_id, id) do update set dados = excluded.dados`, [p.organizacaoId, p.id, JSON.stringify(p)]);

  let p = P.criarProjeto({ id: "p1", organizacaoId: ORG_A, numero: "PRJ-2026-0001", clienteId: "c1", localId: "l1", titulo: "CFTV", modelos: MODELOS_PADRAO.slice(0, 1) }, id, relogio());

  console.log("Esquema aplicado duas vezes sem erro.\nAcesso (RLS):");

  await caso("técnico grava cliente da própria organização", async () => {
    await como(ANA, "insert into public.clientes (organizacao_id, id, dados) values ($1, 'c1', $2)", [ORG_A, JSON.stringify(cliente)]);
  });
  await caso("usuário de outra organização não vê o cliente", async () => {
    const r = await como(BETO, "select * from public.clientes");
    if (r.rows.length !== 0) throw new Error(`viu ${r.rows.length} linha(s)`);
  });
  await caso("usuário de outra organização não grava nela", async () => {
    await deveFalhar(como(BETO, "insert into public.clientes (organizacao_id, id, dados) values ($1, 'c2', $2)", [ORG_A, JSON.stringify({ ...cliente, id: "c2" })]), /row-level security/);
  });
  await caso("visitante sem login não acessa nada", async () => {
    await deveFalhar(como(null, "select * from public.clientes"), /permission denied/);
  });
  await caso("documento com organização diferente da coluna é recusado", async () => {
    await deveFalhar(como(ANA, "insert into public.clientes (organizacao_id, id, dados) values ($1, 'c3', $2)", [ORG_A, JSON.stringify({ ...cliente, id: "c3", organizacaoId: ORG_B })]), /clientes_coerente/);
  });
  await caso("técnico não apaga cliente (só admin)", async () => {
    const r = await como(ANA, "delete from public.clientes where id = 'c1' returning id");
    if (r.rows.length !== 0) throw new Error("apagou");
  });

  console.log("Travas do projeto:");
  await caso("projeto em levantamento é gravado", async () => { await gravarProjeto(p); });
  await caso("número do projeto é único na organização", async () => {
    await deveFalhar(gravarProjeto({ ...p, id: "p-dup" }), /projetos_numero_unico/);
  });
  await caso("projeto sem aprovação não entra em execução", async () => {
    await deveFalhar(gravarProjeto({ ...p, status: "em_execucao" }), /sem aprovação/);
  });
  await caso("etapa concluída sem checklist obrigatório é recusada", async () => {
    const etapas = p.etapas.map((e, i) => (i === 0 ? { ...e, status: "concluida" as const } : e));
    await deveFalhar(gravarProjeto({ ...p, etapas }), /checklist obrigatório/);
  });

  p = P.definirEscopo(p, "8 câmeras", relogio());
  p = P.incluirItem(p, { tipo: "equipamento", descricao: "Câmera", unidade: "un", quantidade: 8 }, id(), relogio());
  p = P.emitirDocumento(p, await sha256Hex(P.conteudoDoDocumento(p.numero, p.escopo, p.itens)), relogio());
  await caso("documento emitido é gravado", async () => { await gravarProjeto(p); });
  await caso("versão emitida não pode ser alterada", async () => {
    const adulterado = { ...p, documentos: [{ ...p.documentos[0], itens: [{ ...p.documentos[0].itens[0], quantidade: 2 }] }] };
    await deveFalhar(gravarProjeto(adulterado), /Versões emitidas/);
  });
  await caso("versão emitida não pode ser apagada", async () => {
    await deveFalhar(gravarProjeto({ ...p, documentos: [] }), /Versões emitidas/);
  });

  p = P.registrarAprovacao(p, { referenciaOrcamento: "ORC-1", versaoDocumento: 1 }, relogio());
  p = P.iniciarExecucao(p, relogio());
  for (const e of p.etapas) {
    for (const c of e.checklist.filter((x) => x.obrigatorio)) p = P.marcarItemChecklist(p, e.id, c.id, true, relogio());
    if (e.exigeFoto) p = P.anexarFoto(p, e.id, { id: id(), legenda: "", tiradaEm: relogio().toISOString(), bytes: 10, sha256: "a".repeat(64), tipoMime: "image/jpeg" }, relogio());
    p = P.concluirEtapa(p, e.id, relogio());
  }
  p = P.concluirProjeto(p, relogio());
  p = { ...p, plantas: [{ id: "pl1", nome: "Térreo", tipoMime: "image/png", largura: 1000, altura: 800, sha256: "0".repeat(64), enviada: false, pontos: [], criadaEm: "2026-12-02T12:00:00Z" }] };
  await caso("projeto aprovado, executado e concluído é gravado", async () => { await gravarProjeto(p); });
  await caso("projeto concluído não pode ser editado", async () => {
    await deveFalhar(gravarProjeto({ ...p, titulo: "Outro título" }), /Reabra-o/);
  });
  await caso("projeto concluído aceita a marca de foto enviada (sincronização)", async () => {
    const foto = p.etapas.find((e) => e.fotos.length)!.fotos[0];
    await gravarProjeto(P.marcarFotoEnviada(p, foto.id));
  });
  await caso("projeto concluído aceita a marca de planta enviada (sincronização)", async () => {
    const atual = (await como(ANA, "select dados from public.projetos where id = 'p1'")).rows[0] as { dados: P.Projeto };
    await gravarProjeto(P.marcarFotoEnviada(atual.dados, "pl1"));
  });
  await caso("projeto concluído recusa mudança na planta", async () => {
    const atual = (await como(ANA, "select dados from public.projetos where id = 'p1'")).rows[0] as { dados: P.Projeto };
    await deveFalhar(gravarProjeto({ ...atual.dados, plantas: [{ ...atual.dados.plantas![0], nome: "Outro" }] }), /Reabra-o/);
  });
  await caso("projeto concluído pode ser reaberto", async () => {
    const atual = (await como(ANA, "select dados from public.projetos where id = 'p1'")).rows[0] as { dados: P.Projeto };
    await gravarProjeto(P.reabrir(atual.dados, relogio()));
  });

  console.log("Ativos:");
  const ativo = JSON.stringify({ id: "at1", organizacaoId: ORG_A, codigo: "AT-0001", nome: "Gravador" });
  await caso("técnico grava ativo da própria organização", async () => {
    await como(ANA, "insert into public.ativos (organizacao_id, id, dados) values ($1, 'at1', $2)", [ORG_A, ativo]);
  });
  await caso("outra organização não vê nem grava ativos dela", async () => {
    const r = await como(BETO, "select * from public.ativos");
    if (r.rows.length !== 0) throw new Error(`viu ${r.rows.length} linha(s)`);
    await deveFalhar(como(BETO, "insert into public.ativos (organizacao_id, id, dados) values ($1, 'at2', $2)", [ORG_A, ativo.replace("at1", "at2")]), /row-level security/);
  });
  await caso("visitante sem login não acessa ativos", async () => {
    await deveFalhar(como(null, "select * from public.ativos"), /permission denied/);
  });
  await caso("técnico não apaga ativo (só admin)", async () => {
    await como(ANA, "delete from public.ativos where id = 'at1'");
    const r = await como(ANA, "select * from public.ativos");
    if (r.rows.length !== 1) throw new Error("apagou");
  });

  console.log("Cofre:");
  const cifrado = JSON.stringify({ tipo: "segredo", id: "s1", organizacaoId: ORG_A, clienteId: "c1", conteudo: { iv: "aa", dados: "bb" } });
  await caso("técnico grava segredo cifrado; outra organização não vê", async () => {
    await como(ANA, "insert into public.cofre (organizacao_id, id, dados) values ($1, 's1', $2)", [ORG_A, cifrado]);
    const r = await como(BETO, "select * from public.cofre");
    if (r.rows.length !== 0) throw new Error(`viu ${r.rows.length} linha(s)`);
  });
  await caso("banco recusa senha em claro no cofre", async () => {
    const claro = JSON.stringify({ tipo: "segredo", id: "s2", organizacaoId: ORG_A, senha: "123456" });
    await deveFalhar(como(ANA, "insert into public.cofre (organizacao_id, id, dados) values ($1, 's2', $2)", [ORG_A, claro]), /cofre_so_cifrado/);
  });

  console.log("Chamados e planos:");
  for (const t of ["chamados", "planos"]) {
    await caso(`${t}: equipe grava; outra organização e visitante não veem`, async () => {
      await como(ANA, `insert into public.${t} (organizacao_id, id, dados) values ($1, 'x1', $2)`, [ORG_A, JSON.stringify({ id: "x1", organizacaoId: ORG_A })]);
      const r = await como(BETO, `select * from public.${t}`);
      if (r.rows.length !== 0) throw new Error(`viu ${r.rows.length} linha(s)`);
      await deveFalhar(como(null, `select * from public.${t}`), /permission denied/);
    });
  }

  console.log("Monitoramento (agente):");
  let token = "";
  const leitura = (minutosAtras: number, estado = "down") => JSON.stringify([{ chave: "NVR", estado, quando: new Date(Date.now() - minutosAtras * 60_000).toISOString() }]);
  await caso("técnico não cria agente (só admin)", async () => {
    await deveFalhar(como(ANA, "select * from public.criar_agente($1, 'VM')", [ORG_A]), /Só o admin/);
  });
  await caso("admin cria agente; o banco guarda só o hash do token", async () => {
    const r = await como(BETO, "select * from public.criar_agente($1, 'VM Elitech')", [ORG_B]);
    token = (r.rows[0] as { token: string }).token;
    if (!/^[0-9a-f]{64}$/.test(token)) throw new Error(`token estranho: ${token}`);
    const bruto = await db.query("select * from public.agentes");
    if (JSON.stringify(bruto.rows).includes(token)) throw new Error("token em claro no banco");
    await deveFalhar(como(BETO, "select hash_token from public.agentes"), /permission denied/);
  });
  await caso("agente (sem login) grava leitura com o token", async () => {
    const r = await como(null, "select public.registrar_leituras($1, $2::jsonb) as n", [token, leitura(1)]);
    if ((r.rows[0] as { n: number }).n !== 1) throw new Error(JSON.stringify(r.rows));
  });
  await caso("token errado, lote grande e data velha são recusados", async () => {
    await deveFalhar(como(null, "select public.registrar_leituras('abc', $1::jsonb)", [leitura(1)]), /Token de agente inválido/);
    const grande = JSON.stringify(Array.from({ length: 501 }, () => JSON.parse(leitura(1))[0]));
    await deveFalhar(como(null, "select public.registrar_leituras($1, $2::jsonb)", [token, grande]), /500 leituras/);
    const r = await como(null, "select public.registrar_leituras($1, $2::jsonb) as n", [token, leitura(3 * 24 * 60)]);
    if ((r.rows[0] as { n: number }).n !== 0) throw new Error("aceitou leitura de 3 dias atrás");
  });
  await caso("agente não lê nem grava direto nas tabelas", async () => {
    await deveFalhar(como(null, "select * from public.leituras"), /permission denied/);
    await deveFalhar(como(null, "insert into public.leituras (organizacao_id, monitor, estado, quando) values ($1, 'x', 'up', now())", [ORG_B]), /permission denied/);
    await deveFalhar(como(BETO, "insert into public.leituras (organizacao_id, monitor, estado, quando) values ($1, 'x', 'up', now())", [ORG_B]), /permission denied/);
  });
  await caso("leituras: a equipe vê as da própria organização, a outra não", async () => {
    const b = await como(BETO, "select * from public.leituras");
    const a = await como(ANA, "select * from public.leituras");
    if (b.rows.length !== 1 || a.rows.length !== 0) throw new Error(`B=${b.rows.length} A=${a.rows.length}`);
  });
  await caso("agente revogado deixa de gravar", async () => {
    const id = ((await como(BETO, "select id from public.agentes")).rows[0] as { id: string }).id;
    await como(BETO, "select public.revogar_agente($1)", [id]);
    await deveFalhar(como(null, "select public.registrar_leituras($1, $2::jsonb)", [token, leitura(1)]), /Token de agente inválido/);
  });

  console.log("Portal do cliente:");
  const ins = (t: string, id: string, dados: object) =>
    db.query(`insert into public.${t} (organizacao_id, id, dados) values ($1, $2, $3)`, [ORG_B, id, JSON.stringify({ id, organizacaoId: ORG_B, ...dados })]);
  await ins("clientes", "c9", { nome: "Restaurante Sabor" });
  await ins("clientes", "c8", { nome: "Outro Cliente" });
  await ins("locais", "l9", { clienteId: "c9", nome: "Salão" });
  await ins("locais", "l8", { clienteId: "c8", nome: "Loja" });
  await ins("projetos", "p9", {
    clienteId: "c9", localId: "l9", numero: "PRJ-2026-0009", titulo: "CFTV", status: "aguardando_aprovacao",
    etapas: [{ frente: "CFTV", nome: "Visita", fase: "levantamento", status: "concluida", observacoes: "NOTA-INTERNA-ETAPA", fotos: [{ id: "f1" }] }],
    documentos: [{ versao: 1, hash: "h1", escopo: "8 câmeras", emitidoEm: "2026-12-03", itens: [{ tipo: "equipamento", descricao: "Câmera", quantidade: 8, unidade: "un", observacao: "MARGEM-INTERNA" }],
      diagrama: { nos: [{ id: "n2", rotulo: "DIAGRAMA-DA-VERSAO" }] }, racks: [{ id: "r2", nome: "RACK-DA-VERSAO", itens: [] }] }],
    diagrama: { nos: [{ id: "n1", rotulo: "DIAGRAMA-INTERNO" }] },
    racks: [{ id: "r1", nome: "RACK-INTERNO", itens: [] }],
  });
  await ins("projetos", "p8", { clienteId: "c8", localId: "l8", numero: "PRJ-2026-0008", titulo: "PROJETO-DO-OUTRO", status: "levantamento", etapas: [], documentos: [] });
  await ins("ativos", "a9", { clienteId: "c9", localId: "l9", codigo: "AT-0009", nome: "Gravador", ip: "10.9.9.9", mac: "AA:BB:CC:DD:EE:99", firmware: "FW-INTERNO" });
  await ins("chamados", "ch9", { clienteId: "c9", numero: "CHM-2026-0009", titulo: "Sem imagem", status: "em_atendimento",
    acompanhamentos: [{ tipo: "nota", texto: "NOTA-INTERNA-CHAMADO" }, { tipo: "status", texto: "Atendimento iniciado" }] });
  await ins("cofre", "s9", { tipo: "segredo", clienteId: "c9", conteudo: { iv: "x", dados: "COFRE-CIFRADO" } });

  await caso("técnico não convida (só admin)", async () => {
    await deveFalhar(como(ANA, "select public.convidar_cliente($1, 'c9', 'x@y.com')", [ORG_B]), /Só o admin/);
  });
  await caso("convite vira acesso só com e-mail confirmado (maiúsculas não importam)", async () => {
    await como(BETO, "select public.convidar_cliente($1, 'c9', ' clara@cliente.COM ')", [ORG_B]);
    await como(BETO, "select public.convidar_cliente($1, 'c9', 'davi@cliente.com')", [ORG_B]);
    const d = await como(DAVI, "select public.aceitar_convites() as n");
    if ((d.rows[0] as { n: number }).n !== 0) throw new Error("e-mail não confirmado virou cliente");
    const c = await como(CLARA, "select public.aceitar_convites() as n");
    if ((c.rows[0] as { n: number }).n !== 1) throw new Error(JSON.stringify(c.rows));
  });
  await caso("cliente não lê nenhuma tabela direto (nem equipe_le)", async () => {
    for (const t of ["clientes", "projetos", "ativos", "chamados", "cofre", "monitores", "catalogo", "solicitacoes", "aceites"]) {
      const r = await como(CLARA, `select * from public.${t}`);
      if (r.rows.length) throw new Error(`viu ${t}`);
    }
  });
  let portal = "";
  await caso("portal devolve só o que é dele, sem dados internos", async () => {
    const r = await como(CLARA, "select public.portal_meu($1) as d", [ORG_B]);
    portal = JSON.stringify((r.rows[0] as { d: unknown }).d);
    for (const deve of ["Restaurante Sabor", "PRJ-2026-0009", "8 câmeras", "AT-0009", "CHM-2026-0009", "Atendimento iniciado"])
      if (!portal.includes(deve)) throw new Error(`faltou ${deve}`);
    for (const nao of ["NOTA-INTERNA-ETAPA", "MARGEM-INTERNA", "DIAGRAMA-INTERNO", "DIAGRAMA-DA-VERSAO", "RACK-INTERNO", "RACK-DA-VERSAO", "10.9.9.9", "AA:BB:CC", "FW-INTERNO", "NOTA-INTERNA-CHAMADO", "COFRE-CIFRADO", "PROJETO-DO-OUTRO", "Outro Cliente", "f1"])
      if (portal.includes(nao)) throw new Error(`vazou ${nao}`);
  });
  await caso("quem não é cliente não usa o portal", async () => {
    await deveFalhar(como(ANA, "select public.portal_meu($1)", [ORG_B]), /Sem acesso ao portal/);
    await deveFalhar(como(null, "select public.portal_meu($1)", [ORG_B]), /permission denied/);
  });
  await caso("pedido de atendimento: só no próprio local; a equipe vê", async () => {
    await deveFalhar(como(CLARA, "select public.portal_solicitar($1, 'l8', null, 'Câmera apagada', '', 2)", [ORG_B]), /Local não encontrado/);
    await deveFalhar(como(CLARA, "select public.portal_solicitar($1, 'l9', 'a-outro', 'Câmera apagada', '', 2)", [ORG_B]), /Equipamento não encontrado/);
    await como(CLARA, "select public.portal_solicitar($1, 'l9', 'a9', 'Câmera apagada', 'desde ontem', 3)", [ORG_B]);
    const r = await como(BETO, "select titulo from public.solicitacoes");
    if (r.rows.length !== 1) throw new Error("equipe não viu");
    await como(CLARA, "update public.solicitacoes set chamado_id = 'x'");
    const depois = await db.query("select chamado_id from public.solicitacoes");
    if ((depois.rows[0] as { chamado_id: string | null }).chamado_id !== null) throw new Error("cliente alterou a solicitação");
  });
  await caso("aceite: confere versão e código; não deixa aceitar projeto de outro", async () => {
    await deveFalhar(como(CLARA, "select public.portal_aceitar($1, 'p9', 1, 'errado')", [ORG_B]), /não confere/);
    await deveFalhar(como(CLARA, "select public.portal_aceitar($1, 'p8', 1, 'h1')", [ORG_B]), /Projeto não encontrado/);
    await como(CLARA, "select public.portal_aceitar($1, 'p9', 1, 'h1')", [ORG_B]);
    const r = await como(BETO, "select email, versao from public.aceites");
    if (JSON.stringify(r.rows) !== JSON.stringify([{ email: "Clara@Cliente.com", versao: 1 }])) throw new Error(JSON.stringify(r.rows));
    await deveFalhar(como(BETO, "delete from public.aceites"), /permission denied/);
  });
  await caso("admin tira o acesso", async () => {
    await como(BETO, "select public.revogar_acesso_cliente($1, 'CLARA@cliente.com')", [ORG_B]);
    await deveFalhar(como(CLARA, "select public.portal_meu($1)", [ORG_B]), /Sem acesso ao portal/);
  });

  console.log("Auditoria:");
  const evento = (usuarioId: string) => JSON.stringify({ id: `a-${usuarioId}`, organizacaoId: ORG_A, usuarioId, quando: "2026-12-02T12:00:00Z", acao: "projeto.criado", entidade: "projeto", entidadeId: "p1" });
  await caso("técnico registra evento em nome próprio", async () => {
    await como(ANA, "insert into public.auditoria (organizacao_id, id, dados) values ($1, $2, $3)", [ORG_A, `a-${ANA}`, evento(ANA)]);
  });
  await caso("não registra evento em nome de outro usuário", async () => {
    await deveFalhar(como(ANA, "insert into public.auditoria (organizacao_id, id, dados) values ($1, $2, $3)", [ORG_A, `a-${BETO}`, evento(BETO)]), /row-level security/);
  });
  await caso("evento não pode ser alterado", async () => {
    await deveFalhar(como(ANA, "update public.auditoria set dados = dados"), /permission denied/);
  });
  await caso("evento não pode ser apagado nem pelo dono do banco", async () => {
    await deveFalhar(db.query("delete from public.auditoria"), /não pode ser alterada/);
  });

  console.log("Fotos (Storage):");
  await caso("bucket de fotos é privado", async () => {
    const r = await db.query<{ public: boolean }>("select public from storage.buckets where id = 'fotos'");
    if (r.rows[0]?.public !== false) throw new Error("bucket público ou inexistente");
  });
  await caso("técnico envia foto na pasta da sua organização", async () => {
    await como(ANA, "insert into storage.objects (bucket_id, name) values ('fotos', $1)", [`${ORG_A}/p1/e1/f1`]);
  });
  await caso("não envia foto na pasta de outra organização", async () => {
    await deveFalhar(como(BETO, "insert into storage.objects (bucket_id, name) values ('fotos', $1)", [`${ORG_A}/p1/e1/f2`]), /row-level security/);
  });
  await caso("outra organização não vê a foto", async () => {
    const r = await como(BETO, "select * from storage.objects");
    if (r.rows.length !== 0) throw new Error("viu a foto");
  });

  console.log(`\n${total - falhas}/${total} verificações do banco passaram.`);
  process.exit(falhas ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
