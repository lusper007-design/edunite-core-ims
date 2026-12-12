-- GHL recorded the original SQL as 20261212162314. Keep this version as a
-- read-only check so applying both versions cannot recreate tables or policies.
do $$
begin
 if to_regclass('emis_inbox.reports') is null
 or to_regclass('emis_inbox.events') is null
 or to_regclass('emis_inbox.files') is null
 or to_regprocedure('public.emis_inbox_action(text,jsonb)') is null
 or to_regprocedure('public.emis_inbox_file(text,boolean)') is null
 or not exists(select from storage.buckets where id='emis-inbox' and not public and file_size_limit=15728640)
 then raise exception 'Incomplete inbox setup. Check migration 20261212162314 before continuing.';
 end if;
end $$;
