# One packing list everywhere Implementation Plan

> For agentic workers: use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** Once a booking is received by the warehouse, the Packing list card on the booking page and the pickup page shows the live warehouse packages, so a merge, split or repack shows everywhere.

**Architecture:** No database change. A new component `PackingList` loads the booking's live parcels and renders either a read-only package view or the existing `ItemsCard` (driver's list). Both pages use `PackingList` instead of `ItemsCard`. A small pure helper holds the ordering and totals so it can be tested without a screen.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind v4, Supabase client (RLS unchanged), node:test.

**Spec:** `docs/superpowers/specs/2026-12-21-one-packing-list-design.md` (approved by the owner on 2026-12-21).

## Global Constraints

- No migration, nothing touches the live database.
- Live package = parcel of the booking with status not `repacked`. At least one live package: show packages. None: show the driver's list (`ItemsCard`) unchanged.
- Order: `round`, then `seq`. Returned and delivered packages stay in the list with their status badge.
- Read-only package view. Link "Change in Warehouse" to `/warehouse-inventory` only when `can("warehouse.manage")`.
- The pickup receipt (`src/app/pickups/[id]/receipt/page.tsx`) keeps reading `booking_items`. Do not touch it.
- Project rules: 44px touch targets (`min-h-11`), hint text at least 14px (no `text-xs`), no browser dialogs, named z-index layers only.
- Card title stays "Packing list".

## Review Focus

- A booking whose parcels are all `repacked` (history only) must show the driver's list, not an empty package list.
- A person who cannot read parcels (RLS returns nothing) must still see the driver's list.
- Returned and delivered packages stay visible with their status.
- Round 2 packages (after a merge or split) sort after round 1 packages that are still live, in serial order.
- The package view must not offer edit, move or remove.

### Task 1: Ordering and totals helper

**Files:**
- Create: `src/lib/packing-list.ts`
- Test: `tests/packing-list.test.mts`

**Interfaces:**
- Produces: `livePackages(parcels: Parcel[]): Parcel[]` (drops `repacked`, sorts by `round ?? 1` then `seq`); `packageTotals(parcels: Parcel[]): { count: number; kg: number }` (kg rounded with `round2` from `src/lib/format.ts`).

- [ ] **Step 1: Write the failing tests** in `tests/packing-list.test.mts`: `livePackages` drops `repacked`; sorts round 1 before round 2 and by `seq`; a parcel with no `round` counts as round 1; returned and delivered stay; `packageTotals` gives count and kg rounded to 2 decimals (for example 3 packages of 10.005 kg).
- [ ] **Step 2: Run** `node --no-warnings --experimental-transform-types --test tests/packing-list.test.mts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement** both functions in `src/lib/packing-list.ts`.
- [ ] **Step 4: Run** the same command. Expected: PASS.
- [ ] **Step 5: Commit** `git add src/lib/packing-list.ts tests/packing-list.test.mts && git commit -m "Packing list: order and totals of live packages"`.

### Task 2: The PackingList component

**Files:**
- Create: `src/components/bookings/PackingList.tsx`
- Test: `tests/packing-list.test.mts` (add source-reading tests)

**Interfaces:**
- Consumes: `livePackages`, `packageTotals` (Task 1); `ItemsCard` props `{ bookingId, status, items, onChanged }`; `StatusBadge` from `@/components/ui/form`; `usePermissions` from `@/lib/profile-context`.
- Produces: default export `PackingList` with the same props as `ItemsCard`.

- [ ] **Step 1: Write the failing tests** (source reads of `PackingList.tsx`): it queries `parcels` with `.neq("status", "repacked")`; it renders `ItemsCard` when there are no live packages; it uses `livePackages` and `packageTotals`; the title is "Packing list"; it contains "As counted by the warehouse", "Change in Warehouse" and `warehouse.manage`; no `text-xs`; no edit, move or remove controls (no `Pencil`, `Trash2`, `ArrowUp`); every link or button has `min-h-11`.
- [ ] **Step 2: Run** the test file. Expected: FAIL, file missing.
- [ ] **Step 3: Implement `PackingList` in `src/components/bookings/PackingList.tsx`.** Load parcels with `useQuery` (`select("*, warehouse:warehouses(code)")`, filtered by booking). While loading, render `ItemsCard` so nothing flashes empty. With live packages, render a `Card title="Packing list"` listing: serial (index + 1), `barcode`, description, kg, `StatusBadge` of the parcel status, and warehouse code with `position` when set; then a total line "Total · N packages · X kg"; then the hint and the link.
- [ ] **Step 4: Run** the test file. Expected: PASS.
- [ ] **Step 5: Commit** `git add src/components/bookings/PackingList.tsx tests/packing-list.test.mts && git commit -m "Packing list: show the warehouse packages once received"`.

### Task 3: Use it on both pages and check

**Files:**
- Modify: `src/app/bookings/[id]/page.tsx`, `src/app/pickups/[id]/page.tsx`
- Test: `tests/packing-list.test.mts`

- [ ] **Step 1: Write the failing tests:** both pages import and render `PackingList`; neither renders `ItemsCard` directly; the receipt page does not import `PackingList`.
- [ ] **Step 2: Run** the test file. Expected: FAIL.
- [ ] **Step 3: Replace** `ItemsCard` with `PackingList` in both pages (same props). Keep the existing `items` query and `onChanged` handlers.
- [ ] **Step 4: Run** `npm test`, `npx tsc --noEmit`, `npx eslint src tests`. Expected: all clean.
- [ ] **Step 5: Check on the sample-data server** (`NEXT_PUBLIC_SUPABASE_URL= NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY= NEXT_PUBLIC_SUPABASE_ANON_KEY= npx next dev -p 3001`, never the live `dev` entry): a received booking shows packages on both pages; a booked one shows the driver's list; merge in the warehouse, reload, both pages match. Stop the server by its port.
- [ ] **Step 6: Commit** `git add src/app tests && git commit -m "Packing list: booking and pickup pages show one list"`.

## Execution

Inline in this session. Commit locally only. No push until the owner says "push to preview", then "merge".
