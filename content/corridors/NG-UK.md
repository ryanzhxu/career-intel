<!--
  SEED PLACEHOLDER — requires human review before launch. See reviewerName below.

  Verification log (T-15 v2, verified 2026-08-13):
    curl -s -o /dev/null -w "%{http_code}" -L --max-time 15 -A "Mozilla/5.0" \
      "https://www.gov.uk/skilled-worker-visa"
    -> 200. Body fetched and read directly; confirmed real GOV.UK content,
    og:title "Skilled Worker visa". No human-visible "last updated" date is
    rendered on this page (only a "Published" meta tag in the HTML head from
    2014, which is not a reliable indicator of current content and is not
    something a page visitor sees), so sourcePublishedAt is null below rather
    than using that meta date.
-->
---
{
  "origin": "NG",
  "destination": "UK",
  "lastReviewedAt": "2026-08-13",
  "reviewerName": "unverified-seed",
  "routes": [
    {
      "routeName": "Skilled Worker visa",
      "summary": "A Skilled Worker visa allows you to come to or stay in the UK to do an eligible job with an approved employer; it replaced the Tier 2 (General) work visa.",
      "requirementsText": "You must work for a UK employer approved by the Home Office and hold a certificate of sponsorship for a role on the list of eligible occupations, paid at least the applicable minimum salary.",
      "sourceUrl": "https://www.gov.uk/skilled-worker-visa",
      "sourcePublishedAt": null,
      "effectiveFrom": "2026-08-13",
      "effectiveTo": null
    }
  ]
}
---

Reviewer notes: the page also covers English-language requirements, visa
duration/extension and switching rules — left out here as non-headline detail
per the seed scope for this task.
