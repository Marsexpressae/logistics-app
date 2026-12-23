// Roles are data now (the roles table); the key is e.g. "super_admin", "manager", "staff".
export type Role = string;
export type Profile = { id: string; full_name: string; role: Role; active: boolean };

export type PaymentMethod = "cash" | "bank_transfer";
export type BookingStatus = "booked" | "collected" | "at_warehouse" | "cancelled";
export type ParcelStatus = "in_warehouse" | "loaded" | "in_transit" | "arrived" | "delivered" | "repacked" | "ready_for_return" | "returned";
export type ContainerStatus = "loading" | "departed" | "arrived";

export type Driver = { id: string; name: string; phone: string | null; user_id: string | null };
export type Warehouse = { id: string; code: string; name: string; active?: boolean };

export type Payment = {
  id: string;
  booking_id: string;
  amount: number;
  method: PaymentMethod;
  invoice_no: string | null;
  received_by_driver: string | null;
  note: string | null;
  created_at: string;
};

export type PayStatus = "not_invoiced" | "refund_due" | "credited" | "paid" | "partial" | "unpaid";

/** The money of a booking: what booking_money() in the database returns. */
export type Money = {
  invoice_now: number | null; // the invoice amount minus credits
  paid: number; // payments received minus refunds handed back
  balance_due: number | null;
  refund_due: number; // owed back to the customer
  pay_status: PayStatus;
};

export type CreditCategory = "transport" | "packing" | "labour" | "other";
export type CreditNoteLine = { id: string; credit_note_id: string; category: CreditCategory; amount: number; note: string | null };
export type CreditNote = {
  id: string;
  number: string;
  booking_id: string;
  invoice_no: string;
  return_id: string | null;
  note_date: string;
  reason: string;
  old_total: number;
  new_total: number;
  credit_amount: number;
  status: "active" | "void";
  void_reason: string | null;
  voided_at: string | null;
  voided_by_name: string | null;
  created_by_name: string | null;
  created_at: string;
  lines?: CreditNoteLine[];
};
export type Refund = {
  id: string;
  number: string;
  booking_id: string;
  credit_note_id: string | null;
  amount: number;
  method: PaymentMethod;
  refund_date: string;
  note: string | null;
  handed_by_name: string | null;
  status: "active" | "void";
  void_reason: string | null;
  voided_at: string | null;
  voided_by_name: string | null;
  created_at: string;
};

export type BookingItem = {
  id: string;
  booking_id: string;
  description: string;
  quantity: number;
  weight_kg: number;
  position?: number; // the item's place in the packing list (the serial number on screen is its index in this order)
};

export type Booking = {
  sales_rep_id?: string | null; // who made this sale (see the sales rep rules, migration 0061)
  sales_rep_name?: string | null;
  id: string;
  code: string;
  invoice_no: string | null; // issued when the pickup is collected
  sender_name: string;
  sender_phone: string | null;
  sender_whatsapp: string | null; // only set when different from sender_phone
  receiver_name: string | null; // optional at booking time
  receiver_phone: string | null;
  receiver_whatsapp: string | null;
  receiver_address: string | null;
  pickup_area: string;
  pickup_address: string;
  pickup_date: string; // YYYY-MM-DD
  geo_lat: number | null;
  geo_lng: number | null;
  driver_id: string | null;
  status: BookingStatus;
  estimated_bill: number | null; // approximate, known at booking
  invoice_amount: number | null; // real bill, known once invoiced
  notes: string | null;
  created_at: string;
  collected_at: string | null;
  cancellation_reason: string | null;
  cancelled_at: string | null;
  updated_at: string; // version stamp used to detect edit conflicts
  driver?: { name: string } | null;
  payments?: Payment[];
  stage?: string; // what to show: the stored status, or how far its parcels have got (computed by the database; ask for it with select("*, stage"))
};

export type Parcel = {
  id: string;
  booking_id: string;
  seq: number;
  round?: number; // 1 = as collected, 2+ = repacked by the warehouse
  position?: string | null; // where it sits inside the warehouse, free text
  delivered_at?: string | null;
  delivery_partner?: string | null; // the local service partner, e.g. Leopards Courier
  delivery_tracking?: string | null;
  barcode: string;
  description: string | null;
  weight_kg: number;
  status: ParcelStatus;
  warehouse_id: string | null;
  container_id: string | null;
  warehouse?: { code: string; name?: string } | null;
};

export type Container = {
  id: string;
  code: string;
  destination: string | null;
  status: ContainerStatus;
  departed_at: string | null;
  arrived_at?: string | null;
  created_at: string;
  parcels?: { count: number }[];
};

export type TrackedParcel = {
  barcode: string;
  description: string | null;
  weight_kg: number;
  status: ParcelStatus;
  warehouse: string | null;
  container: string | null;
  updated_at: string;
  delivery_partner?: string | null;
  delivery_tracking?: string | null;
  delivered_at?: string | null;
  events: { status: string; at: string }[];
};

export type TrackedBooking = {
  code: string;
  invoice_no: string | null;
  status: BookingStatus;
  booked_at: string;
  parcels: TrackedParcel[];
};

export type AuditEntry = {
  id: number;
  table_name: string;
  row_id: string | null;
  booking_id: string | null;
  action: "insert" | "update" | "delete";
  actor_name: string | null;
  changed_at: string;
  changes: Record<string, unknown>; // insert/delete: the row; update: { column: { old, new } }
};

export type RoleRow = { key: string; label: string; description: string; sort: number };
export type PermissionRow = { key: string; group_name: string; label: string; description: string; sort: number };

export type BookingEvent = {
  id: string;
  booking_id: string;
  kind: "rescheduled" | "cancelled" | "loaded_without_payment" | "departed_with_missing" | "returned" | "return_deleted" | "moved" | "parcels_edited" | "return_requested" | "return_request_cancelled" | "return_form_added" | "return_form_removed";
  reason: string;
  old_date: string | null;
  new_date: string | null;
  actor_name: string | null;
  created_at: string;
};

export type NotificationRow = {
  id: string;
  booking_id: string | null;
  kind: string;
  title: string;
  body: string;
  actor_name: string | null;
  created_at: string;
  read_at: string | null;
};

export type ReturnForm = {
  id: string;
  code: string;
  booking_id: string;
  status: "open" | "completed" | "cancelled";
  note: string | null;
  form_date: string; // the date on the form (set it to the real date for an old return)
  created_by_name: string | null;
  created_at: string;
  completed_at: string | null;
  completed_by_name: string | null;
  received_by_name: string | null;
  booking?: Pick<Booking, "code" | "invoice_no" | "sender_name" | "sender_phone" | "sender_whatsapp" | "pickup_address" | "pickup_area"> | null;
  parcels?: Parcel[];
  return_form_files?: { id: string }[]; // the signed form files (only their ids are loaded for the lists)
};

/** A request from the office for the warehouse to prepare parcels for return (return_requests table). */
export type ReturnRequest = {
  id: string;
  booking_id: string;
  status: "open" | "prepared" | "cancelled";
  note: string | null;
  needed_by: string | null; // the day the customer comes, optional
  parcel_ids: string[] | null; // null = every parcel of the booking that is in the warehouse
  requested_by_name: string | null;
  requested_at: string;
  return_id: string | null; // set when the return form was made
  closed_at: string | null;
  closed_by_name: string | null;
  booking?: Pick<Booking, "code" | "invoice_no" | "sender_name" | "sender_phone" | "sender_whatsapp"> | null;
  return?: { code: string } | null;
};

export type BookingNote = {
  id: string;
  booking_id: string;
  author_id: string;
  author_name: string;
  body: string;
  mentions: string[];
  created_at: string;
};
