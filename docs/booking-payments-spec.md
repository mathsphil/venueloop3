# Booking & payments spec (customer flow + Stripe)

**Status:** Draft (MVP)  
**Aligns with:** [data-model.md](data-model.md), [admin-modules-spec.md](admin-modules-spec.md)

---

## 1. Goals

- Customers browse a **public** venue page, pick a **slot** and **package** (package must pass **eligibility rules** for that slot’s local day/time).
- Server creates a **booking** in `pending_payment` with a **time-limited hold**, starts **Stripe Checkout** for the **deposit** only.
- **Stripe webhooks** are the source of truth for payment success; booking moves to `deposit_paid` (and optionally `confirmed` = same as paid in MVP).
- No Better Auth required for customers in MVP (**guest checkout**).

---

## 2. Public venue resolution

Customers identify the venue via **slug** (from [data-model.md](data-model.md) `venue.slug`).

`GET /api/v1/public/venues/:slug`

**Response 200:**

```json
{
  "venue": {
    "id": "uuid",
    "name": "…",
    "slug": "…",
    "timezone": "Europe/London"
  }
}
```

**404** if unknown slug. This endpoint is cache-friendly (short CDN cache optional).

---

## 3. Availability for booking UI

### 3.1 List bookable slots

`GET /api/v1/public/venues/:slug/slots?from=&to=`

- Return only `party_slot.status = active`, `ends_at > now()`, within range.
- Omit slots that are **full** (active bookings count ≥ `capacity`).
- Do **not** expose internal admin fields beyond what’s needed for the calendar.

**Response:** Same slot shape as admin list (subset), e.g. `id`, `startsAt`, `endsAt`, `capacity`, `remainingCapacity` (optional convenience).

### 3.2 List packages valid for a slot

`GET /api/v1/public/venues/:slug/slots/:slotId/packages`

**Server-side:**

1. Load slot + venue timezone.
2. Compute **local** day-of-week (and any date rules) for the slot start.
3. Load `package` where `venue_id` matches and `is_active`.
4. Evaluate each package’s `package_rule` rows (AND semantics per [data-model.md](data-model.md)); details in [booking-rules.md](booking-rules.md) when added.

**Response 200:**

```json
{
  "packages": [
    {
      "id": "uuid",
      "name": "…",
      "description": "…",
      "priceMinorUnits": 29900,
      "currency": "GBP",
      "depositModel": "fixed",
      "depositMinorUnits": 5000,
      "depositBps": null
    }
  ]
}
```

**404** if slot not found, wrong venue, or not bookable.

---

## 4. Create booking and start checkout

### 4.1 Create booking + Stripe Checkout Session

`POST /api/v1/public/venues/:slug/bookings/checkout`

**Body:**

```json
{
  "partySlotId": "uuid",
  "packageId": "uuid",
  "customerName": "…",
  "customerEmail": "…",
  "customerPhone": "+44…",
  "headcount": 10,
  "notes": "…"
}
```

**Server steps (single DB transaction first, then Stripe):**

1. Resolve venue by `slug`; load slot and package; ensure same `venue_id`.
2. Re-validate package rules for this slot (same logic as GET packages).
3. Enforce capacity: lock slot (`SELECT … FOR UPDATE`) and count active bookings; abort if full (**409** `SLOT_FULL`).
4. Insert `booking` with `status = pending_payment`, set `hold_expires_at = now() + interval '15 minutes'` (exact duration configurable).
5. Compute deposit amount in minor units from `deposit_model` / price.
6. Create `payment` row `status = pending` with amount/currency.
7. Call Stripe **Checkout Session** API:
   - **Mode:** `payment` (one-time deposit).
   - **Line item(s):** single line “Deposit for {venue name} — {date}” or similar.
   - **Metadata:** `venue_id`, `booking_id`, `payment_id` (your UUIDs).
   - **Client reference id:** `booking_id` (helps Stripe Dashboard search).
   - **Success URL:** `https://{app}/book/{slug}/success?session_id={CHECKOUT_SESSION_ID}` (or session id in query; verify server-side).
   - **Cancel URL:** `https://{app}/book/{slug}?slotId=…&cancelled=1` (restore UI state).

**Response 201:**

```json
{
  "bookingId": "uuid",
  "checkoutUrl": "https://checkout.stripe.com/…",
  "holdExpiresAt": "2026-03-30T12:15:00.000Z"
}
```

**Errors:** **400** validation, **409** slot full or concurrent hold conflict, **404** slot/package.

**Rate limiting:** Apply per IP + per email on this route to reduce abuse.

### 4.2 Stripe keys (MVP vs SaaS)

- **MVP (single lounge):** One Stripe secret key in server env; `venue` may omit Connect fields.
- **Later:** Stripe Connect — Checkout created on the connected account; store `stripe_account_id` on `venue`; webhook routing may need `account` from event object.

---

## 5. After redirect (customer browser)

Success and cancel URLs are **not** proof of payment. The client may:

- Call `GET /api/v1/public/bookings/:bookingId` (by id returned before redirect—store in sessionStorage) or
- Call `GET /api/v1/public/bookings/by-session?session_id=…` (server retrieves Session from Stripe, maps to booking)

to show a “processing” vs “confirmed” state until webhook completes.

**Do not** set `deposit_paid` only from redirect.

---

## 6. Stripe webhooks

### 6.1 Endpoint

`POST /api/v1/webhooks/stripe`

- **Raw body** required for signature verification (`stripe-signature` header).
- **Idempotency:** On each event, insert `stripe_webhook_event` with `stripe_event_id` in a transaction; if duplicate → **200** no-op.

### 6.2 Events to handle (MVP)

| Event | Action |
|--------|--------|
| `checkout.session.completed` | Load Session by `id`; read `metadata.booking_id` (or retrieve PaymentIntent). Set `payment.status = succeeded`, `booking.status = deposit_paid`, clear `hold_expires_at`. Append `booking_event`. Trigger Postmark (customer + venue). |
| `checkout.session.expired` | If booking still `pending_payment`, set `cancelled` or leave as failed path; release slot (see below). |
| `payment_intent.payment_failed` | Mark `payment` failed; optional `booking` remains `pending_payment` until hold expiry job cancels. |

**Optional:** `charge.refunded` for admin-initiated refunds in Stripe Dashboard → sync `payment.status = refunded`, append events.

### 6.3 Implementation details

- Verify **webhook signing secret** (separate from API secret if using Connect later).
- Use **Stripe API version** pinned in code; document in runbook.
- All booking updates in **one transaction** with idempotency check first.

---

## 7. Hold expiry and cleanup

- Cron or queue worker every minute (or 5): find `booking` where `status = pending_payment` and `hold_expires_at < now()` → set `status = cancelled`, append `booking_event`, optionally void Stripe session if API allows.
- Ensures the partial unique index on active bookings stays consistent without `now()` in the index (see [data-model.md](data-model.md)).

---

## 8. Postmark (trigger points)

After `deposit_paid` is committed:

- **Customer:** “Booking confirmed — deposit received” with slot time (venue TZ), package name, amount paid.
- **Venue:** “New party booking” to configured venue notification email(s) (store on `venue` or settings table in a later iteration; MVP env var per venue acceptable only for single-tenant).

Failures: log and retry with backoff; do not roll back payment state.

---

## 9. Customer React flow (shadcn)

| Step | UI |
|------|-----|
| Landing | `/book/:slug` — fetch venue; show intro + calendar or list. |
| Slot selection | Calendar or list of slots from public slots API. |
| Package selection | After slot pick, fetch valid packages; card list with price + deposit. |
| Details | Form: name, email, phone, headcount, notes. |
| Pay | POST checkout → redirect to `checkoutUrl`. |
| Success | `/book/:slug/success` — poll booking status or show processing until `deposit_paid`. |

Use **loading** and **error** toasts; disable double-submit on checkout POST.

---

## 10. Acceptance checklist

- [ ] Package eligibility is enforced on **checkout POST**, not only on GET.
- [ ] Booking never reaches `deposit_paid` without webhook-confirmed payment.
- [ ] Webhook handler is **idempotent** and safe under retries.
- [ ] Expired holds free the slot for another customer.
- [ ] Public routes do not leak other venues’ data (always scoped by `slug` → `venue_id`).
