# Operational runbook (MVP)

**Related:** [architecture.md](architecture.md), [booking-payments-spec.md](booking-payments-spec.md)

---

## 1. Environments

- **Production:** Neon prod branch, live Stripe mode, Postmark production server.
- **Staging:** Neon branch or separate DB, Stripe **test** keys, Postmark sandbox if available.

Document exact env var names in the repo `.env.example` when the codebase exists.

---

## 2. Required secrets

| Secret | Purpose |
|--------|---------|
| Database URL | Neon connection string |
| Better Auth secret | Session signing (per Better Auth docs) |
| `STRIPE_SECRET_KEY` | Server API |
| `STRIPE_WEBHOOK_SECRET` | Verify `POST /webhooks/stripe` |
| `POSTMARK_SERVER_TOKEN` | Outbound email |

---

## 3. Stripe

- **Webhook endpoint:** Register URL in Stripe Dashboard → match API route; use signing secret from Dashboard.
- **API version:** Pin in application; note upgrades in changelog.
- **Failed webhooks:** Stripe Dashboard → Webhooks → event log; replay after fix.
- **Idempotency:** DB table `stripe_webhook_event` prevents double application.

---

## 4. Background jobs

| Job | Frequency | Action |
|-----|-----------|--------|
| Hold expiry | Every 1–5 min | Cancel `pending_payment` where `hold_expires_at < now()` ([booking-payments-spec.md](booking-payments-spec.md) §7) |

Implement via cron (hosted scheduler), `setInterval` in long-running worker, or serverless cron—pick one per hosting.

---

## 5. Neon

- **Backups:** Rely on Neon PITR / retention per plan; test restore in staging periodically.
- **Migrations:** Run before or as part of deploy; avoid breaking changes without expand/contract pattern when live.

---

## 6. Monitoring (minimum)

- HTTP 5xx rate on API; webhook error logs; Postmark bounce/spam complaints.
- Alert on webhook signature failures (possible misconfiguration or attack).

---

## 7. Incident checklist

1. Confirm Neon reachable; recent migrations applied.
2. Stripe status page; webhook secret matches Dashboard.
3. Check application logs for stack traces on webhook handler.
4. If emails stuck: Postmark activity; token validity.
