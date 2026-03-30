# SaaS readiness checklist

**Status:** Draft  
**Purpose:** Track what is needed to **sell the product to other venues** beyond your first lounge.

---

## Tenant and product

- [ ] Self-service **venue onboarding** (create venue, slug, timezone).
- [ ] **Per-venue branding** (name, logo, colors) on public booking pages.
- [ ] **Per-venue notification** email list and reply-to.
- [ ] Legal: terms, privacy, cookie policy; venue-subprocessor disclosures as needed.

## Billing integrations

- [ ] **Stripe Connect** (Standard or Express) for per-venue payouts and compliance.
- [ ] Platform fee or subscription billing for your SaaS (Stripe Billing or separate product).

## Operations

- [ ] **Admin impersonation** or support tooling (careful audit logging).
- [ ] **Data export** per venue (GDPR portability).
- [ ] **Deletion** policy for venue offboarding.

## Engineering

- [ ] Rate limits and abuse protection on public checkout (per IP, per email).
- [ ] Feature flags or plans (tiers) if you gate features by subscription.
- [ ] Observability: structured logs with `venue_id`, request ids.

---

See [security-and-tenancy.md](security-and-tenancy.md) and [architecture.md](architecture.md) for foundational multi-tenant behavior already planned for MVP.
