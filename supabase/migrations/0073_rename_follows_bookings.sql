-- Renaming a customer now renames the name on all of their bookings that are not cancelled (before: only bookings still waiting for pickup),
-- so the warehouse lists, returns and invoices show the new name. Phone and WhatsApp numbers still change only on bookings waiting for pickup.
-- Replaces one function with the same checks, so the running app keeps working. Existing bookings are not touched until the customer is saved again.

create or replace function update_customer(p_id uuid, p_name text, p_phone text, p_whatsapp text, p_address text, p_lat double precision, p_lng double precision, p_eid text)
returns void language plpgsql security definer set search_path = public as $$
declare
  nm text := btrim(coalesce(p_name, ''));
  ph text := customer_clean_phone(p_phone, 'phone number');
  wa text := customer_clean_phone(p_whatsapp, 'WhatsApp number');
begin
  perform require_perm('customers.edit');
  if length(nm) not between 1 and 120 then raise exception 'Enter the name'; end if;
  if wa is not null and wa = ph then wa := null; end if;
  update customers
  set full_name = nm, phone = ph, whatsapp = wa, address = nullif(btrim(coalesce(p_address, '')), ''),
      geo_lat = p_lat, geo_lng = p_lng, emirates_id = customer_clean_eid(p_eid), updated_at = now()
  where id = p_id;
  if not found then raise exception 'Customer not found'; end if;

  -- the new name shows on every booking of this customer that is not cancelled
  update bookings b
  set sender_name = nm
  from booking_contacts bc
  where bc.customer_id = p_id and bc.role = 'customer' and bc.booking_id = b.id and b.status <> 'cancelled'
    and b.sender_name is distinct from nm;

  -- numbers follow only while the booking is waiting for pickup
  update bookings b
  set sender_phone = coalesce(ph, b.sender_phone),
      sender_whatsapp = case when ph is null then b.sender_whatsapp else wa end
  from booking_contacts bc
  where bc.customer_id = p_id and bc.role = 'customer' and bc.booking_id = b.id and b.status = 'booked'
    and (b.sender_phone is distinct from coalesce(ph, b.sender_phone)
         or b.sender_whatsapp is distinct from case when ph is null then b.sender_whatsapp else wa end);
end $$;
