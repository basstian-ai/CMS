begin;

create schema if not exists bk_cms_private;
revoke all on schema bk_cms_private from public, anon, authenticated;

create table if not exists bk_cms_private.revisions (
  scope text primary key check (scope ~ '^(local|development|preview|production):(kirke|skole)$'),
  version bigint not null
);

create table if not exists bk_cms_private.records (
  scope text not null references bk_cms_private.revisions(scope),
  name text not null,
  value text not null,
  expires_at timestamptz,
  primary key (scope, name)
);

create index if not exists bk_cms_records_expiry
  on bk_cms_private.records (scope, expires_at) where expires_at is not null;

alter table bk_cms_private.revisions enable row level security;
alter table bk_cms_private.records enable row level security;
revoke all on all tables in schema bk_cms_private from public, anon, authenticated;

create or replace function public.bk_cms_read(
  p_scope text, p_names text[], p_groups text[]
) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select pg_catalog.jsonb_build_object(
    'version', coalesce((select version from bk_cms_private.revisions where scope = p_scope), 0)::text,
    'records', coalesce((
      select pg_catalog.jsonb_object_agg(name, value)
      from bk_cms_private.records
      where scope = p_scope
        and (expires_at is null or expires_at > statement_timestamp())
        and (name = any(p_names) or exists (
          select 1 from pg_catalog.unnest(p_groups) as groups(prefix)
          where pg_catalog.starts_with(name, groups.prefix || '/')
        ))
    ), '{}'::jsonb)
  );
$$;

create or replace function public.bk_cms_write(
  p_scope text, p_version bigint, p_updates jsonb, p_removals text[]
) returns boolean
language plpgsql security definer set search_path = ''
as $$
begin
  insert into bk_cms_private.revisions(scope, version)
    values (p_scope, 0) on conflict (scope) do nothing;
  update bk_cms_private.revisions set version = version + 1
    where scope = p_scope and version = p_version;
  if not found then
    return false;
  end if;

  delete from bk_cms_private.records
    where scope = p_scope and (name = any(p_removals) or expires_at <= statement_timestamp());
  insert into bk_cms_private.records(scope, name, value, expires_at)
    select p_scope, key, value->>'value', (value->>'expiresAt')::timestamptz
    from pg_catalog.jsonb_each(p_updates)
    on conflict (scope, name) do update
    set value = excluded.value, expires_at = excluded.expires_at;
  return true;
end;
$$;

revoke all on function public.bk_cms_read(text, text[], text[]) from public, anon, authenticated;
revoke all on function public.bk_cms_write(text, bigint, jsonb, text[]) from public, anon, authenticated;
grant execute on function public.bk_cms_read(text, text[], text[]) to service_role;
grant execute on function public.bk_cms_write(text, bigint, jsonb, text[]) to service_role;

notify pgrst, 'reload schema';
commit;
