# Architecture

**Status:** Draft (MVP)  
**Related:** [product-requirements.md](product-requirements.md), [data-model.md](data-model.md), [security-and-tenancy.md](security-and-tenancy.md)

---

## 1. System context

Party booking is a **multi-tenant** web product: each **venue** (gaming lounge) owns slots, packages, and bookings. **Venue admins** use an authenticated admin app; **customers** use a public booking flow with **guest checkout** (no account) in MVP.

| Layer | Technology |
|--------|------------|
| Web (admin + public booking) | React, shadcn/ui, TanStack Query (recommended) |
| API | Node.js (HTTP framework TBD: Express/Fastify/Hono) |
| Auth | [Better Auth](https://www.better-auth.com/) — sessions for admins; same Neon DB (Postgres adapter) |
| Database | [Neon](https://neon.tech/) PostgreSQL |
| Payments | Stripe (Checkout Session for deposits) |
| Email | Postmark (transactional) |

---

## 2. Logical architecture

```mermaid
flowchart TB
  subgraph clients [Clients]
    adminWeb[ReactAdmin]
    publicWeb[ReactPublicBooking]
  end

  subgraph api [Node API]
    routes[HTTP Routes]
    auth[BetterAuthHandler]
    domain[DomainServices]
    webhooks[StripeWebhooks]
  end

  subgraph data [Data and vendors]
    neon[(Neon Postgres)]
    stripe[Stripe API]
    postmark[Postmark API]
  end

  adminWeb --> auth
  adminWeb --> routes
  publicWeb --> routes
  auth --> neon
  routes --> domain
  webhooks --> domain
  domain --> neon
  domain --> stripe
  domain --> postmark
```

- **Admin requests:** Session cookie (or bearer) → Better Auth validates → `user_id` → load `venue_member` → authorize `venueId` on each business operation.
- **Public requests:** No session; **venue** is resolved only via **public slug** (or future subdomain). No cross-venue identifiers in responses.

---

## 3. Tenancy model

- **Tenant key:** `venue.id` (UUID), referenced as `venue_id` on all application tables (see [data-model.md](data-model.md)).
- **No shared mutable state** between venues in application code paths: repositories always filter by `venue_id` derived from **membership** (admin) or **slug resolution** (public).

---

## 4. Major integrations

### 4.1 Stripe

- **MVP:** Single platform Stripe account; Checkout Sessions created server-side with metadata (`booking_id`, `venue_id`).
- **Future:** [Stripe Connect](https://stripe.com/connect) — `venue.stripe_account_id`; webhooks may include `account` context; document when enabling.

### 4.2 Postmark

- Server sends email **after** DB commit for booking/payment events (see [email-events.md](email-events.md)).
- Template IDs or inline HTML per environment; secrets via env vars.

### 4.3 Neon

- Single database for Better Auth tables + app schema; migrations run in deploy pipeline.
- Branching (Neon) optional for preview environments.

---

## 5. Applications (suggested repo layout)

| App | Responsibility |
|-----|----------------|
| `apps/web` | Admin UI + public booking UI (route groups or separate entry points) |
| `apps/api` | REST API, Stripe webhooks, Postmark senders, cron endpoints or worker |

Shared packages (optional): `packages/types`, `packages/validation` (zod schemas shared with web).

---

## 6. Key flows (pointers)

- **Admin slots/packages:** [admin-modules-spec.md](admin-modules-spec.md)
- **Customer booking + deposits + webhooks:** [booking-payments-spec.md](booking-payments-spec.md)
- **Package eligibility:** [booking-rules.md](booking-rules.md)

---

## 7. Non-functional targets (MVP)

- **Correctness:** No double-booking at capacity 1; webhook idempotency for Stripe.
- **Security:** Tenant isolation documented in [security-and-tenancy.md](security-and-tenancy.md).
- **Operations:** [operational-runbook.md](operational-runbook.md) for secrets, webhooks, and jobs.
