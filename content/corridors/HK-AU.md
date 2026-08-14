<!--
  SEED PLACEHOLDER — requires human review before launch. See reviewerName below.

  Verification log (T-15 v2, verified 2026-08-13):
    curl -s -o /dev/null -w "%{http_code}" -L --max-time 15 -A "Mozilla/5.0" \
      "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/skilled-independent-189/hong-kong"
    -> 200. Body fetched and read directly; confirmed real Australian Department
    of Home Affairs content for the Hong Kong stream of the Skilled Independent
    (subclass 189) visa. Page shows a visible "Last updated: 1/07/2026" footer,
    used as sourcePublishedAt below. The generic
    https://immi.homeaffairs.gov.au/visas/working-in-australia landing page was
    checked first (also 200) but its body is a thin nav hub with no citable
    eligibility content, so the more specific Hong Kong stream page was used
    instead.
-->
---
{
  "origin": "HK",
  "destination": "AU",
  "lastReviewedAt": "2026-08-13",
  "reviewerName": "unverified-seed",
  "routes": [
    {
      "routeName": "Skilled Independent visa (subclass 189) — Hong Kong stream",
      "summary": "A permanent visa for eligible Hong Kong or British National (Overseas) passport holders who have demonstrated commitment to Australia, letting them live and work in Australia permanently.",
      "requirementsText": "You must hold an eligible visa (a subclass 457, 482 or 485 visa granted on the basis of satisfying primary criteria) at the time you apply, and have held it for at least 4 years before that date.",
      "sourceUrl": "https://immi.homeaffairs.gov.au/visas/getting-a-visa/visa-listing/skilled-independent-189/hong-kong",
      "sourcePublishedAt": "2026-07-01",
      "effectiveFrom": "2026-08-13",
      "effectiveTo": null
    }
  ]
}
---

Reviewer notes: this is a Hong-Kong-specific stream, not the general subclass
189 program — confirm that is the intended route before launch. Cost figures,
processing-time guidance and the New Zealand-passport-holder note on the same
page were deliberately left out.
