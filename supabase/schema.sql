-- =====================================================================
-- Elitech Projetos · esquema do Supabase
-- Rodar no SQL Editor de um projeto Supabase NOVO (só você aplica; nada é aplicado automaticamente).
-- Idempotente: pode rodar de novo sem perder dados.
--
-- Modelo: cada coleção é uma tabela com o documento completo em `dados` (jsonb), mais colunas para
-- consulta. Multiempresa: toda linha tem `organizacao_id`; o acesso é decidido pela tabela `membros`.
-- Testado localmente com PGlite (npm run test:banco).
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------
-- 1) Organizações e membros
-- ---------------------------------------------------------------------
create table if not exists public.organizacoes (
  id        uuid primary key default gen_random_uuid(),
  nome      text not null check (length(trim(nome)) > 0),
  criada_em timestamptz not null default now()
);

create table if not exists public.membros (
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  usuario_id     uuid not null references auth.users(id) on delete cascade,
  papel          text not null check (papel in ('admin', 'tecnico', 'cliente')),
  -- Só para o papel "cliente" (portal, fase 9): qual cliente ele é.
  cliente_id     text,
  criado_em      timestamptz not null default now(),
  primary key (organizacao_id, usuario_id),
  constraint membros_cliente_coerente check ((papel = 'cliente') = (cliente_id is not null))
);
create index if not exists membros_usuario_idx on public.membros (usuario_id);

alter table public.organizacoes enable row level security;
alter table public.membros enable row level security;

-- "security definer": leem `membros` sem depender do RLS (evita recursão nas políticas).
create or replace function public.sou_equipe(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.membros
    where organizacao_id = p_org and usuario_id = auth.uid() and papel in ('admin', 'tecnico')
  )
$$;

create or replace function public.sou_admin(p_org uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.membros where organizacao_id = p_org and usuario_id = auth.uid() and papel = 'admin'
  )
$$;

-- Cria uma organização e torna quem chamou o administrador dela.
create or replace function public.criar_organizacao(p_nome text) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'É preciso estar logado.' using errcode = '42501'; end if;
  insert into public.organizacoes (nome) values (trim(p_nome)) returning id into v_id;
  insert into public.membros (organizacao_id, usuario_id, papel) values (v_id, auth.uid(), 'admin');
  return v_id;
end $$;

drop policy if exists "membro_ve_organizacao" on public.organizacoes;
create policy "membro_ve_organizacao" on public.organizacoes for select to authenticated
  using (exists (select 1 from public.membros m where m.organizacao_id = id and m.usuario_id = (select auth.uid())));

drop policy if exists "ve_propria_associacao" on public.membros;
create policy "ve_propria_associacao" on public.membros for select to authenticated
  using (usuario_id = (select auth.uid()) or public.sou_admin(organizacao_id));
drop policy if exists "admin_gerencia_membros" on public.membros;
create policy "admin_gerencia_membros" on public.membros for all to authenticated
  using (public.sou_admin(organizacao_id)) with check (public.sou_admin(organizacao_id));

-- ---------------------------------------------------------------------
-- 2) Tabelas de dados (uma por coleção)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['clientes', 'locais', 'projetos', 'auditoria', 'ativos', 'cofre', 'chamados', 'planos', 'monitores', 'catalogo'] loop
    execute format($f$
      create table if not exists public.%I (
        organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
        id             text not null,
        owner_id       uuid default auth.uid() references auth.users(id) on delete set null,
        dados          jsonb not null,
        atualizado_em  timestamptz not null default now(),
        constraint %I primary key (organizacao_id, id),
        -- o documento precisa dizer a mesma coisa que as colunas (evita linha "trocada" de organização)
        constraint %I check (dados->>'id' = id and dados->>'organizacaoId' = organizacao_id::text)
      )$f$, t, t || '_pkey', t || '_coerente');
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;

alter table public.locais    add column if not exists cliente_id text generated always as (dados->>'clienteId') stored;
alter table public.projetos  add column if not exists numero     text generated always as (dados->>'numero') stored;
alter table public.projetos  add column if not exists status     text generated always as (dados->>'status') stored;
alter table public.projetos  add column if not exists cliente_id text generated always as (dados->>'clienteId') stored;
alter table public.projetos  add column if not exists local_id   text generated always as (dados->>'localId') stored;

do $$ begin
  alter table public.projetos add constraint projetos_status_valido check (status in
    ('levantamento','aguardando_aprovacao','aprovado','em_execucao','pausado','concluido','recusado','cancelado'));
exception when duplicate_object then null; end $$;

create unique index if not exists projetos_numero_unico on public.projetos (organizacao_id, numero);
create index if not exists projetos_cliente_idx on public.projetos (organizacao_id, cliente_id);
create index if not exists locais_cliente_idx on public.locais (organizacao_id, cliente_id);

-- ---------------------------------------------------------------------
-- 3) Regras de acesso (RLS): só a equipe da organização (admin/técnico)
-- ---------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['clientes', 'locais', 'projetos', 'ativos', 'cofre', 'chamados', 'planos', 'monitores', 'catalogo'] loop
    execute format('drop policy if exists "equipe_le" on public.%I', t);
    execute format('drop policy if exists "equipe_cria" on public.%I', t);
    execute format('drop policy if exists "equipe_altera" on public.%I', t);
    execute format('drop policy if exists "admin_apaga" on public.%I', t);
    execute format('create policy "equipe_le" on public.%I for select to authenticated using (public.sou_equipe(organizacao_id))', t);
    execute format('create policy "equipe_cria" on public.%I for insert to authenticated with check (public.sou_equipe(organizacao_id))', t);
    execute format('create policy "equipe_altera" on public.%I for update to authenticated using (public.sou_equipe(organizacao_id)) with check (public.sou_equipe(organizacao_id))', t);
    execute format('create policy "admin_apaga" on public.%I for delete to authenticated using (public.sou_admin(organizacao_id))', t);
  end loop;
end $$;

-- Auditoria: só acrescenta, e cada um só registra em nome próprio.
drop policy if exists "equipe_le" on public.auditoria;
drop policy if exists "equipe_registra" on public.auditoria;
create policy "equipe_le" on public.auditoria for select to authenticated using (public.sou_equipe(organizacao_id));
create policy "equipe_registra" on public.auditoria for insert to authenticated
  with check (public.sou_equipe(organizacao_id) and dados->>'usuarioId' = (select auth.uid())::text);

-- ---------------------------------------------------------------------
-- 4) Travas de integridade (valem mesmo que alguém fale direto com a API)
-- ---------------------------------------------------------------------

-- Projeto sem as marcas de "foto enviada" (a sincronização pode mudá-las em projeto concluído).
create or replace function public.projeto_sem_marcas_de_envio(d jsonb) returns jsonb
language sql immutable set search_path = pg_catalog as $$
  select d || jsonb_build_object('etapas', coalesce((
    select jsonb_agg(
      e.valor || jsonb_build_object('fotos', coalesce((
        select jsonb_agg(f.valor - 'enviada' order by f.ordem)
        from jsonb_array_elements(e.valor->'fotos') with ordinality as f(valor, ordem)), '[]'::jsonb))
      order by e.ordem)
    from jsonb_array_elements(d->'etapas') with ordinality as e(valor, ordem)), '[]'::jsonb))
  -- plantas (fase 4) também têm a marca "enviada"
  || case when d ? 'plantas' then jsonb_build_object('plantas', coalesce((
       select jsonb_agg(pl.valor - 'enviada' order by pl.ordem)
       from jsonb_array_elements(d->'plantas') with ordinality as pl(valor, ordem)), '[]'::jsonb))
     else '{}'::jsonb end
$$;

create or replace function public.proteger_projeto() returns trigger
language plpgsql set search_path = public as $$
declare
  v_antigo text := old.dados->>'status';
  v_novo   text := new.dados->>'status';
begin
  if tg_op = 'UPDATE' then
    -- Concluído/cancelado: só reabrir (ou a nuvem marcar foto enviada).
    if v_antigo in ('concluido', 'cancelado') and v_novo = v_antigo
       and public.projeto_sem_marcas_de_envio(new.dados) <> public.projeto_sem_marcas_de_envio(old.dados) then
      raise exception 'Projeto % não pode ser alterado. Reabra-o primeiro.', v_antigo using errcode = 'P0001';
    end if;
    if v_antigo = 'concluido' and v_novo not in ('concluido', 'em_execucao') then
      raise exception 'Projeto concluído só pode ser reaberto para execução.' using errcode = 'P0001';
    end if;
    -- Versões do documento são imutáveis: todas as antigas continuam iguais.
    if exists (
      select 1 from jsonb_array_elements(coalesce(old.dados->'documentos', '[]'::jsonb)) d
      where not coalesce(new.dados->'documentos', '[]'::jsonb) @> jsonb_build_array(d)
    ) then
      raise exception 'Versões emitidas do documento não podem ser alteradas nem apagadas.' using errcode = 'P0001';
    end if;
  end if;

  -- Etapa concluída precisa do checklist obrigatório completo e, se exigir, de foto.
  if exists (
    select 1 from jsonb_array_elements(coalesce(new.dados->'etapas', '[]'::jsonb)) e
    where e->>'status' = 'concluida' and (
      exists (select 1 from jsonb_array_elements(e->'checklist') c
              where (c->>'obrigatorio')::boolean and not (c->>'feito')::boolean)
      or ((e->>'exigeFoto')::boolean and jsonb_array_length(coalesce(e->'fotos', '[]'::jsonb)) = 0)
    )
  ) then
    raise exception 'Etapa concluída sem checklist obrigatório completo ou sem foto.' using errcode = 'P0001';
  end if;

  -- Execução só depois da aprovação registrada.
  if v_novo in ('aprovado', 'em_execucao', 'pausado', 'concluido') and new.dados->'aprovacao' is null then
    raise exception 'Projeto sem aprovação registrada não pode estar %.', v_novo using errcode = 'P0001';
  end if;

  new.atualizado_em := now();
  return new;
end $$;

drop trigger if exists projetos_protegidos on public.projetos;
create trigger projetos_protegidos before insert or update on public.projetos
  for each row execute function public.proteger_projeto();

create or replace function public.tocar_atualizado_em() returns trigger
language plpgsql set search_path = public as $$
begin new.atualizado_em := now(); return new; end $$;

do $$
declare t text;
begin
  foreach t in array array['clientes', 'locais', 'ativos', 'cofre', 'chamados', 'planos', 'monitores', 'catalogo'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_tocar', t);
    execute format('create trigger %I before update on public.%I for each row execute function public.tocar_atualizado_em()', t || '_tocar', t);
  end loop;
end $$;

-- Cofre: só texto cifrado. Recusa linha com senha ou nome do acesso em claro (defesa extra contra bug no app).
alter table public.cofre drop constraint if exists cofre_so_cifrado;
alter table public.cofre add constraint cofre_so_cifrado check (
  dados->>'tipo' in ('chave', 'segredo') and not (dados ? 'senha') and not (dados ? 'rotulo') and not (dados ? 'usuario')
);

create or replace function public.auditoria_imutavel() returns trigger
language plpgsql set search_path = public as $$
begin raise exception 'A trilha de auditoria não pode ser alterada nem apagada.' using errcode = 'P0001'; end $$;

drop trigger if exists auditoria_so_acrescenta on public.auditoria;
create trigger auditoria_so_acrescenta before update or delete on public.auditoria
  for each row execute function public.auditoria_imutavel();

-- ---------------------------------------------------------------------
-- 5) Permissões da API: visitante (anon) não acessa nada
-- ---------------------------------------------------------------------
revoke all on public.organizacoes, public.membros, public.clientes, public.locais, public.projetos, public.auditoria, public.ativos, public.cofre, public.chamados, public.planos, public.monitores, public.catalogo from anon;
revoke all on public.organizacoes, public.membros, public.clientes, public.locais, public.projetos, public.auditoria, public.ativos, public.cofre, public.chamados, public.planos, public.monitores, public.catalogo from authenticated;
grant select on public.organizacoes to authenticated;
grant select, insert, update, delete on public.membros to authenticated;
grant select, insert, update, delete on public.clientes, public.locais, public.projetos, public.ativos, public.cofre, public.chamados, public.planos, public.monitores, public.catalogo to authenticated;
grant select, insert on public.auditoria to authenticated;

revoke execute on function public.sou_equipe(uuid), public.sou_admin(uuid), public.criar_organizacao(text) from public, anon;
grant execute on function public.sou_equipe(uuid), public.sou_admin(uuid), public.criar_organizacao(text) to authenticated;

-- ---------------------------------------------------------------------
-- 6) Fotos: bucket PRIVADO, pasta por organização (org/projeto/etapa/foto)
-- ---------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    -- application/octet-stream: capturas de rede (fase 10), sempre cifradas no aparelho antes de subir.
    values ('fotos', 'fotos', false, 8388608, array['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream'])
    on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

    drop policy if exists "equipe_le_fotos" on storage.objects;
    drop policy if exists "equipe_envia_fotos" on storage.objects;
    drop policy if exists "equipe_substitui_fotos" on storage.objects;
    drop policy if exists "equipe_apaga_fotos" on storage.objects;
    create policy "equipe_le_fotos" on storage.objects for select to authenticated
      using (bucket_id = 'fotos' and public.sou_equipe(((storage.foldername(name))[1])::uuid));
    create policy "equipe_envia_fotos" on storage.objects for insert to authenticated
      with check (bucket_id = 'fotos' and public.sou_equipe(((storage.foldername(name))[1])::uuid));
    create policy "equipe_substitui_fotos" on storage.objects for update to authenticated
      using (bucket_id = 'fotos' and public.sou_equipe(((storage.foldername(name))[1])::uuid));
    create policy "equipe_apaga_fotos" on storage.objects for delete to authenticated
      using (bucket_id = 'fotos' and public.sou_equipe(((storage.foldername(name))[1])::uuid));
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Monitoramento (fase 8): agentes do Uptime Kuma e leituras
-- O agente NÃO faz login: usa um token próprio (o banco guarda só o SHA-256) e só consegue
-- chamar registrar_leituras. Ele não lê nada. Leituras são do app só para leitura (equipe).
-- ---------------------------------------------------------------------
create table if not exists public.agentes (
  id             uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  nome           text not null check (length(nome) between 1 and 80),
  hash_token     bytea not null unique,
  criado_em      timestamptz not null default now(),
  ultimo_uso     timestamptz,
  revogado       boolean not null default false
);
alter table public.agentes enable row level security;
drop policy if exists "admin_le_agentes" on public.agentes;
create policy "admin_le_agentes" on public.agentes for select to authenticated using (public.sou_admin(organizacao_id));

create table if not exists public.leituras (
  id             bigint generated always as identity primary key,
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  agente_id      uuid references public.agentes(id) on delete set null,
  monitor        text not null check (length(monitor) between 1 and 200),
  estado         text not null check (estado in ('up', 'down', 'manutencao')),
  latencia_ms    integer check (latencia_ms between 0 and 600000),
  quando         timestamptz not null,
  recebido_em    timestamptz not null default now()
);
create index if not exists leituras_org_quando on public.leituras (organizacao_id, quando);
alter table public.leituras enable row level security;
drop policy if exists "equipe_le_leituras" on public.leituras;
create policy "equipe_le_leituras" on public.leituras for select to authenticated using (public.sou_equipe(organizacao_id));

revoke all on public.agentes, public.leituras from anon, authenticated;
grant select (id, organizacao_id, nome, criado_em, ultimo_uso, revogado) on public.agentes to authenticated;
grant select on public.leituras to authenticated;

-- Admin cria o agente; o token sai UMA vez (244 bits aleatórios).
create or replace function public.criar_agente(p_org uuid, p_nome text) returns table (id uuid, token text)
language plpgsql security definer set search_path = public as $$
declare v_token text := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
        v_id uuid;
begin
  if not public.sou_admin(p_org) then raise exception 'Só o admin cria agentes.' using errcode = '42501'; end if;
  insert into public.agentes (organizacao_id, nome, hash_token) values (p_org, trim(p_nome), sha256(convert_to(v_token, 'UTF8'))) returning agentes.id into v_id;
  return query select v_id, v_token;
end $$;

create or replace function public.revogar_agente(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update public.agentes set revogado = true where agentes.id = p_id and public.sou_admin(organizacao_id);
  if not found then raise exception 'Agente não encontrado.' using errcode = '42501'; end if;
end $$;

-- Chamado pelo agente (papel anon). Valida token, tamanho do lote e datas; guarda 30 dias.
create or replace function public.registrar_leituras(p_token text, p_leituras jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare v_agente public.agentes; v_n integer;
begin
  select * into v_agente from public.agentes where hash_token = sha256(convert_to(coalesce(p_token, ''), 'UTF8')) and not revogado;
  if not found then raise exception 'Token de agente inválido.' using errcode = '28000'; end if;
  if jsonb_typeof(p_leituras) <> 'array' or jsonb_array_length(p_leituras) > 500 then
    raise exception 'Envie de 0 a 500 leituras por vez.' using errcode = '22023';
  end if;
  insert into public.leituras (organizacao_id, agente_id, monitor, estado, latencia_ms, quando)
  select v_agente.organizacao_id, v_agente.id, l->>'chave', l->>'estado', (l->>'latenciaMs')::integer, (l->>'quando')::timestamptz
  from jsonb_array_elements(p_leituras) l
  where (l->>'quando')::timestamptz between now() - interval '1 day' and now() + interval '5 minutes';
  get diagnostics v_n = row_count;
  update public.agentes set ultimo_uso = now() where agentes.id = v_agente.id;
  delete from public.leituras where organizacao_id = v_agente.organizacao_id and quando < now() - interval '30 days';
  return v_n;
end $$;

revoke execute on function public.criar_agente(uuid, text), public.revogar_agente(uuid), public.registrar_leituras(text, jsonb) from public;
grant execute on function public.criar_agente(uuid, text), public.revogar_agente(uuid) to authenticated;
grant execute on function public.registrar_leituras(text, jsonb) to anon, authenticated;


-- ---------------------------------------------------------------------
-- Portal do cliente (fase 9)
-- O cliente NÃO lê as tabelas: só chama funções que devolvem o que é dele, já filtrado
-- (sem anotações, fotos, diagrama, IP/MAC, notas internas e nunca o cofre).
-- ---------------------------------------------------------------------
create table if not exists public.convites (
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  email          text not null check (email = lower(email) and email like '%_@_%'),
  cliente_id     text not null,
  criado_por     uuid references auth.users(id) on delete set null,
  criado_em      timestamptz not null default now(),
  aceito_em      timestamptz,
  primary key (organizacao_id, email)
);
alter table public.convites enable row level security;
drop policy if exists "admin_le_convites" on public.convites;
create policy "admin_le_convites" on public.convites for select to authenticated using (public.sou_admin(organizacao_id));

create table if not exists public.solicitacoes (
  id             uuid primary key default gen_random_uuid(),
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  cliente_id     text not null,
  usuario_id     uuid references auth.users(id) on delete set null,
  local_id       text not null,
  ativo_id       text,
  titulo         text not null check (length(titulo) between 3 and 120),
  descricao      text not null default '' check (length(descricao) <= 2000),
  urgencia       smallint not null check (urgencia between 1 and 3),
  criada_em      timestamptz not null default now(),
  chamado_id     text,
  convertida_em  timestamptz
);
create index if not exists solicitacoes_pendentes on public.solicitacoes (organizacao_id) where chamado_id is null;
alter table public.solicitacoes enable row level security;
drop policy if exists "equipe_le_solicitacoes" on public.solicitacoes;
create policy "equipe_le_solicitacoes" on public.solicitacoes for select to authenticated using (public.sou_equipe(organizacao_id));
drop policy if exists "equipe_converte_solicitacoes" on public.solicitacoes;
create policy "equipe_converte_solicitacoes" on public.solicitacoes for update to authenticated
  using (public.sou_equipe(organizacao_id)) with check (public.sou_equipe(organizacao_id));

create table if not exists public.aceites (
  organizacao_id uuid not null references public.organizacoes(id) on delete cascade,
  projeto_id     text not null,
  versao         integer not null,
  hash           text not null,
  cliente_id     text not null,
  usuario_id     uuid references auth.users(id) on delete set null,
  email          text not null,
  quando         timestamptz not null default now(),
  primary key (organizacao_id, projeto_id, versao)
);
alter table public.aceites enable row level security;
drop policy if exists "equipe_le_aceites" on public.aceites;
create policy "equipe_le_aceites" on public.aceites for select to authenticated using (public.sou_equipe(organizacao_id));

revoke all on public.convites, public.solicitacoes, public.aceites from anon, authenticated;
grant select on public.convites, public.solicitacoes, public.aceites to authenticated;
grant update (chamado_id, convertida_em) on public.solicitacoes to authenticated;

-- Qual cliente o usuário é nesta organização (null = não é cliente).
create or replace function public.meu_cliente(p_org uuid) returns text
language sql stable security definer set search_path = public as $$
  select cliente_id from public.membros where organizacao_id = p_org and usuario_id = auth.uid() and papel = 'cliente'
$$;

create or replace function public.exigir_cliente(p_org uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare v text := public.meu_cliente(p_org);
begin
  if v is null then raise exception 'Sem acesso ao portal.' using errcode = '42501'; end if;
  return v;
end $$;

create or replace function public.convidar_cliente(p_org uuid, p_cliente text, p_email text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.sou_admin(p_org) then raise exception 'Só o admin convida.' using errcode = '42501'; end if;
  if not exists (select 1 from public.clientes where organizacao_id = p_org and id = p_cliente and dados->>'anonimizadoEm' is null) then
    raise exception 'Cliente não encontrado.' using errcode = 'P0002';
  end if;
  insert into public.convites (organizacao_id, email, cliente_id, criado_por) values (p_org, lower(trim(p_email)), p_cliente, auth.uid())
  on conflict (organizacao_id, email) do update set cliente_id = excluded.cliente_id, criado_em = now(), aceito_em = null;
end $$;

-- Admin tira o acesso: apaga o convite e o vínculo de quem tem aquele e-mail (só papel cliente).
create or replace function public.revogar_acesso_cliente(p_org uuid, p_email text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.sou_admin(p_org) then raise exception 'Só o admin tira acesso.' using errcode = '42501'; end if;
  delete from public.membros m using auth.users u
   where m.organizacao_id = p_org and m.papel = 'cliente' and m.usuario_id = u.id and lower(u.email) = lower(trim(p_email));
  delete from public.convites where organizacao_id = p_org and email = lower(trim(p_email));
end $$;

-- Chamado pelo app depois do login: vira cliente quem tem convite para o e-mail CONFIRMADO.
create or replace function public.aceitar_convites() returns integer
language plpgsql security definer set search_path = public as $$
declare v_email text; v_n integer;
begin
  select lower(email) into v_email from auth.users where id = auth.uid() and email_confirmed_at is not null;
  if v_email is null then return 0; end if;
  insert into public.membros (organizacao_id, usuario_id, papel, cliente_id)
  select c.organizacao_id, auth.uid(), 'cliente', c.cliente_id from public.convites c where c.email = v_email and c.aceito_em is null
  on conflict (organizacao_id, usuario_id) do nothing;
  get diagnostics v_n = row_count;
  update public.convites set aceito_em = now() where email = v_email and aceito_em is null;
  return v_n;
end $$;

-- Tudo o que o cliente vê, já filtrado.
create or replace function public.portal_meu(p_org uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare v_cli text := public.exigir_cliente(p_org);
begin
  return jsonb_build_object(
    'cliente', (select jsonb_build_object('nome', dados->>'nome') from public.clientes where organizacao_id = p_org and id = v_cli),
    'locais', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nome', dados->>'nome') order by dados->>'nome')
      from public.locais where organizacao_id = p_org and cliente_id = v_cli), '[]'::jsonb),
    'projetos', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'numero', p.dados->>'numero', 'titulo', p.dados->>'titulo', 'status', p.dados->>'status',
        'etapas', (select coalesce(jsonb_agg(jsonb_build_object('frente', e->>'frente', 'nome', e->>'nome', 'fase', e->>'fase', 'status', e->>'status',
                     'previstaInicio', e->>'previstaInicio', 'previstaFim', e->>'previstaFim', 'concluidaEm', e->>'concluidaEm')), '[]'::jsonb)
                   from jsonb_array_elements(coalesce(p.dados->'etapas', '[]'::jsonb)) e),
        'documentos', (select coalesce(jsonb_agg(jsonb_build_object('versao', (d->>'versao')::int, 'emitidoEm', d->>'emitidoEm', 'hash', d->>'hash', 'escopo', d->>'escopo', 'responsavelTecnico', d->>'responsavelTecnico',
                     'itens', (select coalesce(jsonb_agg(jsonb_build_object('tipo', i->>'tipo', 'descricao', i->>'descricao', 'fabricante', i->>'fabricante',
                                 'codigo', i->>'codigo', 'unidade', i->>'unidade', 'quantidade', (i->>'quantidade')::numeric)), '[]'::jsonb)
                               from jsonb_array_elements(coalesce(d->'itens', '[]'::jsonb)) i))), '[]'::jsonb)
                   from jsonb_array_elements(coalesce(p.dados->'documentos', '[]'::jsonb)) d),
        'aprovadaVersao', (p.dados->'aprovacao'->>'versaoDocumento')::int,
        'aceites', (select coalesce(jsonb_agg(jsonb_build_object('versao', a.versao, 'quando', a.quando)), '[]'::jsonb)
                    from public.aceites a where a.organizacao_id = p_org and a.projeto_id = p.id)
      ) order by p.dados->>'numero' desc) from public.projetos p where p.organizacao_id = p_org and p.cliente_id = v_cli), '[]'::jsonb),
    'ativos', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'codigo', dados->>'codigo', 'nome', dados->>'nome', 'tipo', dados->>'tipo',
        'fabricante', dados->>'fabricante', 'modelo', dados->>'modelo', 'numeroSerie', dados->>'numeroSerie', 'localId', dados->>'localId',
        'instaladoEm', dados->>'instaladoEm', 'garantiaAte', dados->>'garantiaAte', 'status', dados->>'status') order by dados->>'codigo')
      from public.ativos where organizacao_id = p_org and dados->>'clienteId' = v_cli), '[]'::jsonb),
    'chamados', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'numero', dados->>'numero', 'titulo', dados->>'titulo', 'tipo', dados->>'tipo',
        'status', dados->>'status', 'prioridade', dados->>'prioridade', 'abertoEm', dados->>'abertoEm', 'resolvidoEm', dados->>'resolvidoEm',
        'solucao', dados->>'solucao',
        'acompanhamentos', (select coalesce(jsonb_agg(a), '[]'::jsonb) from jsonb_array_elements(coalesce(dados->'acompanhamentos', '[]'::jsonb)) a where a->>'tipo' <> 'nota')
      ) order by dados->>'numero' desc) from public.chamados where organizacao_id = p_org and dados->>'clienteId' = v_cli), '[]'::jsonb),
    'monitores', coalesce((select jsonb_agg(jsonb_build_object('nome', dados->>'nome', 'ativoId', dados->>'ativoId', 'estado', dados->>'estado', 'desde', dados->>'desde'))
      from public.monitores where organizacao_id = p_org and dados->>'clienteId' = v_cli), '[]'::jsonb),
    'solicitacoes', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'titulo', titulo, 'criadaEm', criada_em) order by criada_em desc)
      from public.solicitacoes where organizacao_id = p_org and cliente_id = v_cli and chamado_id is null), '[]'::jsonb)
  );
end $$;

create or replace function public.portal_solicitar(p_org uuid, p_local text, p_ativo text, p_titulo text, p_descricao text, p_urgencia int) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_cli text := public.exigir_cliente(p_org); v_id uuid;
begin
  if not exists (select 1 from public.locais where organizacao_id = p_org and id = p_local and cliente_id = v_cli) then
    raise exception 'Local não encontrado.' using errcode = '42501';
  end if;
  if p_ativo is not null and not exists (select 1 from public.ativos where organizacao_id = p_org and id = p_ativo and dados->>'clienteId' = v_cli) then
    raise exception 'Equipamento não encontrado.' using errcode = '42501';
  end if;
  if (select count(*) from public.solicitacoes where organizacao_id = p_org and cliente_id = v_cli and criada_em > now() - interval '1 day') >= 20 then
    raise exception 'Muitos pedidos hoje. Fale com a Elitech por telefone.' using errcode = '54000';
  end if;
  insert into public.solicitacoes (organizacao_id, cliente_id, usuario_id, local_id, ativo_id, titulo, descricao, urgencia)
  values (p_org, v_cli, auth.uid(), p_local, p_ativo, trim(p_titulo), coalesce(trim(p_descricao), ''), p_urgencia) returning id into v_id;
  return v_id;
end $$;

-- Aceite eletrônico da proposta: só do próprio projeto, versão e código de integridade conferidos.
create or replace function public.portal_aceitar(p_org uuid, p_projeto text, p_versao int, p_hash text) returns timestamptz
language plpgsql security definer set search_path = public as $$
declare v_cli text := public.exigir_cliente(p_org); v_dados jsonb; v_quando timestamptz;
begin
  select dados into v_dados from public.projetos where organizacao_id = p_org and id = p_projeto and cliente_id = v_cli;
  if v_dados is null then raise exception 'Projeto não encontrado.' using errcode = '42501'; end if;
  if v_dados->>'status' not in ('levantamento', 'aguardando_aprovacao') then
    raise exception 'Esta proposta não está aguardando aprovação.' using errcode = 'P0001';
  end if;
  if not exists (select 1 from jsonb_array_elements(coalesce(v_dados->'documentos', '[]'::jsonb)) d where (d->>'versao')::int = p_versao and d->>'hash' = p_hash) then
    raise exception 'Versão ou código de integridade não confere.' using errcode = 'P0001';
  end if;
  insert into public.aceites (organizacao_id, projeto_id, versao, hash, cliente_id, usuario_id, email)
  values (p_org, p_projeto, p_versao, p_hash, v_cli, auth.uid(), (select email from auth.users where id = auth.uid()))
  on conflict (organizacao_id, projeto_id, versao) do nothing;
  select quando into v_quando from public.aceites where organizacao_id = p_org and projeto_id = p_projeto and versao = p_versao;
  return v_quando;
end $$;

revoke execute on function public.meu_cliente(uuid), public.exigir_cliente(uuid), public.convidar_cliente(uuid, text, text),
  public.revogar_acesso_cliente(uuid, text), public.aceitar_convites(), public.portal_meu(uuid),
  public.portal_solicitar(uuid, text, text, text, text, int), public.portal_aceitar(uuid, text, int, text) from public, anon;
grant execute on function public.convidar_cliente(uuid, text, text), public.revogar_acesso_cliente(uuid, text), public.aceitar_convites(),
  public.portal_meu(uuid), public.portal_solicitar(uuid, text, text, text, text, int), public.portal_aceitar(uuid, text, int, text) to authenticated;

-- ---------------------------------------------------------------------
-- 7) Primeiro acesso (rode UMA vez, trocando o e-mail):
--   insert into public.organizacoes (nome) values ('Elitech') returning id;
--   insert into public.membros (organizacao_id, usuario_id, papel)
--   select '<id acima>', id, 'admin' from auth.users where email = 'SEU-EMAIL';
-- ---------------------------------------------------------------------
