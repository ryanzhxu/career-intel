<!--
  SEED PLACEHOLDER — requires human review before launch. See reviewerName below.

  Verification log (T-15 v2, verified 2026-08-13):
    curl -s -o /dev/null -w "%{http_code}" -L --max-time 15 -A "Mozilla/5.0" \
      "https://vistos.mne.gov.pt/en/national-visas/necessary-documentation/cplp-en"
    -> 200. Body fetched and read directly; confirmed real Portuguese Ministry
    of Foreign Affairs (MNE) visa-portal content, section "National Visas /
    Necessary Documentation / CPLP". No visible publish/update date on the
    page, so sourcePublishedAt is null below (not invented).

    Portugal agency note (per task instructions): SEF (Serviço de Estrangeiros
    e Fronteiras) was dissolved in 2023. Its successor for in-country
    residence-permit matters is AIMA — https://aima.gov.pt (curl: 200,
    verified). Entry visas themselves, however, are issued by Portugal's
    consular network under the Ministry of Foreign Affairs, whose visa portal
    (vistos.mne.gov.pt, also verified 200) is the source used here. AIMA's own
    site was checked (https://aima.gov.pt/en, /en/trabalhar,
    /en/trabalhar/protocolo-de-cooperacao-para-a-migracao-laboral-regulada —
    all 200) but its work-route content is thin (an administrative
    recruitment-protocol page, not a visa-requirements page), so the MNE visa
    portal page was used instead as the more directly relevant source.
-->
---
{
  "origin": "BR",
  "destination": "PT",
  "lastReviewedAt": "2026-08-13",
  "reviewerName": "unverified-seed",
  "routes": [
    {
      "routeName": "National Visa — CPLP Mobility Agreement",
      "summary": "Portugal's national visa regime for nationals of a CPLP (Community of Portuguese-Speaking Countries) member state — Brazil is a CPLP member — under the Mobility Agreement signed in Luanda on 17 July 2021.",
      "requirementsText": "A duly completed and signed National Visa application, together with a valid passport, is required under the general requirements listed for the CPLP visa regime.",
      "sourceUrl": "https://vistos.mne.gov.pt/en/national-visas/necessary-documentation/cplp-en",
      "sourcePublishedAt": null,
      "effectiveFrom": "2026-08-13",
      "effectiveTo": null
    }
  ]
}
---

Reviewer notes: this route is the CPLP mobility visa regime, not a
Brazil-specific work visa — confirm this is the intended route for the BR→PT
corridor before launch (Brazilians can also apply under Portugal's general
work-visa rules). The listed documentation is the "general requirements"
subset only; the page also covers CPLP-specific exemptions from the means-of-
subsistence requirement, which were left out.
