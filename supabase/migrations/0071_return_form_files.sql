-- The signed return form: once a return is completed, the people who hand it over can add a photo or scan of the form the customer signed
-- (up to 5 files, photos or PDF). Files live in a private store; nobody reads a file unless they can see its record.
-- Adds a table, a private bucket and two functions, and widens the allowed kinds of booking history entries.
-- Nothing existing changes, so the running app keeps working.

alter table booking_events drop constraint if exists booking_events_kind_check;
alter table booking_events add constraint booking_events_kind_check
  check (kind in ('rescheduled', 'cancelled', 'loaded_without_payment', 'departed_with_missing', 'returned', 'return_deleted', 'moved', 'parcels_edited',
                  'return_requested', 'return_request_cancelled', 'return_form_added', 'return_form_removed'));

-- ---------- private storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('return-forms', 'return-forms', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

-- ---------- the list of files ----------
create table return_form_files (
  id               uuid primary key default gen_random_uuid(),
  return_id        uuid not null references returns (id) on delete cascade,
  path             text not null unique,
  file_name        text,
  content_type     text not null,
  uploaded_by      uuid,
  uploaded_by_name text,
  created_at       timestamptz not null default now()
);
create index return_form_files_return_idx on return_form_files (return_id);

alter table return_form_files enable row level security;
revoke all on return_form_files from anon;
revoke insert, update, delete on return_form_files from authenticated;
grant select on return_form_files to authenticated;
create policy return_form_files_select on return_form_files for select to authenticated
  using ((select has_perm('warehouse.view')) or (select has_perm('warehouse.manage')));

create trigger audit_return_form_files after insert or update or delete on return_form_files
  for each row execute function audit_row();

-- a file can be read only when it is on a record; uploading needs returns.complete; an upload that never got a record can be removed by its uploader
create policy return_forms_read on storage.objects for select to authenticated
  using (bucket_id = 'return-forms' and exists (select 1 from public.return_form_files f where f.path = name));
create policy return_forms_add on storage.objects for insert to authenticated
  with check (bucket_id = 'return-forms' and (select public.has_perm('returns.complete')));
create policy return_forms_remove on storage.objects for delete to authenticated
  using (bucket_id = 'return-forms' and (
    (select public.has_perm('returns.manage'))
    or ((select public.has_perm('returns.complete')) and not exists (select 1 from public.return_form_files f where f.path = name))
  ));

-- ---------- add a file to a completed return ----------
create or replace function add_return_form_file(p_return_id uuid, p_path text, p_file_name text, p_content_type text)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  r returns;
  fid uuid;
  actor uuid := auth.uid();
  actor_name text := (select full_name from profiles where id = auth.uid());
  shown text := nullif(left(btrim(coalesce(p_file_name, '')), 120), '');
begin
  perform require_perm('returns.complete');
  select * into r from returns where id = p_return_id for update; -- two people adding at once cannot pass the limit together
  if not found then raise exception 'Return not found'; end if;
  if r.status <> 'completed' then raise exception 'The signed form can be added once the return is completed'; end if;
  if p_path is null or p_path not like p_return_id::text || '/%' then raise exception 'That file does not belong to this return'; end if;
  if p_content_type is null or p_content_type not in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf') then
    raise exception 'Only photos and PDF files can be added';
  end if;
  if not exists (select 1 from storage.objects where bucket_id = 'return-forms' and name = p_path) then
    raise exception 'The file was not uploaded';
  end if;
  if (select count(*) from return_form_files where return_id = r.id) >= 5 then
    raise exception 'A return can hold up to 5 signed form files';
  end if;

  insert into return_form_files (return_id, path, file_name, content_type, uploaded_by, uploaded_by_name)
  values (r.id, p_path, shown, p_content_type, actor, actor_name)
  returning id into fid;

  insert into booking_events (booking_id, kind, reason, actor_id, actor_name)
  values (r.booking_id, 'return_form_added', r.code || ': signed form added' || coalesce(' (' || shown || ')', ''), actor, actor_name);
  return fid;
end $$;

-- ---------- remove a file (managers); returns the path so the app can delete the stored file ----------
create or replace function remove_return_form_file(p_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare
  f return_form_files;
  r returns;
  actor uuid := auth.uid();
  actor_name text := (select full_name from profiles where id = auth.uid());
begin
  perform require_perm('returns.manage');
  select * into f from return_form_files where id = p_id for update;
  if not found then raise exception 'File not found'; end if;
  select * into r from returns where id = f.return_id;
  delete from return_form_files where id = f.id;
  insert into booking_events (booking_id, kind, reason, actor_id, actor_name)
  values (r.booking_id, 'return_form_removed', r.code || ': signed form file removed' || coalesce(' (' || f.file_name || ')', ''), actor, actor_name);
  return f.path;
end $$;

revoke execute on function add_return_form_file(uuid, text, text, text) from public, anon;
revoke execute on function remove_return_form_file(uuid) from public, anon;
grant execute on function add_return_form_file(uuid, text, text, text) to authenticated;
grant execute on function remove_return_form_file(uuid) to authenticated;
