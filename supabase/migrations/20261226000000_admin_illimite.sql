-- L'espace d'un administrateur de la plateforme est illimité : ni débit, ni remboursement.
-- Déduit du rôle à chaque appel : retirer le rôle suffit à remettre l'espace au régime normal.
create function public.is_unlimited(p_workspace uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.workspace_members m join public.profiles p on p.id = m.user_id
    where m.workspace_id = p_workspace and m.role = 'owner' and p.role = 'admin');
$$;
revoke execute on function public.is_unlimited(uuid) from public, anon, authenticated;
grant execute on function public.is_unlimited(uuid) to service_role;

create or replace function public.move_credits(p_workspace uuid, p_delta integer, p_reason text, p_ref text default null)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  -- Verrou d'abord : deux dépenses simultanées sont traitées l'une après l'autre.
  perform 1 from public.workspaces where id = p_workspace for update;
  if not found then return false; end if;
  if public.is_unlimited(p_workspace) then return true; end if;
  if p_ref is not null and exists (select 1 from public.credit_ledger where ref = p_ref) then
    return true;
  end if;
  update public.workspaces set credits = credits + p_delta
   where id = p_workspace and credits + p_delta >= 0;
  if not found then return false; end if;
  insert into public.credit_ledger (workspace_id, delta, reason, ref) values (p_workspace, p_delta, p_reason, p_ref);
  return true;
end $$;
