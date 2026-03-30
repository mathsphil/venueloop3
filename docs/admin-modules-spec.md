# Admin modules spec: slots & packages

**Status:** Draft (MVP)  
**Stack:** Node API, React + shadcn/ui, Better Auth  
**Aligns with:** [data-model.md](data-model.md) (`party_slot`, `package`, `package_rule`, `venue`, `venue_member`)

---

## 1. Conventions

### 1.1 Base URL

All admin routes are under a versioned prefix, e.g. `/api/v1`.

### 1.2 Authentication and venue context

- **Session:** Better Auth session cookie (or bearer token if configured) required for every admin request.
- **Authorization:** Resolve `user_id` from session → load `venue_member` rows. The caller may only access `venue_id` values they belong to.
- **Venue selection:** Every mutating and listing request must target exactly one venue, either:
  - **Path:** `/api/v1/venues/:venueId/slots` (recommended), or
  - **Header:** `X-Venue-Id: <uuid>` on a flatter route.

If `:venueId` is not in the caller’s membership → **403 Forbidden**.

### 1.3 Request / response

- **JSON** bodies and responses; `Content-Type: application/json`.
- **IDs:** UUIDs as strings.
- **Timestamps:** ISO 8601 in UTC (`starts_at`, `ends_at`, `created_at`).
- **Money:** Minor units + `currency` (ISO 4217), matching `package` in the data model.

### 1.4 Errors

Use a consistent envelope:

```json
{
  "error": {
    "code": "SLOT_OVERLAP",
    "message": "Human-readable message",
    "details": {}
  }
}
```

Suggested HTTP codes: **400** validation, **403** tenant/membership, **404** missing resource or wrong venue, **409** conflict (overlap, delete slot with active bookings).

---

## 2. Slots API (`party_slot`)

### 2.1 List slots

`GET /api/v1/venues/:venueId/slots`

**Query parameters:**

| Param | Type | Description |
|--------|------|-------------|
| `from` | ISO date or datetime | Start of range (inclusive); default: today (venue TZ) |
| `to` | ISO date or datetime | End of range (exclusive or inclusive—pick one and document in OpenAPI) |
| `status` | `active` \| `disabled` \| omit | Filter |

**Response 200:**

```json
{
  "slots": [
    {
      "id": "uuid",
      "venueId": "uuid",
      "startsAt": "2026-04-05T13:00:00.000Z",
      "endsAt": "2026-04-05T15:00:00.000Z",
      "status": "active",
      "capacity": 1,
      "createdAt": "2026-03-01T10:00:00.000Z",
      "bookingCount": 0
    }
  ]
}
```

`bookingCount` (or nested `bookingsSummary`) helps the UI disable destructive actions.

### 2.2 Get slot

`GET /api/v1/venues/:venueId/slots/:slotId`

**404** if slot belongs to another venue or does not exist.

### 2.3 Create slot

`POST /api/v1/venues/:venueId/slots`

**Body:**

```json
{
  "startsAt": "2026-04-05T13:00:00.000Z",
  "endsAt": "2026-04-05T15:00:00.000Z",
  "status": "active",
  "capacity": 1
}
```

**Validation:**

- `endsAt > startsAt`.
- Optional: reject overlaps with existing **active** slots at the same venue (product decision—recommend **409** with `code: SLOT_OVERLAP` if disallowed).

**Response 201:** Full slot object.

### 2.4 Update slot

`PATCH /api/v1/venues/:venueId/slots/:slotId`

Partial updates for `startsAt`, `endsAt`, `status`, `capacity`. Same validation as create. If slot has **confirmed** bookings, restrict edits or require confirmation (MVP: **409** `SLOT_HAS_BOOKINGS` or allow only `status` → `disabled`).

### 2.5 Delete slot

`DELETE /api/v1/venues/:venueId/slots/:slotId`

- **204** if deleted.
- **409** if bookings exist in non-terminal states (policy: block delete vs force-cancel—MVP: block with clear error).

---

## 3. Packages API (`package` + `package_rule`)

### 3.1 List packages

`GET /api/v1/venues/:venueId/packages`

**Query:** `isActive` optional boolean.

**Response 200:**

```json
{
  "packages": [
    {
      "id": "uuid",
      "venueId": "uuid",
      "name": "Pizza party",
      "description": "…",
      "priceMinorUnits": 29900,
      "currency": "GBP",
      "depositModel": "fixed",
      "depositMinorUnits": 5000,
      "depositBps": null,
      "isActive": true,
      "rules": [
        {
          "id": "uuid",
          "ruleKind": "allowed_days_of_week",
          "params": { "days": [5, 6, 0] }
        }
      ],
      "createdAt": "2026-03-01T10:00:00.000Z"
    }
  ]
}
```

### 3.2 Get package

`GET /api/v1/venues/:venueId/packages/:packageId`

### 3.3 Create package

`POST /api/v1/venues/:venueId/packages`

**Body:** `name`, `description`, `priceMinorUnits`, `currency`, `depositModel` (`fixed` | `percent`), `depositMinorUnits` or `depositBps`, `isActive`, **`rules`** array (same shape as stored `package_rule`, without ids).

**Validation:**

- Deposit fields match `depositModel`.
- Each rule: `ruleKind` allowed; `params` shape validated per kind (see [booking-rules.md](booking-rules.md) when written).

**Response 201:** Package with persisted `rules` including ids.

### 3.4 Update package

`PATCH /api/v1/venues/:venueId/packages/:packageId`

Partial update; optional **`rules`** replace: send full list of rules for MVP (simplest semantics), or add `PATCH .../rules` sub-routes in a later iteration.

### 3.5 Delete package

`DELETE /api/v1/venues/:venueId/packages/:packageId`

- **409** if referenced by non-cancelled bookings, or soft-delete only (`isActive: false`)—prefer soft-delete for history.

---

## 4. Admin calendar / bookings (read-only for this milestone)

For the admin “see what’s booked” view, either:

- `GET /api/v1/venues/:venueId/slots?from=&to=` with **`bookingCount`** and optional **`bookings`** embed (heavy), or
- `GET /api/v1/venues/:venueId/bookings?from=&to=` (dedicated list).

Define in the booking spec if you split endpoints; MVP minimum: extend slot list with `bookingCount` + link to booking detail screen later.

---

## 5. React admin UI (shadcn)

### 5.1 App shell and routing

| Route | Purpose |
|--------|---------|
| `/login` | Better Auth sign-in |
| `/admin` | Venue switcher (if user has multiple `venue_member` rows) + dashboard stub |
| `/admin/:venueSlug` | Default redirect to `/admin/:venueSlug/slots` or tabs |
| `/admin/:venueSlug/slots` | Slot management |
| `/admin/:venueSlug/packages` | Package management |

Resolve `venueSlug` → `venueId` via a small `GET /api/v1/venues` (membership-scoped list) on load; cache in router context.

### 5.2 Layout components (shadcn)

- **Sidebar** or **tabs** for Slots | Packages | Settings (later).
- **Breadcrumb** optional: `Admin / {Venue name} / Slots`.

### 5.3 Slots screen

- **Toolbar:** Date range filter (from/to), status filter, primary button **Add slot**.
- **Table:** Columns — start (local time), end, status, capacity, booking count, actions (Edit, Disable, Delete).
- **Add / Edit:** `Dialog` or `Sheet` with form:
  - Date + start time + end time (use `venue.timezone` for labels; submit UTC ISO to API).
  - Status select, capacity number input.
- **Empty state:** Copy when no slots in range; CTA to create.
- **Errors:** Toast on API error; inline field errors from `error.details`.

### 5.4 Packages screen

- **List:** Card grid or table — name, active badge, deposit summary, rule summary (e.g. “Weekends only”).
- **Add / Edit:** Multi-section form:
  - Name, description (Textarea).
  - Price + currency.
  - Deposit: radio fixed vs percent + inputs.
  - **Rules:** Dynamic list — add rule row with `ruleKind` select and params (e.g. multi-select weekdays for `allowed_days_of_week`).
- **Delete / deactivate:** Confirm `AlertDialog`; prefer deactivate (`isActive: false`) if bookings exist.

### 5.5 Shared UX

- Loading: **Skeleton** on tables; button **pending** state on submit.
- Forms: **react-hook-form** + **zod** schemas mirroring API validation.
- Data fetching: TanStack Query (recommended) with `venueId` in query keys.

---

## 6. Acceptance checklist (admin modules)

- [ ] All endpoints enforce session + `venue_member` for `:venueId`.
- [ ] Slots CRUD respects overlap and booking constraints per MVP policy.
- [ ] Packages CRUD persists rules and returns them on read.
- [ ] React routes never send requests without a resolved `venueId` from membership.
- [ ] Slot times display in venue timezone; API remains UTC.
