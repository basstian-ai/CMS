-- The legacy Auth trigger runs with an Auth-only search path on the hosted
-- project. Keep the public profile insert explicit.
do $migration$
begin
  if to_regprocedure('public.handle_new_user()') is not null
    and to_regclass('public.profiles') is not null then
    create or replace function public.handle_new_user()
    returns trigger language plpgsql security definer set search_path = ''
    as $function$
    begin
      insert into public.profiles (id) values (new.id) on conflict (id) do nothing;
      return new;
    end;
    $function$;
  end if;
end;
$migration$;
