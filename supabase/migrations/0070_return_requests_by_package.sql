-- Returns apply to packages, not to a whole booking: one booking can have several open return requests,
-- each for different packages (for example package 1 of 3 now, package 3 next week).
-- Two open requests may not ask for the same package; a request that names no packages covers the whole booking.
-- A request that names no packages is also allowed when none are in the warehouse yet (the packages are still to be found),
-- as long as the booking has been collected.
-- Preparing a return form closes only the open requests whose packages the form covers.
-- Replaces two functions with the same checks plus the rules above, so the running app keeps working.

drop index if exists return_requests_one_open_idx;

create or replace function request_return(p_booking_id uuid, p_note text default null, p_needed_by date default null, p_parcel_ids uuid[] default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  b bookings;
  rid uuid;
  actor uuid := auth.uid();
  actor_name text := (select full_name from profiles where id = auth.uid());
  clean_note text := nullif(btrim(coalesce(p_note, '')), '');
  ids uuid[] := case when coalesce(cardinality(p_parcel_ids), 0) > 0 then array(select distinct x from unnest(p_parcel_ids) x) end;
  n int;
  needed text := case when p_needed_by is not null then 'Needed by ' || to_char(p_needed_by, 'DD Mon YYYY') end;
begin
  perform require_perm('returns.request');
  select * into b from bookings where id = p_booking_id for update; -- two people cannot both pass the checks below
  if not found then raise exception 'Booking not found'; end if;
  if b.status = 'cancelled' then raise exception 'A cancelled booking cannot have a return request'; end if;
  if p_needed_by is not null and p_needed_by < (now() at time zone 'Asia/Dubai')::date then
    raise exception 'The needed-by date cannot be in the past';
  end if;
  if ids is not null then
    select count(*) into n from parcels where id = any (ids) and booking_id = b.id and status = 'in_warehouse';
    if n <> cardinality(ids) then raise exception 'Choose parcels of this booking that are in the warehouse'; end if;
  elsif b.status = 'booked' then
    raise exception 'This booking has not been collected yet';
  end if;
  if exists (
    select 1 from return_requests q
    where q.booking_id = b.id and q.status = 'open' and (ids is null or q.parcel_ids is null or q.parcel_ids && ids)
  ) then
    raise exception 'This booking already has an open return request for those packages';
  end if;

  insert into return_requests (booking_id, note, needed_by, parcel_ids, requested_by, requested_by_name)
  values (b.id, clean_note, p_needed_by, ids, actor, actor_name)
  returning id into rid;

  insert into booking_events (booking_id, kind, reason, actor_id, actor_name)
  values (b.id, 'return_requested', concat_ws(' ', coalesce(clean_note, 'Return requested'), case when needed is not null then '(' || lower(needed) || ')' end), actor, actor_name);

  perform notify_returns_team(b.id, 'return_requested',
    'Return requested: ' || coalesce(b.invoice_no, b.code) || ' (' || b.sender_name || ')',
    concat_ws(' ', clean_note, needed));
  return rid;
end $$;

create or replace function prepare_return(p_booking_id uuid, p_parcel_ids uuid[], p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  rid uuid;
  rcode text;
  actor uuid := auth.uid();
  actor_name text := (select full_name from profiles where id = auth.uid());
  n int;
  req return_requests;
begin
  perform require_perm('returns.prepare');
  if coalesce(cardinality(p_parcel_ids), 0) = 0 then raise exception 'Select at least one parcel'; end if;

  -- lock the parcels first: a second person returning the same parcels waits here, then finds them gone
  select count(*) into n from (
    select 1 from parcels where id = any (p_parcel_ids) and booking_id = p_booking_id and status = 'in_warehouse' for update
  ) locked;
  if n <> cardinality(p_parcel_ids) then
    raise exception 'Only parcels of this booking that are in the warehouse can be returned';
  end if;

  insert into returns (booking_id, note, created_by, created_by_name)
  values (p_booking_id, nullif(btrim(coalesce(p_note, '')), ''), actor, actor_name)
  returning id, code into rid, rcode;

  update parcels set status = 'ready_for_return', return_id = rid where id = any (p_parcel_ids) and status = 'in_warehouse';
  get diagnostics n = row_count;
  if n <> cardinality(p_parcel_ids) then
    raise exception 'Only parcels of this booking that are in the warehouse can be returned'; -- belt and braces: nothing is kept if a parcel moved meanwhile
  end if;

  -- the open requests this form covers (those naming one of its packages, or naming none) are done: tell whoever asked
  for req in
    with closed as (
      update return_requests set status = 'prepared', return_id = rid, closed_at = now(), closed_by_name = actor_name
      where booking_id = p_booking_id and status = 'open' and (parcel_ids is null or parcel_ids && p_parcel_ids)
      returning *
    )
    select * from closed
  loop
    if req.requested_by is not null and req.requested_by is distinct from actor
       and exists (select 1 from profiles where id = req.requested_by and active) then
      insert into notifications (user_id, booking_id, kind, title, body, actor_name)
      select req.requested_by, p_booking_id, 'return_prepared', 'Return ' || rcode || ' is ready',
             'Prepared for ' || coalesce(b.invoice_no, b.code) || ' (' || b.sender_name || ')', actor_name
      from bookings b where b.id = p_booking_id;
    end if;
  end loop;
  return rid;
end $$;
