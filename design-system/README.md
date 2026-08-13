# Design System — Career Intelligence Platform (T-05)

Read this before building any page. Read `MASTER.md` for the full source
data (the three style rows, quoted verbatim from the `ui-ux-pro-max` skill).
If `design-system/pages/[page-name].md` exists for your page, it overrides
this file; none exists today.

## Three style rows, three surfaces — do not mix them up

This project pulled from `styles.csv` three times, once per hard surface.
Each token set below governs a specific surface. Use the right set for the
surface you're building.

| Surface | Governing style | Tokens |
|---|---|---|
| Job results table (data-dense, many rows) | **Data-Dense Dashboard** | `--grid-gap`, `--card-padding`, `--font-size-small`, `--table-row-height`, `--sidebar-width`, `--header-height` |
| LOCAL vs RELOCATION comparison board (two independent lanes, never merged) | **Comparative Analysis Dashboard** | `--positive-color`, `--negative-color`, `--neutral-color`, `--comparison-gap`, `--arrow-size`, `--badge-padding` |
| Confidence / uncertainty display | **Predictive Analytics** | `--forecast-dash`, `--confidence-opacity`, `--anomaly-color`, `--prediction-color`, `--scenario-toggle-width`, `--ai-accent` |

All 18 tokens are defined once in `src/app/globals.css` under `:root`, with
Tailwind-reachable aliases in the `@theme inline` block at the top of the
same file (Tailwind v4 is CSS-first here — there is no `tailwind.config.ts`).

## Token reference

**Data-Dense Dashboard (results table):**
- `--grid-gap` (8px) — gap between grid cells in the dense layout.
- `--card-padding` (12px) — padding inside KPI cards / table cells.
- `--font-size-small` (12px, Tailwind: `text-small`) — the dense body/data
  type size for table rows.
- `--table-row-height` (36px, Tailwind: `h-table-row-height`) — fixed row
  height for the results table; keep rows uniform so scanning many rows
  stays fast.
- `--sidebar-width` (240px, Tailwind: `w-sidebar-width`) — width of any
  filter/nav sidebar next to the table.
- `--header-height` (56px, Tailwind: `h-header-height`) — height of sticky
  table/page headers.

**Comparative Analysis Dashboard (LOCAL vs RELOCATION board):**
- `--positive-color` (#22C55E, Tailwind: `text-positive` / `bg-positive`) —
  favorable delta (e.g., relocation pays more).
- `--negative-color` (#EF4444, Tailwind: `text-negative` / `bg-negative`) —
  unfavorable delta.
- `--neutral-color` (#6B7280, Tailwind: `text-neutral` / `bg-neutral`) — no
  meaningful difference between LOCAL and RELOCATION.
- `--comparison-gap` (2rem, Tailwind: `gap-comparison-gap`) — the gutter
  between the two lanes. The two lanes are separate layout children with
  this gap between them — never a single merged list.
- `--arrow-size` (16px, Tailwind: `size-arrow-size`) — size of the
  direction-of-change arrow icon next to a delta.
- `--badge-padding` (`4px 8px`, plain CSS var only — not a `@theme`
  utility, it's a compound two-axis value) — padding for delta/percentage
  badges. Use as `style={{ padding: 'var(--badge-padding)' }}`.

**Predictive Analytics (confidence / uncertainty display):**
- `--forecast-dash` (`5 5`, plain CSS var only) — `stroke-dasharray` value
  for forecast/projected lines in charts, as opposed to solid lines for
  actuals. Use as `strokeDasharray="var(--forecast-dash)"`.
- `--confidence-opacity` (0.2, Tailwind: `opacity-confidence`) — see the
  rule below. This is for de-emphasis, never for hiding.
- `--anomaly-color` (#F59E0B, Tailwind: `text-anomaly` / `bg-anomaly`) —
  anomaly/alert highlight color.
- `--prediction-color` (#8B5CF6, Tailwind: `text-prediction` /
  `bg-prediction`) — color for predicted/forecast values, distinct from
  actuals.
- `--scenario-toggle-width` (48px, Tailwind: `w-scenario-toggle-width`) —
  width of a scenario on/off toggle switch.
- `--ai-accent` (#6366F1, Tailwind: `text-ai-accent` / `bg-ai-accent`) —
  accent color for AI-generated insight cards/callouts.

## `--confidence-opacity` — de-emphasize, never hide

`--confidence-opacity: 0.2` exists to make **low-confidence values visually
recede** relative to high-confidence values (e.g., a faint forecast band, a
muted low-confidence badge). It must never be used to fully hide a value or
to substitute for disclosure. A user must always be able to read a
low-confidence value and its label — it should look de-emphasized, not
invisible or removed from the DOM.

## THE COLOR-NOT-ONLY RULE (read this before building the confidence display)

**Confidence level and gate status must NEVER be encoded by color alone.**
This is a product requirement, not a style preference: this app's core
value is telling the user when it does NOT know something. A colorblind
user, or anyone viewing the page in greyscale, must receive that same
information — not a weaker version of it.

Every color-coded confidence/status/delta indicator must also carry:
- A text label (e.g., "High confidence", "Low confidence", "Gate: blocked").
- An icon or symbol (checkmark, warning triangle, question mark), OR a
  pattern/texture if it's a filled area in a chart (e.g., the dashed
  `--forecast-dash` stroke already gives forecast lines a non-color signal).

```html
<!-- WRONG: color alone -->
<div style="background: var(--anomaly-color)"></div>

<!-- RIGHT: color + label + icon -->
<div style="background: var(--anomaly-color)" role="img" aria-label="Anomaly detected">
  <span>Anomaly</span> <WarningIcon />
</div>
```

Applies to: confidence scores, forecast vs. actual distinction, anomaly
flags, LOCAL vs RELOCATION deltas (`--positive-color` / `--negative-color`
/ `--neutral-color`), and any pass/fail "gate" status shown anywhere in the
product.

## Forms: use `field.tsx`, not `form.tsx`

**There is no `form.tsx` in this project.** shadcn deprecated `form.tsx`;
the installed component set uses `field.tsx` instead. Import:

```typescript
import { Field } from '@/components/ui/field'
```

Do not add or reference `form.tsx` — it does not exist here and should not
be reintroduced.

## What was NOT found

See `MASTER.md` → "What was NOT found / NOT invented" for the full,
honest list: no dark-mode-specific values were returned by the skill for
any of these 18 tokens, and `--badge-padding` / `--forecast-dash` are not
exposed as Tailwind theme utilities because they're compound values.
Nothing beyond the verbatim skill output was added.

---

Regenerated for T-05 (redo). Raw search output: `design-system/raw/*.txt`.
