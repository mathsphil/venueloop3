# Security and tenancy

**Status:** Draft (MVP)  
**Aligns with:** [architecture.md](architecture.md), [data-model.md](data-model.md)

---

## 1. Threat model (MVP)

- **Tenant isolation failure** — user A accesses or mutates venue B’s data.
- **Broken access control** — unauthenticated user hits admin APIs; customer guesses another `bookingId`.
- **Webhook forgery** — fake Stripe events without signature verification.
- **Abuse** — spam bookings, email bombing checkout.

---

## 2. Tenant isolation rules

1. Every query and command for business data includes a **`venue_id`** predicate derived from:
   - **Admin:** `venue_member.venue_id` for the authenticated `user_id`, or
   - **Public:** `venue.id` resolved from **`slug`** (and never from client-supplied UUID alone without membership).
2. **Do not** accept raw `venueId` from the client on admin routes without verifying membership for that id.
3. Integration tests: attempt cross-venue access; expect **403** or **404** (avoid leaking existence).

---

## 3. Authentication and roles

| Actor | Mechanism | Scope |
|--------|-----------|--------|
| Venue admin | Better Auth session | Only `venue_id`s in `venue_member` |
| Platform operator | TBD (env allowlist, separate role, or `platform_admin` flag) | Global operations only when explicitly implemented |
| Customer | None in MVP | Public routes by `slug` only |

---

## 4. Public booking identifiers

- **Booking polling:** Prefer **opaque token** or **session_id** verification over exposing guessable sequences.
- If using `GET /public/bookings/:bookingId`, consider **UUID only** + rate limit + optional email verification step for “manage booking” later.

---

## 5. Stripe webhooks

- Verify **`Stripe-Signature`** with the correct signing secret (per Connect account in future).
- **Idempotency** via `stripe_webhook_event` table ([data-model.md](data-model.md)).
- Return **2xx** only after durable processing or safe queueing; Stripe retries on non-2xx.

---

## 6. Secrets and configuration

- Store `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `POSTMARK_SERVER_TOKEN`, database URL in secrets manager or host env—never in client bundles.
- Rotate keys on a schedule; document in [operational-runbook.md](operational-runbook.md).

---

## 7. Transport and cookies

- Production: **HTTPS** only; **Secure** cookies for Better Auth.
- **CORS:** Allow only your web origins for credentialed admin API calls.

---

## 8. Access control matrix (summary)

| Resource | Venue admin | Customer | Anonymous |
|----------|-------------|----------|-----------|
| CRUD slots/packages | Yes (own venues) | No | No |
| View public slots/packages | Yes | Yes (via slug) | Yes |
| Create booking / checkout | No | Yes (via slug) | Yes |
| Read booking admin detail | Yes | No | No |
| Stripe webhook | N/A (server) | N/A | N/A |
