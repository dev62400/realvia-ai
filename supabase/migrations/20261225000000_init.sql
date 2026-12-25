-- REALVIA AI : schéma initial.
-- Principe de sécurité : le navigateur ne peut que LIRE les données de son espace (RLS).
-- Toute écriture passe par le serveur Next.js ou le worker, avec la clé secrète.

create type member_role as enum ('owner', 'editor');
create type project_status as enum ('draft', 'storyboard', 'storyboard_ready', 'animating', 'rendering', 'ready', 'failed');
create type scene_status as enum ('draft', 'keyframe_pending', 'keyframe_ready', 'clip_pending', 'ready', 'failed');
create type asset_status as enum ('pending', 'ready', 'failed');
create type job_type as enum ('product_analyze', 'character_generate', 'scene_keyframe', 'scene_animate', 'project_render');
create type job_status as enum ('queued', 'running', 'succeeded', 'failed');

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text not null default '',
  role text not null default 'user' check (role in ('user', 'admin')),
  created_at timestamptz not null default now()
);

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  plan text not null default 'decouverte',
  credits integer not null default 0 check (credits >= 0),
  suspended boolean not null default false,
  stripe_customer_id text unique,
  stripe_subscription_id text unique,
  subscription_status text,
  current_period_end timestamptz,
  created_at timestamptz not null default now()
);

create table public.workspace_members (
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role member_role not null default 'editor',
  created_at timestamptz not null default now(),
  primary key (workspace_id, user_id)
);
create index on public.workspace_members (user_id);

create table public.brand_kits (
  workspace_id uuid primary key references public.workspaces (id) on delete cascade,
  name text not null default '',
  logo_path text,
  primary_color text not null default '#7C5CFF',
  secondary_color text not null default '#FFFFFF',
  tone text not null default 'naturel',
  guidelines text not null default '',
  banned_words text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  source_url text,
  description text not null default '',
  price text,
  compare_at_price text,
  currency text,
  images text[] not null default '{}',
  video_path text,
  claims text[] not null default '{}',
  analysis jsonb,
  status asset_status not null default 'pending',
  error text,
  created_at timestamptz not null default now()
);
create index on public.products (workspace_id, created_at desc);

create table public.characters (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null,
  attributes jsonb not null,
  identity_prompt text not null,
  voice jsonb not null,
  portrait_path text,
  sheet_path text,
  status asset_status not null default 'pending',
  sandbox boolean not null default false,
  error text,
  created_at timestamptz not null default now()
);
create index on public.characters (workspace_id, created_at desc);

create table public.scripts (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  title text not null,
  brief jsonb not null,
  variants jsonb not null,
  created_at timestamptz not null default now()
);
create index on public.scripts (workspace_id, created_at desc);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  title text not null,
  product_id uuid references public.products (id) on delete set null,
  character_id uuid references public.characters (id) on delete set null,
  brief jsonb not null,            -- style, ton, langue, format, durée, décor, résolution
  settings jsonb not null,         -- sous-titres, logo, prix, musique, mention IA
  voice jsonb not null,
  engine text not null check (engine in ('studio', 'natif', 'sandbox')),
  auto_animate boolean not null default false,
  status project_status not null default 'draft',
  error text,
  output_path text,
  poster_path text,
  output_duration numeric,
  render_stale boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.projects (workspace_id, created_at desc);

create table public.scenes (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  position integer not null,
  kind text not null check (kind in ('talking', 'broll')),
  line text not null default '',
  action text not null default '',
  shot text not null default '',
  target_seconds numeric not null,
  keyframe_path text,
  audio_path text,
  words jsonb,
  clip_path text,
  clip_duration numeric,
  trim_start numeric not null default 0 check (trim_start >= 0),
  trim_end numeric not null default 0 check (trim_end >= 0),
  status scene_status not null default 'draft',
  error text,
  updated_at timestamptz not null default now()
);
create index on public.scenes (project_id, position);

-- File d'attente -----------------------------------------------------------
create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  type job_type not null,
  project_id uuid references public.projects (id) on delete cascade,
  scene_id uuid references public.scenes (id) on delete cascade,
  target_id uuid,
  credits integer not null default 0,      -- remboursés si le job échoue définitivement
  status job_status not null default 'queued',
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  run_after timestamptz not null default now(),
  locked_by text,
  heartbeat_at timestamptz,
  provider_state jsonb,                    -- tâche déjà lancée chez le fournisseur : on la reprend, on ne la repaie pas
  error text,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index jobs_queue_idx on public.jobs (run_after) where status = 'queued';
create index on public.jobs (project_id);
create index on public.jobs (workspace_id, created_at desc);
-- Jamais deux jobs actifs identiques sur la même cible.
create unique index jobs_one_active on public.jobs (type, target_id) where status in ('queued', 'running');

-- Coût réel de chaque appel fournisseur ------------------------------------
create table public.api_calls (
  id bigint generated always as identity primary key,
  workspace_id uuid references public.workspaces (id) on delete set null,
  project_id uuid references public.projects (id) on delete set null,
  job_id uuid references public.jobs (id) on delete set null,
  provider text not null,
  model text not null,
  operation text not null,
  units numeric not null default 0,
  unit text not null default '',
  cost_usd numeric(12, 6) not null default 0,
  ok boolean not null,
  latency_ms integer,
  error text,
  created_at timestamptz not null default now()
);
create index on public.api_calls (created_at desc);
create index on public.api_calls (workspace_id);

create table public.credit_ledger (
  id bigint generated always as identity primary key,
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  delta integer not null,
  reason text not null,
  ref text unique,                         -- clé d'idempotence
  created_at timestamptz not null default now()
);
create index on public.credit_ledger (workspace_id, created_at desc);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid references public.workspaces (id) on delete set null,
  stripe_ref text not null unique,
  kind text not null check (kind in ('subscription', 'pack')),
  label text not null,
  amount_cents integer not null,
  currency text not null,
  created_at timestamptz not null default now()
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_email text not null,
  content_ref text not null,
  category text not null,
  details text not null,
  status text not null default 'open' check (status in ('open', 'resolved')),
  created_at timestamptz not null default now()
);

create table public.admin_log (
  id bigint generated always as identity primary key,
  admin_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target text not null,
  created_at timestamptz not null default now()
);

-- Inscription : profil + espace + marque + crédits de bienvenue -------------
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ws uuid;
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, coalesce(new.email, ''), left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120));
  insert into public.workspaces (name, credits)
  values (left(coalesce(nullif(new.raw_user_meta_data ->> 'company', ''), 'Mon espace'), 80), 60)
  returning id into ws;
  insert into public.workspace_members (workspace_id, user_id, role) values (ws, new.id, 'owner');
  insert into public.brand_kits (workspace_id) values (ws);
  insert into public.credit_ledger (workspace_id, delta, reason, ref) values (ws, 60, 'Crédits de bienvenue', 'welcome:' || ws);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Crédits : un seul chemin, atomique et idempotent --------------------------
create function public.move_credits(p_workspace uuid, p_delta integer, p_reason text, p_ref text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  -- Verrou d'abord : deux dépenses simultanées sont traitées l'une après l'autre.
  perform 1 from public.workspaces where id = p_workspace for update;
  if not found then return false; end if;
  if p_ref is not null and exists (select 1 from public.credit_ledger where ref = p_ref) then
    return true;
  end if;
  update public.workspaces set credits = credits + p_delta
   where id = p_workspace and credits + p_delta >= 0;
  if not found then return false; end if;
  insert into public.credit_ledger (workspace_id, delta, reason, ref) values (p_workspace, p_delta, p_reason, p_ref);
  return true;
end $$;

-- Débite et met en file dans la même transaction : jamais l'un sans l'autre.
create function public.enqueue_jobs(p_workspace uuid, p_reason text, p_jobs jsonb)
returns text language plpgsql security definer set search_path = '' as $$
declare total integer;
begin
  select coalesce(sum((j ->> 'credits')::integer), 0) into total from jsonb_array_elements(p_jobs) j;
  if exists (select 1 from public.workspaces where id = p_workspace and suspended) then return 'suspended'; end if;
  if total > 0 and not public.move_credits(p_workspace, -total, p_reason) then return 'insufficient_credits'; end if;
  insert into public.jobs (workspace_id, type, project_id, scene_id, target_id, credits)
  select p_workspace, (j ->> 'type')::public.job_type, (j ->> 'project_id')::uuid, (j ->> 'scene_id')::uuid,
         (j ->> 'target_id')::uuid, coalesce((j ->> 'credits')::integer, 0)
  from jsonb_array_elements(p_jobs) j;
  -- États marqués ici, avant que le job ne soit visible d'un worker.
  update public.scenes s set error = null, updated_at = now(),
         status = case j ->> 'type' when 'scene_keyframe' then 'keyframe_pending' else 'clip_pending' end::public.scene_status
  from jsonb_array_elements(p_jobs) j where s.id = (j ->> 'scene_id')::uuid and s.workspace_id = p_workspace;
  update public.projects p set error = null, updated_at = now(),
         status = case x.type when 'scene_keyframe' then 'storyboard' when 'scene_animate' then 'animating' else 'rendering' end::public.project_status
  from (select distinct (j ->> 'project_id')::uuid as id, j ->> 'type' as type from jsonb_array_elements(p_jobs) j) x
  where p.id = x.id and p.workspace_id = p_workspace;
  return 'ok';
exception when unique_violation then
  return 'already_running';
end $$;

-- Recalcule l'état d'un projet d'après ses scènes. Le verrou évite qu'une scène en retard écrase l'état le plus récent.
create function public.sync_project(p_project uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare st text;
begin
  perform 1 from public.projects where id = p_project for update;
  select case
    when bool_or(status = 'keyframe_pending') then 'storyboard'
    when bool_or(status = 'clip_pending') then 'animating'
    when bool_or(status = 'failed') then 'failed'
    when bool_or(status = 'draft') then 'draft'
    when bool_or(status = 'keyframe_ready') then 'storyboard_ready'
    else 'complete' end into st
  from public.scenes where project_id = p_project;
  if st <> 'complete' then
    update public.projects set status = st::public.project_status, updated_at = now(),
      error = case when st = 'failed' then (select error from public.scenes where project_id = p_project and status = 'failed' order by position limit 1) end
    where id = p_project;
  end if;
  return st;
end $$;

-- Prise de job par un worker, avec limite de parallélisme par espace.
create function public.claim_job(p_worker text, p_max_per_workspace integer default 4)
returns setof public.jobs language plpgsql security definer set search_path = '' as $$
begin
  return query
  update public.jobs set status = 'running', locked_by = p_worker, heartbeat_at = now(), attempts = attempts + 1
  where id = (
    select j.id from public.jobs j
    where j.status = 'queued' and j.run_after <= now()
      and (select count(*) from public.jobs r where r.workspace_id = j.workspace_id and r.status = 'running') < p_max_per_workspace
    order by j.run_after limit 1 for update skip locked
  ) returning *;
end $$;

-- Un worker mort ne bloque pas la file : ses jobs repartent.
create function public.requeue_stale_jobs(p_seconds integer default 120)
returns integer language sql security definer set search_path = '' as $$
  with stale as (
    update public.jobs set status = 'queued', locked_by = null, run_after = now()
    where status = 'running' and heartbeat_at < now() - make_interval(secs => p_seconds)
    returning 1
  ) select count(*)::integer from stale;
$$;

-- Échec définitif + remboursement.
create function public.fail_job(p_job uuid, p_error text)
returns void language plpgsql security definer set search_path = '' as $$
declare j public.jobs;
begin
  update public.jobs set status = 'failed', error = p_error, finished_at = now()
  where id = p_job and status = 'running' returning * into j;
  if found and j.credits > 0 then
    perform public.move_credits(j.workspace_id, j.credits, 'Remboursement : génération échouée', 'refund:' || j.id);
  end if;
end $$;

-- Agrégats de l'espace administrateur ---------------------------------------
create function public.admin_stats(p_days integer default 30)
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'new_users', (select count(*) from public.profiles where created_at > now() - make_interval(days => p_days)),
    'subscribers', (select count(*) from public.workspaces where subscription_status in ('active', 'trialing')),
    'revenue_cents', (select coalesce(sum(amount_cents), 0) from public.payments where created_at > now() - make_interval(days => p_days)),
    'cost_usd', (select coalesce(sum(cost_usd), 0) from public.api_calls where created_at > now() - make_interval(days => p_days)),
    'videos', (select count(*) from public.jobs where type = 'project_render' and status = 'succeeded' and created_at > now() - make_interval(days => p_days)),
    'jobs', (select count(*) from public.jobs where status in ('succeeded', 'failed') and created_at > now() - make_interval(days => p_days)),
    'failed', (select count(*) from public.jobs where status = 'failed' and created_at > now() - make_interval(days => p_days)),
    'queued', (select count(*) from public.jobs where status in ('queued', 'running')),
    'credits_spent', (select coalesce(-sum(delta), 0) from public.credit_ledger where delta < 0 and created_at > now() - make_interval(days => p_days)),
    'open_reports', (select count(*) from public.reports where status = 'open'),
    'providers', (select coalesce(jsonb_agg(p order by p.cost_usd desc), '[]'::jsonb) from (
        select provider, model, operation, count(*) calls, count(*) filter (where not ok) failures,
               sum(cost_usd) cost_usd, round(avg(latency_ms)) latency_ms
        from public.api_calls where created_at > now() - make_interval(days => p_days)
        group by 1, 2, 3) p),
    'daily', (select jsonb_agg(d order by d.day) from (
        select g::date as day,
          (select coalesce(sum(amount_cents), 0) / 100.0 from public.payments where created_at::date = g::date) revenue,
          (select coalesce(sum(cost_usd), 0) from public.api_calls where created_at::date = g::date) cost
        from generate_series(current_date - (p_days - 1), current_date, interval '1 day') g) d)
  );
$$;

-- Ces fonctions ne sont appelables que par le serveur.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;

-- RLS ------------------------------------------------------------------------
create function public.is_member(ws uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.workspace_members where workspace_id = ws and user_id = (select auth.uid()));
$$;
revoke execute on function public.is_member(uuid) from public, anon;
grant execute on function public.is_member(uuid) to authenticated, service_role;

do $$ declare t text; begin
  foreach t in array array['profiles','workspaces','workspace_members','brand_kits','products','characters','scripts','projects','scenes','jobs','api_calls','credit_ledger','payments','reports','admin_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
  -- api_calls, admin_log, reports et jobs ne sont jamais lisibles par les clients (coûts internes).
  foreach t in array array['brand_kits','products','characters','scripts','projects','scenes','credit_ledger','payments','workspace_members'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy "lecture membres" on public.%I for select to authenticated using (public.is_member(workspace_id))', t);
  end loop;
end $$;
grant select on public.profiles, public.workspaces to authenticated;
create policy "lecture de soi" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "lecture membres" on public.workspaces for select to authenticated using (public.is_member(id));

-- Stockage : bucket privé, aucun accès direct ; le serveur délivre des URL signées.
insert into storage.buckets (id, name, public, file_size_limit)
values ('media', 'media', false, 209715200) on conflict (id) do nothing;
