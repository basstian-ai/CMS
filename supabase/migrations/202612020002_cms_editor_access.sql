begin;

create table bk_cms_private.editor_access (
  scope text not null check (scope ~ '^(local|development|preview|production):kirke$'),
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('writer', 'publisher', 'sermon-publisher', 'disabled')),
  revision uuid not null default pg_catalog.gen_random_uuid(),
  updated_by uuid not null,
  updated_at timestamptz not null default statement_timestamp(),
  primary key (scope, user_id)
);

alter table bk_cms_private.editor_access enable row level security;
revoke all on table bk_cms_private.editor_access from public, anon, authenticated;

-- Limit the returned Auth fields to the ones used for CMS access and onboarding.
create function public.bk_cms_editor_accounts(
  p_scope text, p_legacy_ids uuid[], p_id uuid, p_email text
) returns table (id uuid, email text, confirmed boolean, banned boolean, grant_role text, revision uuid)
language sql stable security definer set search_path = ''
as $$
  select u.id, u.email::text, u.email_confirmed_at is not null,
    coalesce(u.banned_until > statement_timestamp(), false), access.role, access.revision
  from auth.users u
  left join bk_cms_private.editor_access access on access.scope = p_scope and access.user_id = u.id
  where u.deleted_at is null and u.email <> ''
    and case
      when p_email is not null then not u.is_sso_user and lower(u.email) = p_email
      else (p_id is null or u.id = p_id) and (access.user_id is not null or u.id = any(p_legacy_ids))
    end;
$$;

create function public.bk_cms_set_editor_access(
  p_scope text, p_id uuid, p_email text, p_role text, p_revision uuid, p_actor uuid
) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  perform 1 from auth.users u
    where u.id = p_id and u.email = p_email and u.deleted_at is null
    for share;
  if not found then
    return false;
  end if;

  if p_revision is null then
    insert into bk_cms_private.editor_access (scope, user_id, role, updated_by)
      values (p_scope, p_id, p_role, p_actor)
      on conflict (scope, user_id) do nothing;
  else
    update bk_cms_private.editor_access
      set role = p_role, revision = pg_catalog.gen_random_uuid(),
          updated_by = p_actor, updated_at = statement_timestamp()
      where scope = p_scope and user_id = p_id and revision = p_revision;
  end if;
  return found;
end;
$$;

revoke all on function public.bk_cms_editor_accounts(text, uuid[], uuid, text) from public, anon, authenticated;
revoke all on function public.bk_cms_set_editor_access(text, uuid, text, text, uuid, uuid) from public, anon, authenticated;
grant execute on function public.bk_cms_editor_accounts(text, uuid[], uuid, text) to service_role;
grant execute on function public.bk_cms_set_editor_access(text, uuid, text, text, uuid, uuid) to service_role;

notify pgrst, 'reload schema';
commit;
