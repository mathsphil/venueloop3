# Email events (Postmark)

**Status:** Draft (MVP)  
**Provider:** Postmark  
**Aligns with:** [booking-payments-spec.md](booking-payments-spec.md) §8

---

## 1. Principles

- Send email **after** the database transaction commits for the triggering event.
- Failures: log, retry with backoff; **do not** roll back payment or booking state.
- Include **venue name**, **local slot time** (using `venue.timezone`), and a **support contact** line.

---

## 2. Triggers (MVP)

| Event | Recipients | Purpose |
|--------|------------|---------|
| Deposit confirmed (`booking` → `deposit_paid`) | Customer | Confirms payment and party summary |
| Deposit confirmed | Venue | New booking alert for staff |
| (Optional) Booking cancelled | Customer | Policy-dependent |
| (Optional) Hold expiring | Customer | Rare; usually omit in MVP |

---

## 3. Template content (minimum fields)

### 3.1 Customer — deposit confirmed

- Subject: e.g. “Booking confirmed — {venueName}”
- Body: customer name, venue name, slot start/end in local time, package name, deposit amount + currency, booking reference id (last 8 chars of UUID or human-readable code when added).

### 3.2 Venue — new booking

- Subject: e.g. “New party booking — {date}”
- Body: same operational fields + customer email/phone, headcount, notes.

---

## 4. Configuration

- **MVP:** Env vars: `POSTMARK_SERVER_TOKEN`, default `FROM_EMAIL`, template aliases or inline HTML per env.
- **Later:** Per-venue `reply_to`, branding, and notification email list on `venue` or `venue_settings`.

---

## 5. Compliance

- Include one-click **unsubscribe** only for marketing; transactional messages may omit if jurisdiction allows—confirm with your counsel for UK/EU.
