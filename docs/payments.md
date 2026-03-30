# Payments: deposits, Stripe, refunds

**Status:** Draft (MVP)  
**Detail:** [booking-payments-spec.md](booking-payments-spec.md)  
**Schema:** [data-model.md](data-model.md) (`payment`, `booking`)

---

## 1. Deposit model

- Each **package** defines how the **deposit** is calculated:
  - **`fixed`:** `deposit_minor_units` (absolute amount).
  - **`percent`:** `deposit_bps` (basis points of `price_minor_units`, e.g. 2500 = 25%).
- Currency is per package (`currency`), aligned with Stripe and minor-unit storage.

---

## 2. Stripe flow (MVP)

1. Customer completes details → server creates `booking` (`pending_payment`) + `payment` (`pending`) → **Stripe Checkout Session** (mode `payment`).
2. Customer pays on Stripe-hosted page.
3. **`checkout.session.completed`** webhook → verify signature → idempotent processing → `payment.succeeded`, `booking.deposit_paid` (see booking-payments spec).
4. **Redirect URL** is optimistic UI only; **webhook** is authoritative.

---

## 3. Refunds and cancellations (MVP)

- **Policy** (product/legal): define cut-off, partial vs full deposit refund—record in PRD when decided.
- **Implementation:** Often **manual** in Stripe Dashboard for MVP: refund charge → optional webhook `charge.refunded` → update `payment.status`, append `booking_event`, set `booking.status` per policy.
- Avoid automatic refunds until rules are fixed in code and communicated to customers.

---

## 4. Multi-venue (future)

- **Stripe Connect:** charges created on connected account; application fee optional; webhook `account` field must be handled.
- Add `venue.stripe_account_id` and onboarding UI when selling SaaS to other lounges.

---

## 5. Reconciliation

- Periodic check: Stripe Dashboard balance vs `payment` rows with `succeeded` for a date range (operational habit, not necessarily automated in MVP).
