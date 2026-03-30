# API specification (index)

**Status:** Draft (MVP)  
**Base path:** `/api/v1` (unless changed)

This document lists **routes and pointers**. Detailed request/response bodies live in the linked specs.

---

## 1. Conventions

- **JSON** everywhere; errors: see [admin-modules-spec.md](admin-modules-spec.md) §1.4.
- **Admin routes:** Require Better Auth session + `venue_member` for `:venueId`.
- **Public routes:** No session; scoped by `venue.slug` only.

---

## 2. Route map

### 2.1 Admin (authenticated)

| Method | Path | Spec |
|--------|------|------|
| `GET` | `/venues` | List venues current user can access (membership-scoped) — *add when implementing* |
| `GET` | `/venues/:venueId/slots` | [admin-modules-spec.md](admin-modules-spec.md) §2.1 |
| `GET` | `/venues/:venueId/slots/:slotId` | §2.2 |
| `POST` | `/venues/:venueId/slots` | §2.3 |
| `PATCH` | `/venues/:venueId/slots/:slotId` | §2.4 |
| `DELETE` | `/venues/:venueId/slots/:slotId` | §2.5 |
| `GET` | `/venues/:venueId/packages` | §3.1 |
| `GET` | `/venues/:venueId/packages/:packageId` | §3.2 |
| `POST` | `/venues/:venueId/packages` | §3.3 |
| `PATCH` | `/venues/:venueId/packages/:packageId` | §3.4 |
| `DELETE` | `/venues/:venueId/packages/:packageId` | §3.5 |

### 2.2 Public (customer)

| Method | Path | Spec |
|--------|------|------|
| `GET` | `/public/venues/:slug` | [booking-payments-spec.md](booking-payments-spec.md) §2 |
| `GET` | `/public/venues/:slug/slots` | §3.1 |
| `GET` | `/public/venues/:slug/slots/:slotId/packages` | §3.2 |
| `POST` | `/public/venues/:slug/bookings/checkout` | §4.1 |
| `GET` | `/public/bookings/:bookingId` | *polling — add response shape when implementing* |
| `GET` | `/public/bookings/by-session?session_id=` | *optional —* §5 |

### 2.3 Webhooks

| Method | Path | Spec |
|--------|------|------|
| `POST` | `/webhooks/stripe` | [booking-payments-spec.md](booking-payments-spec.md) §6 |

---

## 3. Related documents

- [data-model.md](data-model.md) — entities and constraints
- [booking-rules.md](booking-rules.md) — package eligibility
- [payments.md](payments.md) — deposit policy summary
- [security-and-tenancy.md](security-and-tenancy.md) — authz rules
