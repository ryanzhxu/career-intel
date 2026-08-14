<!--
  SEED PLACEHOLDER — requires human review before launch. See reviewerName below.

  Verification log (T-15 v2, verified 2026-08-13):
    curl -s -o /dev/null -w "%{http_code}" -L --max-time 15 -A "Mozilla/5.0" \
      "https://www.mom.gov.sg/passes-and-permits/employment-pass"
    -> 200. Body fetched and read directly; confirmed real Ministry of Manpower
    (Singapore) content, not a bot-block/placeholder page. Page shows a visible
    "Last Updated: 6 July 2026" footer, used as sourcePublishedAt below.
-->
---
{
  "origin": "HK",
  "destination": "SG",
  "lastReviewedAt": "2026-08-13",
  "reviewerName": "unverified-seed",
  "routes": [
    {
      "routeName": "Employment Pass",
      "summary": "The Employment Pass allows foreign professionals, managers, executives and technicians to work in Singapore.",
      "requirementsText": "Candidates need to earn at least $5,600 a month, per MOM's Employment Pass page.",
      "sourceUrl": "https://www.mom.gov.sg/passes-and-permits/employment-pass",
      "sourcePublishedAt": "2026-07-06",
      "effectiveFrom": "2026-08-13",
      "effectiveTo": null
    }
  ]
}
---

Reviewer notes: content drawn verbatim from the fetched page body. Only the
salary line was pulled as the headline requirement; MOM's page also covers
COMPASS scoring, family passes, appeals, etc. — deliberately left out per the
"no point scores, no editorializing" rule for this seed.
