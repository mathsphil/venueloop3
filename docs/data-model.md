# Data model: Neon (PostgreSQL)

**Status:** Draft (MVP)  
**Tenancy:** Every application-owned row that belongs to a venue includes `venue_id` (UUID). APIs must filter by `venue_id` after resolving the caller’s allowed venues from **Better Auth** + membership.

**Auth:** [Better Auth](https://www.better-auth.com/) tables live in the **same** Neon database (Postgres adapter). App tables reference `user.id` where a logged-in user exists (admins, future customer accounts). Exact Better Auth table/column names follow the library’s migrations; below, **`user_id`** means the Better Auth user primary key.

---

## 1. Entity relationship (application domain)

```mermaid
erDiagram
  venue ||--o{ venue_member : has
  venue ||--o{ party_slot : defines
  venue ||--o{ package : offers
  venue ||--o{ booking : receives
  package ||--o{ package_rule : has
  party_slot ||--o{ booking : fills
  package ||--o{ booking : chosen_in
  booking ||--o{ payment : has
  booking ||--o{ booking_event : audit

  venue {
    uuid id PK
    text name
    text slug UK
    text timezone
    timestamptz created_at
  }

  venue_member {
    uuid id PK
    uuid venue_id FK
    text user_id FK
    text role
    timestamptz created_at
  }

  party_slot {
    uuid id PK
    uuid venue_id FK
    timestamptz starts_at
    timestamptz ends_at
    text status
    int capacity
    timestamptz created_at
  }

  package {
    uuid id PK
    uuid venue_id FK
    text name
    text description
    bigint price_minor_units
    text currency
    text deposit_model
    bigint deposit_minor_units
    int deposit_bps
    boolean is_active
    timestamptz created_at
  }

  package_rule {
    uuid id PK
    uuid venue_id FK
    uuid package_id FK
    text rule_kind
    jsonb params
    timestamptz created_at
  }

  booking {
    uuid id PK
    uuid venue_id FK
    uuid party_slot_id FK
    uuid package_id FK
    text status
    text customer_name
    text customer_email
    text customer_phone
    int headcount
    text notes
    text user_id FK_nullable
    timestamptz hold_expires_at
    timestamptz created_at
    timestamptz updated_at
  }

  payment {
    uuid id PK
    uuid venue_id FK
    uuid booking_id FK
    text provider
    text stripe_checkout_session_id
    text stripe_payment_intent_id
    bigint amount_minor_units
    text currency
    text status
    timestamptz created_at
    timestamptz updated_at
  }

  booking_event {
    uuid id PK
    uuid venue_id FK
    uuid booking_id FK
    text type
    jsonb payload
    timestamptz created_at
  }
```

---

## 2. Tenancy and access

### 2.1 `venue`

| Column | Type | Notes |
|--------|------|--------|
| `id` | `uuid` PK | |
| `name` | `text` | Display name |
| `slug` | `text` UNIQUE | Public URL segment; indexed |
| `timezone` | `text` | IANA name, e.g. `Europe/London` |
| `created_at` | `timestamptz` | |

### 2.2 `venue_member`

Links a **Better Auth** user to a venue with a role. Enforces who may call admin APIs for which `venue_id`.

| Column | Type | Notes |
|--------|------|--------|
| `id` | `uuid` PK | |
| `venue_id` | `uuid` FK → `venue.id` ON DELETE CASCADE | |
| `user_id` | `text` FK → Better Auth `user.id` | Type matches Better Auth |
| `role` | `text` | e.g. `venue_admin`, `venue_staff` (enum in app layer or PG `CHECK`) |
| `created_at` | `timestamptz` | |

**Constraints:** `UNIQUE (venue_id, user_id)` so each user has at most one row per venue.

**Platform operator:** Either a separate `platform_role` on the user (Better Auth extra field) or a `venue_member`-like table without `venue_id` for global admins—defer to implementation; MVP can use a single-venue bootstrap + env allowlist for platform actions.

---

## 3. Slots and packages

### 3.1 `party_slot`

Bookable window. Store **absolute** `starts_at` / `ends_at` in UTC; interpret labels using `venue.timezone` in the app.

| Column | Type | Notes |
|--------|------|--------|
| `id` | `uuid` PK | |
| `venue_id` | `uuid` FK → `venue.id` ON DELETE CASCADE | |
| `starts_at` | `timestamptz` | |
| `ends_at` | `timestamptz` | `CHECK (ends_at > starts_at)` |
| `status` | `text` | e.g. `active`, `disabled` |
| `capacity` | `int` | Default `1`; `CHECK (capacity >= 1)` |
| `created_at` | `timestamptz` | |

**Indexes:** `(venue_id, starts_at)` for calendar queries; partial index on `status = 'active'` if useful.

### 3.2 `package`

| Column | Type | Notes |
|--------|------|--------|
| `id` | `uuid` PK | |
| `venue_id` | `uuid` FK → `venue.id` ON DELETE CASCADE | |
| `name` | `text` | |
| `description` | `text` | nullable |
| `price_minor_units` | `bigint` | Optional display total; currency from venue or package |
| `currency` | `text` | ISO 4217, e.g. `GBP` |
| `deposit_model` | `text` | `fixed` \| `percent` (MVP: pick one per row for simplicity) |
| `deposit_minor_units` | `bigint` | When `deposit_model = fixed` |
| `deposit_bps` | `int` | Basis points when `deposit_model = percent` (0–10000) |
| `is_active` | `boolean` | Soft-disable without delete |
| `created_at` | `timestamptz` | |

**Check:** Deposit fields consistent with `deposit_model` (enforced in app or `CHECK`).

### 3.3 `package_rule` (eligibility)

One package can have multiple rules; **all** applicable rules must pass for the package to be bookable for a slot (or define OR groups in a later iteration—MVP: single AND set).

| Column | Type | Notes |
|--------|------|--------|
| `id` | `uuid` PK | |
| `venue_id` | `uuid` FK | Denormalized for tenant-scoped queries; must match `package.venue_id` |
| `package_id` | `uuid` FK → `package.id` ON DELETE CASCADE | |
| `rule_kind` | `text` | e.g. `allowed_days_of_week`, `weekend_only`, `weekday_only` |
| `params` | `jsonb` | e.g. `{ "days": [0,6] }` for Sun/Sat; extensible |

**Examples:**

- Weekend-only pizza: `rule_kind = allowed_days_of_week`, `params = { "days": [5,6,0] }` (Fri–Sun depending on your weekend definition—define in app constants).
- Weekday-only party food: `allowed_days_of_week` with Mon–Fri.

**Index:** `(package_id)`.

---

## 4. Bookings and concurrency

### 4.1 `booking`

| Column | Type | Notes |
|--------|------|--------|
| `id` | `uuid` PK | |
| `venue_id` | `uuid` FK | Must match slot and package venue |
| `party_slot_id` | `uuid` FK → `party_slot.id` | |
| `package_id` | `uuid` FK → `package.id` | |
| `status` | `text` | See lifecycle below |
| `customer_name` | `text` | |
| `customer_email` | `text` | |
| `customer_phone` | `text` | nullable |
| `headcount` | `int` | nullable; `CHECK` if max set |
| `notes` | `text` | nullable |
| `user_id` | `text` FK nullable | Better Auth user if logged in later |
| `hold_expires_at` | `timestamptz` | nullable; set while checkout in progress |
| `created_at` | `timestamptz` | |
| `updated_at` | `timestamptz` | |

**Booking status lifecycle (MVP):**

| Status | Meaning |
|--------|--------|
| `pending_payment` | Booking row created; deposit not confirmed (Stripe incomplete or awaiting webhook) |
| `deposit_paid` | Webhook (or idempotent handler) confirmed successful payment for deposit |
| `confirmed` | Optional manual or automatic step after deposit (MVP: may collapse with `deposit_paid`) |
| `cancelled` | Admin or policy cancellation |

**Capacity:** Count bookings toward `party_slot.capacity` where `status` is in `('pending_payment', 'deposit_paid', 'confirmed')` and optionally where `hold_expires_at IS NULL OR hold_expires_at > now()` for pending holds.

**Race handling:** Before inserting `pending_payment`, use a **transaction** that:

1. Locks the slot row `SELECT ... FOR UPDATE`, or
2. Relies on a **partial unique index** if capacity is always 1: one “active” booking per slot (see below).

**Partial unique index (capacity = 1 only):** PostgreSQL cannot use `now()` in an index predicate, so treat “expired hold” rows by a **scheduled job** (or webhook timeout path) that moves stale `pending_payment` bookings to `cancelled` (or deletes them) once `hold_expires_at < now()`. Then a stable partial unique index is valid:

```sql
CREATE UNIQUE INDEX one_active_booking_per_slot
  ON booking (party_slot_id)
  WHERE status IN ('pending_payment', 'deposit_paid', 'confirmed');
```

If `capacity > 1`, replace with a **count check** in the transaction or a materialized `slots_remaining` updated by trigger (more complex; document when you allow multi-party slots).

---

## 5. Payments (Stripe)

### 5.1 `payment`

One row per Stripe Checkout Session or PaymentIntent used for the deposit (MVP: one primary payment per booking).

| Column | Type | Notes |
|--------|------|--------|
| `id` | `uuid` PK | |
| `venue_id` | `uuid` FK | |
| `booking_id` | `uuid` FK → `booking.id` | |
| `provider` | `text` | `stripe` |
| `stripe_checkout_session_id` | `text` | nullable UNIQUE |
| `stripe_payment_intent_id` | `text` | nullable UNIQUE |
| `amount_minor_units` | `bigint` | |
| `currency` | `text` | |
| `status` | `text` | `pending`, `succeeded`, `failed`, `refunded`, … |
| `created_at` | `timestamptz` | |
| `updated_at` | `timestamptz` | |

**Webhook idempotency:** Store processed Stripe event IDs:

### 5.2 `stripe_webhook_event` (idempotency)

| Column | Type | Notes |
|--------|------|--------|
| `id` | `uuid` PK | |
| `stripe_event_id` | `text` UNIQUE | From Stripe `event.id` |
| `processed_at` | `timestamptz` | |
| `payload_summary` | `jsonb` | optional, for debugging |

Skip processing if `stripe_event_id` already exists.

---

## 6. Audit

### 6.1 `booking_event`

Append-only log for support and reconciliation.

| Column | Type | Notes |
|--------|------|--------|
| `id` | `uuid` PK | |
| `venue_id` | `uuid` | |
| `booking_id` | `uuid` | |
| `type` | `text` | e.g. `created`, `payment_succeeded`, `status_changed`, `cancelled` |
| `payload` | `jsonb` | |
| `created_at` | `timestamptz` | |

---

## 7. Better Auth (reference only)

Do **not** hand-roll these; use Better Auth migrations. Typical tables include `user`, `session`, `account`, `verification`. Application tables reference `user.id` as `user_id` where needed.

**Venue admin access:** Resolve `user_id` from session → load `venue_member` rows → allowed `venue_id` list for authorization.

---

## 8. Implementation notes

- **Money:** Store amounts as **minor units** + **currency** (Stripe-aligned).
- **Time:** Slots in UTC; display with `venue.timezone`.
- **SaaS:** `venue` row is the tenant root; future Stripe Connect can add `stripe_account_id` on `venue` without changing booking shape.
- **Package eligibility:** See [booking-rules.md](booking-rules.md) for `package_rule` evaluation vs slot time in venue local TZ.
