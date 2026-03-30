# Booking rules: package eligibility

**Status:** Draft (MVP)  
**Aligns with:** [data-model.md](data-model.md) (`package_rule`), [booking-payments-spec.md](booking-payments-spec.md)

---

## 1. Purpose

When a customer selects a **slot**, only **packages** that pass **eligibility rules** for that slot may be offered or booked. The server must re-validate on **every** booking/checkout request (GET is not enough for security).

---

## 2. Inputs

- **Slot:** `starts_at` / `ends_at` (UTC), `venue.timezone` (IANA string).
- **Package:** `is_active`, attached `package_rule` rows.

---

## 3. Derived values

1. Convert `starts_at` to **venue-local** `ZonedDateTime` (library: e.g. Luxon, date-fns-tz, or Temporal when available).
2. Read **local day of week** as integer **0–6** with a single convention across the codebase:

**Convention (MVP):** `0 = Sunday`, `1 = Monday`, …, `6 = Saturday` (align with JavaScript `Date.getUTCDay()` only if you store UTC carefully—prefer explicit TZ conversion first).

3. Optionally derive **is_weekend** using a configurable definition on the venue (default: Saturday–Sunday only):

- `is_weekend = day in {5, 6}` if Friday is weekday, OR include Friday evening in a later iteration.

Document the chosen weekend definition in venue settings when you add it; until then, hardcode in one module and test.

---

## 4. Rule kinds (`rule_kind`)

MVP supports a small closed set; extend via new `rule_kind` values + `params` schema.

| `rule_kind` | `params` | Pass condition |
|-------------|----------|------------------|
| `allowed_days_of_week` | `{ "days": [0,1,2,3,4,5,6] }` | Local `day` is in `days` |
| `weekend_only` | `{}` or omitted | Local day is Sat–Sun (per venue definition) |
| `weekday_only` | `{}` | Local day is Mon–Fri |

**Semantics:** All rules on a package must **pass** (AND). If a package has **no** rules, define behavior explicitly:

- **Recommended MVP:** Require at least one rule per bookable package, **or** treat “no rules” as “allowed every day” (product choice—pick one and enforce in admin UI).

---

## 5. Algorithm (pseudo)

```
function packageEligibleForSlot(package, slot, venueTimezone):
  localStart = toZoned(slot.startsAt, venueTimezone)
  day = localStart.dayOfWeek  // 0–6 per convention

  rules = loadRules(package.id)
  if rules.isEmpty():
     return perProductPolicy  // e.g. false in strict mode

  for rule in rules:
     if not evaluate(rule, day, localStart):
        return false
  return true
```

---

## 6. Examples

**A. Pizza — weekends only**

- Rules: `[{ rule_kind: "weekend_only" }]`
- Slot: Sunday 13:00 local → pass.
- Slot: Monday 13:00 local → fail.

**B. Party food — weekdays only**

- Rules: `[{ rule_kind: "weekday_only" }]`

**C. Explicit days (Fri–Sun)**

- Rules: `[{ rule_kind: "allowed_days_of_week", params: { "days": [5, 6, 0] } }]`

---

## 7. Error codes (API)

- **`PACKAGE_NOT_ELIGIBLE`** — Package fails rules for the selected slot (400/409 on checkout).

---

## 8. Testing

- Unit tests: fixed UTC instants with known `Europe/London` offsets (DST boundary cases: late March / late October).
- Property tests optional: random slot times vs expected day.
