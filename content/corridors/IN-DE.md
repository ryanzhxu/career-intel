<!--
  SEED PLACEHOLDER — requires human review before launch. See reviewerName below.

  Verification log (T-15 v2, verified 2026-08-13):
    curl -s -o /dev/null -w "%{http_code}" -L --max-time 15 -A "Mozilla/5.0" \
      "https://www.auswaertiges-amt.de/en/2248702-2248702"
    -> 200. Body fetched and read directly; confirmed real German Federal
    Foreign Office content, article "Skilled workers welcome! – Germany's
    modern immigration act". Page shows a visible "26.06.2025 - Article" date,
    used as sourcePublishedAt below.

    NOTE: https://www.make-it-in-germany.com (the usual "official portal for
    qualified professionals" pointed to by the Federal Foreign Office) returns
    HTTP 200 but its body is a Radware bot-block challenge page
    ("<title>Radware Page</title>", "Loader page") on every path tried,
    including its homepage — it is NOT usable as a verified source via curl,
    despite the 200 status. Do not cite make-it-in-germany.com URLs from this
    seed; auswaertiges-amt.de was used instead because it actually serves
    real content.
-->
---
{
  "origin": "IN",
  "destination": "DE",
  "lastReviewedAt": "2026-08-13",
  "reviewerName": "unverified-seed",
  "routes": [
    {
      "routeName": "Skilled Immigration Act (Fachkräfteeinwanderungsgesetz) route",
      "summary": "Germany's Skilled Immigration Act gives skilled workers from non-EU states, including India, several ways to take up employment in Germany; visa applications can in many cases be filed online via the Consular Services Portal.",
      "requirementsText": "Skilled workers from abroad must get their professional qualifications recognised in Germany before they apply for a visa.",
      "sourceUrl": "https://www.auswaertiges-amt.de/en/2248702-2248702",
      "sourcePublishedAt": "2025-06-26",
      "effectiveFrom": "2026-08-13",
      "effectiveTo": null
    }
  ]
}
---

Reviewer notes: this Federal Foreign Office article is a general overview of
the Skilled Immigration Act, not a page for one specific visa subclass — it is
the most specific verifiable page found for this corridor. It references
make-it-in-germany.com and anerkennung-in-deutschland.de as further resources;
neither was independently fetched/verified for this seed, so neither is cited
as a sourceUrl.
