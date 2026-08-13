# Design System Master File — Career Intelligence Platform (T-05)

> **LOGIC:** When building a specific page, first check `design-system/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file. No such file
> currently exists — every downstream agent follows this Master file.

---

## How this file was produced

This is a **redo** of T-05. The first attempt ran the `ui-ux-pro-max` search
script without `--domain style`, which made it auto-detect the "product"
domain and search `products.csv` instead of `styles.csv`. It found only one
generic "Data-Dense Dashboard" style — and even that one used the wrong
source table, so its colors and tokens did not match the real styles.csv row
of the same name. It missed the two styles the comparison board and the
confidence display actually need.

This file was regenerated with the correct command:

```
python3 ~/.agents/skills/ui-ux-pro-max/scripts/search.py "<query>" --domain style --full -n 2
```

Full raw output for all three searches is saved verbatim in
`design-system/raw/01-data-dense.txt`, `02-comparative.txt`, `03-predictive.txt`.
Nothing below was edited by hand except formatting into a table; every value
is copied from those files.

---

## The three style rows

This project's surfaces need three different `styles.csv` rows, not one.
Each governs a specific, named surface:

| Style row | Governs | Query used |
|---|---|---|
| **Data-Dense Dashboard** | The job results table (data-dense, many rows, compact) | `data dense dashboard information density compact table rows` |
| **Comparative Analysis Dashboard** | The LOCAL vs RELOCATION comparison board (two independent lanes, side-by-side, never merged) | `comparative analysis side-by-side period-over-period regional comparison benchmarks` |
| **Predictive Analytics** | The confidence / uncertainty display (forecast lines, confidence bands, anomalies) | `forecast confidence intervals trend projection uncertainty anomaly` |

---

### 1. Data-Dense Dashboard (`styles.csv`, top match, Result 1)

- **Type:** BI/Analytics
- **Keywords:** Multiple charts/widgets, data tables, KPI cards, minimal padding, grid layout, space-efficient, maximum data visibility
- **Best For:** Business intelligence dashboards, financial analytics, enterprise reporting, operational dashboards, data warehousing
- **Primary Colors (from the style row, informational only — not used as our token values):** Neutral primary (light grey/white #F5F5F5), data colors (blue/green/red), dark text #333333

**Design System Variables (verbatim from the skill):**
```
--grid-gap: 8px, --card-padding: 12px, --font-size-small: 12px, --table-row-height: 36px, --sidebar-width: 240px, --header-height: 56px
```

These six became `--grid-gap`, `--card-padding`, `--font-size-small`,
`--table-row-height`, `--sidebar-width`, `--header-height` in
`src/app/globals.css` `:root`, unchanged.

---

### 2. Comparative Analysis Dashboard (`styles.csv`, top match, Result 1)

- **Type:** BI/Analytics
- **Keywords:** Side-by-side comparisons, period-over-period metrics, A/B test results, regional comparisons, performance benchmarks
- **Best For:** Period-over-period reporting, A/B test dashboards, market comparison, competitive analysis, regional performance
- **AI Prompt Keywords:** Design a comparison dashboard. Use: side-by-side metrics, period selectors (vs last month), delta indicators (+/-), benchmark lines, A/B comparison tables, winning/losing highlights, percentage change badges.

**Design System Variables (verbatim from the skill):**
```
--positive-color: #22C55E, --negative-color: #EF4444, --neutral-color: #6B7280, --comparison-gap: 2rem, --arrow-size: 16px, --badge-padding: 4px 8px
```

These six became `--positive-color`, `--negative-color`, `--neutral-color`,
`--comparison-gap`, `--arrow-size`, `--badge-padding` in
`src/app/globals.css` `:root`, unchanged. `--comparison-gap` is the intended
gutter between the LOCAL lane and the RELOCATION lane — the two lanes must
render as separate flex/grid children with this gap, never merged into one
list.

---

### 3. Predictive Analytics (`styles.csv`, top match, Result 1)

- **Type:** BI/Analytics
- **Keywords:** Forecast lines, confidence intervals, trend projections, scenario modeling, AI-driven insights, anomaly detection visualization
- **Best For:** Forecasting dashboards, anomaly detection systems, trend prediction dashboards, AI-powered analytics, budget planning
- **AI Prompt Keywords:** Design a predictive analytics dashboard. Use: forecast lines (dashed), confidence intervals (shaded bands), trend projections, anomaly highlights, scenario toggles, AI insight cards, probability indicators.

**Design System Variables (verbatim from the skill):**
```
--forecast-dash: 5 5, --confidence-opacity: 0.2, --anomaly-color: #F59E0B, --prediction-color: #8B5CF6, --scenario-toggle-width: 48px, --ai-accent: #6366F1
```

These six became `--forecast-dash`, `--confidence-opacity`,
`--anomaly-color`, `--prediction-color`, `--scenario-toggle-width`,
`--ai-accent` in `src/app/globals.css` `:root`, unchanged.

---

## What was NOT found / NOT invented

- Neither the Comparative Analysis Dashboard row nor the Predictive
  Analytics row includes a dark-mode-specific color value in its "Design
  System Variables" line — only one value per token. No dark-mode override
  was added for any of the 18 tokens above. If a downstream agent finds a
  contrast problem in dark mode, log it in `CONTRACT-CHANGES.md`; do not
  invent a value here.
- `--badge-padding` (`4px 8px`) and `--forecast-dash` (`5 5`, an SVG
  `stroke-dasharray` value) are plain CSS custom properties only. They are
  not exposed as Tailwind `@theme` utilities because they are compound,
  multi-axis values that don't fit Tailwind's single-value theme
  namespaces (`--spacing-*`, `--color-*`, etc.). Use them directly, e.g.
  `style={{ padding: 'var(--badge-padding)' }}` or
  `strokeDasharray="var(--forecast-dash)"`.
- The old `--space-*`, `--shadow-*`, and `--ds-color-*` tokens from the
  first (failed) attempt have been removed from `globals.css`. They were
  generated against the wrong CSV (product domain) and did not correspond
  to any of the three style rows above. Nothing in `src/` referenced them
  (verified by grep before removal), so removing them was safe.

---

## Project Notes

### Critical Accessibility Rule: Color-Not-Only (WCAG 2.1 1.4.1)

**Confidence levels, uncertainty indicators, and status states must NEVER
be encoded by color alone.** See `design-system/README.md` for the full
rule and examples. This is a product requirement: the app's whole point is
to show when it does NOT know something, and that honesty must reach
colorblind and greyscale-rendering readers too.
