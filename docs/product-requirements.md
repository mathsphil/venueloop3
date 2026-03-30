# Product Requirements Document: Party Booking & Planning (Gaming Lounge)

**Document status:** Draft (MVP)  
**Stack (target):** React + shadcn (web), Node (API), **Better Auth** (authentication), Neon (PostgreSQL), Stripe (payments), Postmark (email)  
**Tenancy:** Multi-tenant from day one (venue-scoped data and access control)

---

## 1. Product summary

A web service that lets a gaming lounge (and later, other venues) define **bookable party slots** (specific dates and times), attach **packages** that are only available on certain days or slot types, and lets **customers** browse a calendar, pick a slot, choose an allowed package, and **pay a deposit** to secure the booking. Venue staff manage availability, packages, and bookings through an admin experience.

---

## 2. Goals

- Replace ad-hoc booking (phone/DM/spreadsheets) with a single source of truth for party availability and commitments.
- Reduce double-bookings and confusion by tying **deposits** to confirmed time windows.
- Build the product so a **second venue** can be onboarded without schema or permission rewrites (multi-tenant by design).
- Keep MVP scope tight: ship booking + deposit + email notifications before advanced planning features.

## 3. Non-goals (MVP)

- Full POS, in-venue ordering, or kitchen operations.
- Complex recurring slot templates (e.g. “every Sunday forever”) unless trivial; MVP may allow **manual or bulk creation** of slots first.
- Native mobile apps (responsive web is sufficient).
- Multi-language UI (English-first unless specified later).

---

## 4. Personas

| Persona | Needs |
|--------|--------|
| **Venue admin** | Create/edit slots and packages; see calendar of bookings; configure deposit rules; receive alerts. |
| **Customer** | See real availability; understand package options for chosen day; book and pay deposit; receive confirmation email. |
| **Platform operator (future)** | Onboard new venues; optional billing for SaaS (out of MVP unless required for your go-to-market). |

---

## 5. Multi-tenant SaaS constraints (must-haves)

- Every business entity is scoped to a **`venueId`** (or equivalent tenant key). No cross-venue reads/writes from APIs.
- **Authentication and authorization** distinguish: platform-level roles (if any), venue admin, and unauthenticated/guest customer flows where appropriate.
- **Branding and public entry**: MVP should support at least one of: **venue slug in URL**, subdomain, or single deployment with venue picker—decision recorded in architecture doc.
- **Integrations**: Stripe and Postmark may be **per-venue** in full SaaS; MVP may start with **platform keys** for your lounge only, but code paths must not assume a single global merchant forever.

---

## 6. Core concepts

- **Slot:** A bookable window on a calendar (e.g. Sunday 1:00–3:00 PM). Has capacity (typically 1 party per slot unless overbooking is explicitly allowed).
- **Package:** A sellable option (e.g. “Party food”, “Pizza party”) with price/deposit rules and **eligibility rules** (e.g. weekends only, weekdays only, or specific days of week).
- **Booking:** Customer’s reservation for a slot + package, with lifecycle driven by payment and admin actions.
- **Deposit:** Partial payment via Stripe to secure the slot; final balance policy is out of MVP unless required.

---

## 7. User stories (MVP)

### Venue admin

1. As a venue admin, I can create and edit **slots** with date, start time, end time, and status (e.g. active/disabled).
2. As a venue admin, I can define **packages** with name, description, pricing/deposit, and **which days or slot types** they apply to.
3. As a venue admin, I can see a **calendar or list** of slots and which are booked.
4. As a venue admin, I can see **booking details** (customer contact, package, payment state).
5. As a venue admin, I can **cancel** or mark a booking in a way that reflects policy (exact rules TBD; see open questions).

### Customer

6. As a customer, I can open the venue’s booking page and see **available** slots on a calendar.
7. As a customer, I can select a slot and see only **packages allowed** for that slot’s day/time.
8. As a customer, I can enter party details (headcount, contact, notes—fields TBD) and proceed to **pay a deposit** with Stripe.
9. As a customer, I receive **email confirmation** when the booking is successfully created and deposit is recorded.

### System

10. As the system, I enforce **one authoritative booking** per slot according to capacity rules.
11. As the system, I process **Stripe webhooks** idempotently and reconcile booking state with payment state.
12. As the system, I send transactional email via **Postmark** on key events.

---

## 8. Functional requirements

### 8.1 Slots

- CRUD for slots (venue-scoped).
- Slot fields (MVP minimum): `venueId`, `startAt`, `endAt`, `timezone` (venue default or explicit), `status`, `capacity` (default 1).
- Customers only see slots that are **active** and **in the future** (policy for “how far ahead” TBD).

### 8.2 Packages and rules

- CRUD for packages (venue-scoped).
- Package fields (MVP minimum): name, description, **base price** (if shown), **deposit amount** or **deposit %** (choose one model in implementation), eligibility rules.
- **Eligibility engine:** Given a slot’s local day-of-week (and optionally date), return whether a package is offered. Example: weekend → Party food + Pizza; weekday → Party food only.
- Invalid combinations must be **blocked server-side** (UI validation is not sufficient).

### 8.3 Booking flow

- Create booking in `pending` (or equivalent) before payment; transition to `deposit_paid` after successful Stripe confirmation via webhook.
- Hold slot during checkout within acceptable race conditions (optimistic locking or short-lived reservation—implementation detail).
- Store customer contact: name, email, phone (minimum for operations).

### 8.4 Payments (Stripe)

- Deposit collection via Stripe (Checkout Session or Payment Intents—implementation choice).
- Webhooks: handle success/failure; never trust client-only success redirects alone.
- Refunds/cancellations: policy documented; minimal MVP may be **manual refund in Stripe** + admin booking status update.

### 8.5 Email (Postmark)

- Triggered emails (MVP): customer booking received / deposit confirmed; venue admin new booking alert (address TBD).
- Templates are versioned and include venue name and booking summary.

---

## 9. Out of scope / later

- Customer accounts (password login) — optional; MVP may be guest checkout with magic link later.
- Waitlists, automated reminders, SMS.
- Dynamic pricing, coupons, tax/VAT automation (unless required in your jurisdiction).
- Deep analytics and cohort reporting.

---

## 10. Success metrics (MVP)

- **Operational:** % of party bookings captured in-system vs off-channel (baseline to be measured manually at first).
- **Reliability:** zero confirmed double-bookings for the same slot under normal load.
- **Conversion:** % of started checkouts that reach `deposit_paid` (track funnel events).
- **Support burden:** reduction in “is this slot free?” inquiries (qualitative).

---

## 11. Assumptions

- One primary timezone per venue for slot display (stored explicitly or as venue setting).
- Deposits are small relative to total party price; remainder collected offline or in a later phase.
- Venue admins are trusted; fraud prevention beyond standard Stripe practices is not a Day-1 focus.

---

## 12. Open questions (to resolve before build)

1. **Public URL model:** slug path vs subdomain vs custom domain later?
2. **Capacity:** strictly one party per slot, or multiple concurrent parties?
3. **Cancellation policy:** refund deposit? cut-off time? admin-only cancellation?
4. **Deposit model:** fixed amount vs percentage; min/max caps?
5. **Headcount and age groups:** required fields for operations?
6. **Stripe Connect:** platform vs connected accounts timeline for multi-venue billing?

---

## 13. MVP acceptance criteria (summary)

- Venue admin can configure slots and packages with day-based rules.
- Customer can complete a booking and pay a deposit; booking reflects paid state only after webhook confirmation.
- Emails send on success paths; failures are logged and visible to operators.
- All API operations respect **venue tenancy** (no cross-venue data access).
