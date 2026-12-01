# Return stages (Requested → Ready → Completed) Implementation Plan

> For agentic workers: use superpowers:executing-plans. Steps use checkbox syntax.

**Goal:** The Returns tab shows three stages with three filters (Requested, Ready, Completed). A return applies to packages, so one booking can have several return requests, each for different packages.

**Architecture:** The database model stays (request `open` → form `open` → form `completed`); the words change, plus two rule changes in the database (several open requests per booking, closing only the requests a form covers). The stock-list button creates a request instead of a form. Cancelled returns leave the Returns tab and appear in a Settings page for people with `returns.manage`.

**Tech Stack:** Next.js 16 App Router, React 19, Tailwind v4, Supabase (SQL functions, RLS), node:test.

**Spec:** the chat discussion of 2026-12-01 (no spec file). Visual approved by the owner: three filter chips with counts, cards show "1 of 3 packages", labels "Return requested / Return ready / Return completed", chips "Requested / Ready / Completed", parcel badge "Return ready".

## Global Constraints

- Stage names: Return requested, Return ready, Return completed. Filter chips: Requested, Ready, Completed.
- Button on the stock list: "Request Return". Button on a request card: "Mark ready".
- Migration 0070 changes the live database: owner says "apply" first; backup first.
- Project rules: 44px touch targets, hint text ≥14px, no browser dialogs, named z-index layers, Warehouse `page.tsx` under 300 lines.

## Review Focus

- Two open requests for the same package must be refused; two for different packages must work.
- Preparing a form for package 1 must leave the request for package 2 open.
- A request with no named packages conflicts with any other open request on that booking.
- Cancelled items must not show in the three filters.
- Old requests (no parcel list) keep working.

### Task 1: Database rules (migration 0070)
- Modify `request_return` (several open requests, overlap guard, no-parcel request allowed once collected), `prepare_return` (close only overlapping requests, notify each asker), drop `return_requests_one_open_idx`.
- Tests: db-tests for overlap refused, different packages allowed, prepare closes only the matching request.

### Task 2: Words
- `src/lib/status.ts`: keys `return_requested`, `return_ready`, `return_completed`; `ready_for_return` label "Return ready".
- `src/lib/return-requests.ts`: `returnStage(status)` helper.
- Use it in `ReturnsList`, the return form page.

### Task 3: Returns tab
- New `src/components/warehouse/ReturnsTab.tsx` (three filters, counts), used by `page.tsx`.
- `ToPrepareList`: "Mark ready", "1 of 3 packages" line.
- `StockList`: "Request Return" creates a request for the ticked packages.

### Task 4: Cancelled returns in Settings; booking page card shows every open request; sample data.
