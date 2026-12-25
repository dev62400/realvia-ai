-- Clé propre au serveur Realvia, demandée par le propriétaire du projet pour les hébergements où la clé maîtresse n'est pas fournie.
-- Portée : tables et fonctions de `public`, bucket `media`. Ni les comptes Supabase, ni les réglages du projet, ni les autres projets.
-- Seule son empreinte est stockée. Pour la révoquer : delete from private.server_keys where label = '…';
create schema private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

create table private.server_keys (hash bytea primary key, label text not null, created_at timestamptz not null default now());
create table private.invites (hash bytea primary key, used_at timestamptz, created_at timestamptz not null default now());
alter table private.server_keys enable row level security;
alter table private.invites enable row level security;

create function private.is_server() returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare k text;
begin
  k := nullif(current_setting('request.headers', true), '')::json ->> 'x-realvia-server';
  if k is null or length(k) < 40 then return false; end if;
  return exists (select 1 from private.server_keys where hash = extensions.digest(k, 'sha256'));
end $$;

-- Appelée par l'API avant chaque requête : la bonne clé donne les droits du serveur, toute autre requête reste anonyme.
create function private.before_request() returns void
language plpgsql set search_path = '' as $$
begin
  if current_user = 'anon' and private.is_server() then
    perform set_config('role', 'service_role', true);
    perform set_config('statement_timeout', '8s', true);
  end if;
end $$;
revoke execute on function private.is_server(), private.before_request() from public;
grant execute on function private.is_server(), private.before_request() to anon, authenticated, service_role;
alter role authenticator set pgrst.db_pre_request = 'private.before_request';
notify pgrst, 'reload config';

create policy "serveur realvia" on storage.objects for all to anon
  using (bucket_id = 'media' and (select private.is_server())) with check (bucket_id = 'media' and (select private.is_server()));
create policy "serveur realvia" on storage.buckets for select to anon using (id = 'media' and (select private.is_server()));

-- Invitation à usage unique : crée le compte administrateur du propriétaire, sans e-mail de confirmation.
create function public.create_invited_account(p_code text, p_email text, p_password text, p_name text, p_company text)
returns text language plpgsql security definer set search_path = '' as $$
declare uid uuid := gen_random_uuid(); mail text := lower(trim(p_email));
begin
  perform 1 from private.invites where hash = extensions.digest(p_code, 'sha256') and used_at is null for update;
  if not found then return 'invalid'; end if;
  if exists (select 1 from auth.users where email = mail) then return 'exists'; end if;
  insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values ('00000000-0000-0000-0000-000000000000', uid, 'authenticated', 'authenticated', mail, extensions.crypt(p_password, extensions.gen_salt('bf', 10)), now(),
          '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', p_name, 'company', p_company), now(), now(), '', '', '', '');
  insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (uid::text, uid, jsonb_build_object('sub', uid::text, 'email', mail, 'email_verified', true, 'phone_verified', false), 'email', now(), now(), now());
  update public.profiles set role = 'admin' where id = uid;
  update private.invites set used_at = now() where hash = extensions.digest(p_code, 'sha256');
  return 'ok';
end $$;

create function public.delete_account(p_user uuid) returns void
language sql security definer set search_path = '' as $$ delete from auth.users where id = p_user; $$;
revoke execute on function public.create_invited_account(text, text, text, text, text), public.delete_account(uuid) from public, anon, authenticated;
grant execute on function public.create_invited_account(text, text, text, text, text), public.delete_account(uuid) to service_role;
