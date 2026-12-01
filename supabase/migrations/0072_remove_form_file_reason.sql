-- Removing a signed form file now needs a reason, written to the booking history.
-- Replaces remove_return_form_file(uuid) with remove_return_form_file(uuid, text). Only the Remove button on the signed form uses it:
-- until the new app version is live, that one button gives an error; nothing else is affected.

drop function if exists remove_return_form_file(uuid);

create or replace function remove_return_form_file(p_id uuid, p_reason text)
returns text language plpgsql security definer set search_path = public as $$
declare
  f return_form_files;
  r returns;
  actor uuid := auth.uid();
  actor_name text := (select full_name from profiles where id = auth.uid());
  why text := nullif(left(btrim(coalesce(p_reason, '')), 300), '');
begin
  perform require_perm('returns.manage');
  if why is null then raise exception 'Enter the reason for removing this file'; end if;
  select * into f from return_form_files where id = p_id for update;
  if not found then raise exception 'File not found'; end if;
  select * into r from returns where id = f.return_id;
  delete from return_form_files where id = f.id;
  insert into booking_events (booking_id, kind, reason, actor_id, actor_name)
  values (r.booking_id, 'return_form_removed', r.code || ': signed form file removed' || coalesce(' (' || f.file_name || ')', '') || '. Reason: ' || why, actor, actor_name);
  return f.path;
end $$;

revoke execute on function remove_return_form_file(uuid, text) from public, anon;
grant execute on function remove_return_form_file(uuid, text) to authenticated;
