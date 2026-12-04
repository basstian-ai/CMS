begin;

alter table bk_cms_private.editor_access
  drop constraint editor_access_scope_check,
  add constraint editor_access_scope_check
    check (scope ~ '^(local|development|preview|production):(kirke|skole)$'),
  add constraint editor_access_sermon_role_scope_check
    check (role <> 'sermon-publisher' or scope like '%:kirke');

commit;
