# One packing list everywhere: design

Date: 2026-12-21
Status: waiting for the owner's approval. Nothing is built yet.

## Why

A booking has two lists that never talk to each other after the first copy: the packing list the driver recorded (`booking_items`, shown on the booking and pickup pages) and the packages the warehouse made when it received the goods (`parcels`, with barcodes and stickers, merged or split by the warehouse). When the warehouse repacks, the booking and pickup pages keep showing the old list, and the other way round. The owner wants one list, everywhere.

## Decision (owner, 2026-12-21)

After the goods are received, the warehouse packages are the real list. Office edits on a received booking go through the warehouse tools (merge, split, repack), so printed stickers stay correct.

## Approaches considered

1. **Show the warehouse packages in the Packing list card once received (chosen).** No database change. The two pages already share one card, so they always match.
2. Rewrite the driver's list from the packages after every warehouse change. Rejected: a database change inside the receive and merge/split functions, the pickup receipt would change after the customer has it, and the driver's original record would be lost.
3. Two-way sync of both lists. Rejected: a "2 x box" line does not map to individual stickered packages.

## What the owner sees

- **Before receiving** (no live package yet): the Packing list card is exactly as today, editable by people with the item-edit permissions.
- **After receiving:** the same card, same title, on the booking page and the pickup page, lists the live packages in warehouse order: serial number, label (for example BK-785-P1), description, kg, status badge (In warehouse, Loaded, Return ready, Returned...), and the warehouse and place. The total line counts packages and kg.
- The card is read-only. A line under it says the packages are as counted by the warehouse, and people who may manage the warehouse get a link to the Warehouse page, where merge, split and repack live.
- The driver's original list stays stored and the pickup receipt still prints it, as "what was collected".

## Rules

- Live package = a package of the booking whose status is not `repacked`. If there is at least one, the card shows packages. If there is none, the card shows the driver's list.
- Packages are readable only with `warehouse.view` or `containers.view` (super admin, manager, staff and warehouse roles have them by default). A person without those sees the driver's list, as today. Their view is not wrong, only not updated. No database change is made for this.
- Order: round, then serial.
- Returned or delivered packages stay in the list with their status, so the list still tells the whole story of the booking.

## Goals / non-goals

- Goal: the booking page, the pickup page and the warehouse show the same packages after receiving.
- Non-goal: editing a weight or description of a package on its own, or adding a package (extra cargo is a new booking). These stay as decided in the 2026-10-16 parcel edits design.
- Non-goal: live refresh of a page that is already open. A page shows the latest when it is opened or reloaded, as today.
- Anti-goal: changing stickers or labels because of a screen refresh.

## Build outline (for the plan)

- New component `PackingList` (booking id, status, driver's items, change callback). It loads the live packages and renders the package view or the existing `ItemsCard`. Both pages use it instead of `ItemsCard`.
- No migration. The sample-data layer already has `parcels`.
- Tests: a live package switches the view; none, or only repacked ones, shows the driver's list; order; the link only for `warehouse.manage`; unreadable packages fall back; project rules (44px touch targets, no `text-xs`, sortable headings do not apply).
