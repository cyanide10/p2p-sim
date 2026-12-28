# Visual design, readability and accessibility standards for the p2p-sim dashboard

Method note: all contrast ratios below were computed locally with the WCAG 2.x relative-luminance formula ([WCAG 2.2 definition of relative luminance / contrast ratio](https://www.w3.org/TR/WCAG22/#dfn-contrast-ratio)) from the hex values in `web/src/style.css` (light `:root` lines 139-164, dark `@media (prefers-color-scheme: dark)` lines 168-197, SOC tokens lines 926-936). Font-size counts come from grepping `font-size: var(--length-N)` in the same file. Project files were not modified.

## 1. Minimum font sizes, type scale, line length, tabular numerals

### Takeaway
Current design systems all put their smallest text at 12px (Carbon, Atlassian) or 16px (GOV.UK), with 14px as the default body/component size. p2p-sim uses sizes below 12px for most of its labels: 7-11px is used 159 times, against 33 uses of 12px. The redesign should adopt a 12 / 14 / 16 / 20 / 28 / 36 scale with a hard 12px floor, and use the `--type-*` tokens that are already defined but unused.

### Cited Findings
- IBM Carbon productive type set: label-01, helper-text-01, code-01 and legal-01 are 12px/16px with 0.32px tracking. body-compact-01 is 14px/18px, body-01 is 14px/20px, and heading-compact-01/heading-01 are 14px at weight 600. Headings step 20/28, 28/36, 32/40 and 42/50. 12px is the smallest size, and label-01 "should not be used for body copy." The productive set uses fixed (non-fluid) headings, which suit dense product UIs. — [Carbon type sets](https://carbondesignsystem.com/elements/typography/type-sets/)
- Carbon does not give tabular-numeral guidance on that page. Mono tokens (IBM Plex Mono) are for code only. — [Carbon type sets](https://carbondesignsystem.com/elements/typography/type-sets/)
- Atlassian: Body L is 16/24 ("default size for long-form content"), Body M is 14/20 ("default size in components or where space is limited"), and Body S is 12/16 ("should be used sparingly"). The heading scale is 32/28/24/20/16/14/12. A bold "Metric" style at 28, 24 or 16px emphasises numbers. Tokens are in rem, so they scale with user settings. — [Atlassian typography](https://atlassian.design/foundations/typography)
- GOV.UK type scale: body 19px/25px, smallest 16px (`govuk-body-s`), headings 24, 36 and 48. Line heights are multiples of 5px for vertical rhythm. v6 increased small-screen sizes "improving legibility and accessibility." — [GOV.UK type scale](https://design-system.service.gov.uk/styles/type-scale/)
- Datawrapper's readable chart-text baseline: "sans-serif, regular, sentence case ... >12px, (almost) black text". It suggests a 12px grey level and a 14px black level, with "only two levels of hierarchy that are clearly different from each other". Do not shrink text to make it fit; move it into tooltips instead. — [Datawrapper: text in data visualizations](https://www.datawrapper.de/blog/text-in-data-visualizations)
- Line length: WCAG 1.4.8 (AAA) asks that users can get text "no more than 80 characters or glyphs" wide, with line spacing of at least 1.5. Rationale: long lines make it hard for people with reading or vision disabilities "to keep their place." — [Understanding 1.4.8 Visual Presentation](https://www.w3.org/WAI/WCAG22/Understanding/visual-presentation.html)
- Material Design 3 type tokens: the page could not be fetched (JS-rendered). No values recorded. — [M3 type scale tokens](https://m3.material.io/styles/typography/type-scale-tokens)

### Current state of p2p-sim (from style.css)
- Font-size usage counts: 7px ×2, 8px ×25, 9px ×26, 10px ×49, 11px ×57, 12px ×33, 13px ×15, 14px ×2, 15px ×4, 16px ×4, 17px ×4, 18px ×3, 19px ×2. Headings: 20/22/27/30/31/32/36.
- The 8px and 7px sizes are concentrated on the Attack/SOC page: `.panel-title--soc h2` (8px uppercase), `.attack-inspector dt` (7px uppercase), `.attack-chart-axis` (8px), `.stat-strip--soc dt`, map labels and legend.
- Elsewhere, 9-10px is used for sidebar captions, `.eyebrow`, `.topbar-right`, `.version-tag`, `.field-help`, `.submit-note`, `.aside-label`, stat `dt`s and `.disclosure-toggle`.
- `--type-xs: 10px; --type-sm: 12px; --type-md: 14px; --type-lg: 18px` and `--space-1..6` (4/8/12/16/24/32) are defined, but `var(--type-*)` and `var(--space-*)` are used 0 times. All sizes go through the ~100 `--length-N` px aliases, so the "tokens" are not a scale.
- All sizes are in px. Atlassian uses rem so user font settings apply.
- `font-variant-numeric: tabular-nums` is already applied to chart axes, tables, stat tiles, timers and peer counts. This is good and should become a default for every numeric `dd`/`td`/axis.

### Inferences
- Recommended scale: 12 (caption/label/axis, floor), 14 (body, table cells, control text), 16 (emphasised value / small heading), 20 (section heading), 28 (page h1 / KPI number), 36 (hero only). This matches Carbon and Atlassian almost exactly. Express it in rem (0.75 / 0.875 / 1 / 1.25 / 1.75 / 2.25).
- Because examiners watch on a projector, raising the floor to 13-14px for anything a viewer must read during a demo (stat labels, axis ticks, legends) is safer than 12px. This is an inference; no sourced projector standard was found.
- Replace the `--length-N` aliases for font sizes with ~6 named `--type-*` tokens, and for spacing with the existing `--space-*` 4px-based scale.
- Cap prose blocks (`.lede`, `.attack-brief`, `.field-help`) at roughly 65-80ch (`max-width: 70ch`).
- Uppercase with letter-spacing at 8px is the least legible combination in the app. If uppercase eyebrows are kept, use them at 12px or larger with about 0.04em tracking. Otherwise switch to sentence case, as Datawrapper recommends.

### Gaps
- No authoritative source found for minimum sizes specific to projected presentations. WCAG has no minimum font size criterion.
- Material 3 values could not be retrieved.
- No design-system source was fetched that explicitly mandates tabular numerals. The recommendation rests on common practice and on the app's existing use.

## 2. WCAG 2.2 contrast requirements and the app's actual ratios

### Takeaway
Text needs 4.5:1, or 3:1 for text that is at least 24px regular or 18.66px bold. UI component boundaries, focus indicators and meaningful chart marks need 3:1. Thresholds are not rounded. Light-mode `--muted` (#75817c) fails body-text contrast on both backgrounds, and the SOC `--soc-dim` text fails. `--line` borders are far below 3:1 in every theme, and the orange focus ring fails 3:1 in light mode. Dark-mode text tokens all pass.

### Cited Findings
- 1.4.3 (AA): text needs 4.5:1, large text 3:1. Large means 18pt (≈24px) or 14pt bold (≈18.66px). "The computed values should not be rounded (e.g., 4.499:1 would not meet the 4.5:1 threshold)." Exceptions are inactive components, pure decoration and logotypes, but author-chosen low contrast on a logo is not exempt. 1.4.6 (AAA) is 7:1. — [Understanding 1.4.3](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)
- 1.4.11 (AA) non-text contrast: UI components, meaning the visual information needed to identify a control and its states, and graphical objects needed to understand content must reach 3:1 against adjacent colours, unrounded. A control needs no boundary if its text or icon identifies it. For line charts, "the lines need 3:1 against their background" but need not contrast with each other when they rarely overlap. Text inside graphics falls under 1.4.3. Heat maps can be exempt as essential. Hover styling is exempt. Disabled controls are exempt. — [Understanding 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
- Focus: 2.4.7 (AA) requires a visible focus indicator. 1.4.11 says a focus indicator "must have sufficient contrast against the adjacent background." 2.4.13 Focus Appearance (AAA) requires an indicator at least as large as a 2px perimeter with 3:1 between focused and unfocused pixels. — [Understanding 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html); [Understanding 2.4.13](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html)

### Computed ratios (this project)
Light theme (`--paper` #fbfcf9, `--canvas` #f2f4ef):

| Token | on paper | on canvas | Verdict |
|---|---|---|---|
| `--ink` #1b2825 | 14.81 | 13.77 | pass AAA |
| `--muted` #75817c | **3.93** | **3.66** | **fails 4.5 for normal text.** Passes only as large text (≥24px), but it is used at 8-13px |
| `--forest` #146b53 | 6.26 | 5.82 | pass AA |
| `--coral` #c54b3d | 4.59 | 4.26 | AA on paper only; **fails on canvas** |
| `--amber` #9a6413 | 4.85 | 4.51 | AA, marginal on canvas |
| `--sky` #2f6f9f | 5.24 | 4.87 | pass AA |
| `--critical` #c0392b | 5.28 | 4.91 | pass AA |
| `--line` #dfe5df | **1.24** | **1.16** | **fails 3:1** where the border is the only cue marking a control (selects, number inputs, `.disclosure-toggle`, `.usage-scope`, `.version-tag`) |
| `--flow-other` #8a918d | 3.13 | 2.91 | text fails. As a graphic it passes on paper but not on canvas |
| focus ring #e58a53 | **2.52** | **2.34** | **fails 3:1** (focus indicator) |
| amber on `--amber-soft` | 4.44 | n/a | **fails 4.5** (`.inline-warning`, `.retry-strip` text at 11px) |
| coral on `--coral-soft` | 4.03 | n/a | **fails 4.5** (error notices) |
| forest on `--forest-soft` | 5.55 | n/a | pass |
| white on #146b53 (primary button) | 6.45 | n/a | pass |

Dark theme (`--paper` #192522, `--canvas` #111b19):

| Token | on paper | on canvas | Verdict |
|---|---|---|---|
| `--ink` #e8efeb | 13.53 | 15.05 | pass |
| `--muted` #a1ada7 | 6.81 | 7.58 | pass AA (AAA on canvas) |
| forest / coral / amber / sky / critical | 7.60 / 6.66 / 8.49 / 7.90 / 5.41 | all higher on canvas | pass AA |
| `--line` #32413b | **1.47** | **1.64** | **fails 3:1** where it is the only control boundary |
| focus ring #e58a53 | 6.09 | 6.77 | pass |
| status text on soft fills | amber 6.23, forest 5.76, coral 5.47 | n/a | pass |

SOC/Attack theme (`--soc-bg` #06110d, `--soc-panel` #081610):

| Token | on bg | on panel | Verdict |
|---|---|---|---|
| `--soc-text` #d9efe5 | 15.93 | 15.39 | pass |
| `--soc-muted` #6f9585 | 5.77 | 5.57 | pass AA |
| `--soc-dim` #557a6a | **4.00** | **3.87** | **fails 4.5.** Used for most SOC section titles, dt labels and axis ticks at 7-9px |
| `--soc-line` #17352a / `--soc-line-bright` #24503d | 1.44 / 2.09 | 1.39 / 2.02 | fail 3:1 as boundaries |
| good / warn / bad / info | 10.54 / 10.89 / 6.34 / 11.31 | ≥6.1 | pass |
| hard-coded `.attack-node-units`, map legend #5e8272 | **4.49** | n/a | **fails by 0.01** (no rounding) |
| hard-coded `.attack-region` #3f6557 | **2.94** | n/a | **fails 4.5** for text |

Candidate replacements (computed):
- Light `--muted`: #616d68 gives 5.24 on paper and 4.87 on canvas. #5f6b66 gives 5.39 and 5.01. Either passes AA on both backgrounds and keeps the hue.
- SOC dim text: #8b9c92 gives 6.65 on bg and 6.42 on panel.
- A separate `--line-strong` for control borders: light #7f8c86 gives 3.40 on paper and 3.16 on canvas. Dark #6b7c74 gives 3.58 and 3.98. Keep `--line` for decorative dividers, which 1.4.11 does not cover.
- Focus ring: use `--ink` or `--forest` in light mode (6.26 on paper) and keep #e58a53 only in dark, or use a two-tone ring (outline plus contrasting offset shadow).

### Inferences
- The single highest-impact fix is darkening light-mode `--muted` and SOC `--soc-dim`. Together they colour most of the app's labels.
- A projector washes out contrast, so text that sits at 3.7-4.0:1 on a monitor will look worse in a demo. AA (4.5:1) should be treated as a floor rather than a target for anything projected. This is an inference; no source quantifies projector loss.

### Gaps
- Chart-mark colours drawn in canvas or SVG via JS (NetworkPlayer, TrafficPage) were not audited. Only CSS tokens were checked.
- APCA (the proposed WCAG 3 contrast method) was not researched. WCAG 2.2 remains the normative standard.

## 3. Colour use: semantic status colours, colour-blind-safe chart palettes, not relying on colour

### Takeaway
Keep a small, fixed set of semantic status hues (good/warn/bad/info/running), always paired with a text label or icon (WCAG 1.4.1). Pick chart categorical palettes that differ in lightness as well as hue, and check every mark against 3:1. The current light `--flow-*` palette has four of eight colours below 3:1 on paper.

### Cited Findings
- 1.4.1 (Level A): "Color is not used as the only visual means of conveying information." A lightness difference of 3:1 or more can count as the extra cue. But if a user must perceive a specific hue, such as green for valid and red for invalid, "an additional visual indicator will be required regardless of the contrast ratio." F13 is the failure of a chart that conveys information only by colour. Techniques: text labels (G205/G14), icons (G182), patterns (G111). — [Understanding 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)
- Carbon status semantics: red for danger/error, orange for serious warning, yellow for regular warning, green for normal/success. The categorical palette has 14 colours applied strictly in sequence to maximise contrast between neighbours. In light themes, the darkest sequential shade marks the largest values, and dark themes reverse this. — [Carbon data-viz color palettes](https://carbondesignsystem.com/data-visualization/color-palettes/)
- Datawrapper: choose 3-10 categorical colours. "Gray is the most important color in data visualization" for context and de-emphasis. Test with a colour-blind simulator. Colour-blindness affects "~8% of men and 0.5% of women". Colours should ideally survive black-and-white printing, which means distinct lightness. Blue/red works for positive/negative and avoids red-green confusion. — [Datawrapper: colors for data vis style guides](https://www.datawrapper.de/blog/colors-for-data-vis-style-guides)
- Okabe–Ito palette (8 colours): #E69F00 orange, #56B4E9 sky blue, #009E73 bluish green, #F0E442 yellow, #0072B2 blue, #D55E00 vermillion, #CC79A7 reddish purple, #000000 black. It was popularised by Bang Wong (Nature Methods, 2011). — [Okabe-Ito hex reference (NYU Siegal lab)](https://siegal.bio.nyu.edu/color-palette/); [ggokabeito CRAN manual](https://anorien.csc.warwick.ac.uk/CRAN/web/packages/ggokabeito/ggokabeito.pdf)
- NN/g: colour is a preattentive attribute best used to flag outliers ("a red dot will easily stand out"). Position and length are the attributes that map naturally to quantity. — [NN/g: dashboards and preattentive processing](https://www.nngroup.com/articles/dashboards-preattentive/) (search snippet only; full text not retrieved)

### Computed palette checks (this project)
- Light `--flow-0..7` on paper: 4.29, 3.11, **2.73, 2.10, 2.61**, 4.80, 8.31, 3.84. Flow-2 green, flow-3 yellow-orange and flow-4 pink fail 3:1 as line or dot marks.
- Dark `--flow-*` on dark paper: 4.34, 4.07, 4.64, 5.15, 4.01, 3.20, 5.05, 4.89. All pass 3:1.
- Light `--peer-0..5`: 6.26, 5.24, 4.96, 3.66, 3.70, 5.47. All pass 3:1. Dark peers are 6.9-8.6.
- Raw Okabe–Ito on light paper: 2.19, 2.24, 3.32, **1.28**, 5.04, 3.76, 2.97, 20.39. Five of eight fail 3:1 on a near-white background. On dark paper: 7.02, 6.85, 4.62, 11.95, **3.05**, 4.09, 5.16, **1.33**. Okabe–Ito therefore cannot be used verbatim on a light background for thin lines. Use darkened variants, or drop yellow and sky blue in light mode, and keep its hue ordering for CVD safety.
- The app already has good practice to keep. `--load-low`/`--load-high` is a neutral sequential ramp, a comment in the CSS says it is there "so hue stays reserved for flows", and `--flow-other` grey is used for "other."
- Status colours (`--tone-good/warn/bad` mapped to forest/amber/coral) match Carbon's semantics. The SOC page has separate `--soc-good/warn/bad/info`. "Running" has no dedicated token; sky/info is the natural choice.

### Inferences
- Define one semantic set (success, warning, danger, info/running, neutral), each with text, fill and soft-background variants, and use it in all themes, the SOC page included. Status badges (`.state-badge`, `.attack-severity`, `.net-event-badge`, `.health-label`) should always carry a word or icon. Most already do; verify the health dots and the attack map node colours.
- Light-mode flow colours 2, 3 and 4 should be darkened, or drawn at a thicker stroke with an outline, to reach 3:1.

### Gaps
- No CVD simulation of the app's palettes was run. The checks above cover luminance contrast only.
- Carbon's data-viz page did not state the 3:1 rule or the "not colour alone" rule. Those come from WCAG.

## 4. Layout density, hierarchy, spacing, page templates, and the distinct SOC theme

### Takeaway
Few hard standards exist here. The sourced guidance amounts to: limit text hierarchy to about two clearly different levels per component; use position and length for the key quantities; use a single spacing scale, which the app has defined (`--space-1..6`) but never uses; and reuse existing type styles instead of inventing new ones. The dark SOC page contradicts the app's own tokens: it uses separate colours, 7-8px uppercase labels and its own title style. That costs consistency and legibility unless it is turned into a proper theme variant built on the same scale.

### Cited Findings
- GOV.UK: "always start by using the existing typography styles". If a new style is needed, "align it with one of the points on the type scale". Line heights use a consistent 5px rhythm. — [GOV.UK type scale](https://design-system.service.gov.uk/styles/type-scale/)
- Datawrapper: reserve the "biggest and boldest text with the highest contrast" for the most important information. "Small, thin, and gray text should be reserved for less important information". Use two clearly different hierarchy levels and left-align text. — [Datawrapper: text in data visualizations](https://www.datawrapper.de/blog/text-in-data-visualizations)
- NN/g: dashboards should lean on preattentive attributes so the overview is understood at a glance. 2D position and length are best for quantities. — [NN/g dashboards-preattentive](https://www.nngroup.com/articles/dashboards-preattentive/) (snippet)
- Tableau eye-tracking research: high-contrast elements spread around a dashboard pull attention, but attracting attention did not always help understanding. — [Tableau: how do people read dashboards](https://www.tableau.com/blog/research-how-do-people-read-dashboards) (search summary only)
- Carbon: the productive type set has fixed headings "for dense product pages with containers". Fluid (expressive) type should not be used inside containers. — [Carbon type sets](https://carbondesignsystem.com/elements/typography/type-sets/)
- Carbon: dark themes invert sequential ramps (lightest = largest). A dark variant therefore needs its own validated token values, not ad hoc colours. — [Carbon data-viz color palettes](https://carbondesignsystem.com/data-visualization/color-palettes/)

### Inferences
- Recommended page template: page header (h1 28px, one-line lede at 14px muted, one primary action on the right), then a KPI strip (12px label above a 20-28px tabular number), then the primary visual, then secondary panels and tables. Use one filled primary button per view, with others as secondary/ghost. The app already uses a single `.primary-button` style; keep it to one per page.
- Use cards only where content is a separable unit. Prefer whitespace (24-32px) and a single hairline between sections over nested bordered panels.
- SOC theme: keep the dark "control room" look if it serves the demo story, but derive it from the global tokens. Map `--soc-*` onto the same semantic roles (text, text-secondary ≥4.5:1, line-strong ≥3:1, good/warn/bad/info). Use the same 12px floor and sentence-case section titles. Drop the 8px uppercase section bars, because they currently fail both size norms and contrast (`--soc-dim` 4.00). An alternative is to apply the global dark theme to the Attack page so the app has two themes (light/dark) rather than three.

### Gaps
- No primary NN/g or design-system article was retrieved on "one primary action per view", card overuse, or when a distinct sub-theme helps or hurts. These recommendations are inference, not sourced. A follow-up could fetch NN/g "dashboards" and "cards" articles and the Carbon/Material button-emphasis guidance.

## 5. Target size, focus visibility, keyboard use, reduced motion

### Takeaway
WCAG 2.2 AA requires pointer targets of at least 24×24 CSS px, or enough spacing. Aim for 44×44 on primary controls. Focus indicators must be visible and reach 3:1. Auto-playing or auto-updating canvases need a pause control (2.2.2, Level A), and should honour `prefers-reduced-motion` in JavaScript, not only in CSS.

### Cited Findings
- 2.5.8 Target Size (Minimum, AA): targets at least 24×24 CSS px, except when: a 24px-diameter circle centred on each undersized target does not intersect another target or circle (spacing); the target is inline in text; an equivalent control exists; the target is a user-agent control; or the presentation is essential, as with dense map pins. 2.5.5 (AAA) is 44×44, which is recommended for important controls. — [Understanding 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)
- 2.4.7 requires a visible focus indicator. 2.4.13 (AAA) asks for at least a 2px-perimeter area with 3:1 change. Browser-default focus styles are exempt from contrast if unmodified, but author styles are not. — [Understanding 2.4.13](https://www.w3.org/WAI/WCAG22/Understanding/focus-appearance.html); [Understanding 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
- 2.2.2 Pause, Stop, Hide (Level A): moving content that starts automatically, lasts more than 5s and runs alongside other content needs pause/stop/hide. Auto-updating content needs pause, stop or an update-frequency control, and "there is no five second exception for auto-updating". Pausing must not depend on focus. Real-time streams need not buffer data generated during a pause. — [Understanding 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)
- `prefers-reduced-motion: reduce` signals a user preference to remove, reduce or replace motion. "Scaling or panning large objects can be vestibular motion triggers." It has been Baseline widely available since January 2020. In JS, use `window.matchMedia('(prefers-reduced-motion: reduce)')` and listen for `change`. — [MDN prefers-reduced-motion](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)

### Current state of p2p-sim
- Focus: a global `:focus-visible` rule uses a 3px #e58a53 outline. That passes in dark (6.09) and fails in light (2.52 on paper). `.net-canvas` and `.net-row-toggle` use a 2px `--forest` outline (passes). `.attack-node:focus-visible` removes the outline and uses a cyan drop-shadow glow, whose contrast against the dark map is not a solid perimeter. Verify it, or add a ring.
- Reduced motion: the CSS rule at line 879 neutralises CSS animations and transitions only. `NetworkPlayer.tsx` and `TrafficPage.tsx` animate with `requestAnimationFrame`, and neither checks `prefers-reduced-motion` (grep found no use of `matchMedia` for it). `.attack-scenario:hover` uses a `transform` transition.
- Target sizes: buttons and nav are mostly 34-45px tall (`.net-btn`/`.player-btn` 34, selects 36-39, nav 42-45, `.primary-button` 42), which passes 24px. Likely small targets to check: `.disclosure-toggle` (10px text plus 5px padding ≈ 24px tall, borderline); `.retry-strip button` (≈ 24px); `.toggle-row input` checkbox at 16×16 (passes only if the label is the clickable target, or via spacing); range inputs at 18px tall; legend swatches if clickable; attack map nodes (may qualify for the "essential" dense-map exception, but need a keyboard or list equivalent).

### Inferences
- Give every animated canvas a visible Play/Pause control. Some already have player controls. When `prefers-reduced-motion` is set, start paused or step without tweening.
- Make `min-height: 2.75rem` (44px) the default for buttons and selects, and 24px the hard minimum for icon or inline buttons.

### Gaps
- Live keyboard navigation and the actual rendered target sizes were not tested in a browser. The measurements above are read from CSS.
- 2.4.11 Focus Not Obscured (Minimum) was not retrieved. It matters for the fixed bottom nav on mobile (`.sidebar` is `position: fixed` at ≤650px), which could cover focused elements.

## 6. Chart readability (axes, direct labels, uncertainty)

### Takeaway
Label lines directly instead of using legends where space allows. Put units in axis labels and tooltips. Never rotate tick labels. Keep tick text at 12px or larger with at least 4.5:1 contrast. Every CI or whisker plot must state what the whisker means (e.g. "95% CI over N seeds"), and should not invite readers to judge significance from overlap.

### Cited Findings
- "Remove the color key and directly label your categories." Datawrapper does this by default for line charts on desktop, and moves the key to the top on mobile. — [Datawrapper: text in data visualizations](https://www.datawrapper.de/blog/text-in-data-visualizations); [Datawrapper line chart docs](https://www.datawrapper.de/docs/how-to-create-a-line-chart)
- Direct labels collide when many lines sit close together. Label only selected lines in that case. — [Datawrapper: improved line chart editing](https://www.datawrapper.de/blog/improved-line-chart-editing); [Datawrapper Academy](https://www.datawrapper.de/academy/how-to-create-your-first-line-chart)
- Put units "in axis labels, tooltips, and annotations". Prefer 20k/20m to "in millions". "Instead of rotating axis labels, find another place inside your chart for them". Titles should give "the main statement first". Avoid unnecessary precision. Put a background-coloured outline on text over marks. — [Datawrapper: text in data visualizations](https://www.datawrapper.de/blog/text-in-data-visualizations)
- Text inside charts must meet 1.4.3 (4.5:1). Data lines must reach 3:1 against the background. — [Understanding 1.4.11](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html)
- Uncertainty: "you must specify what quantity and/or confidence level the error bars represent". Readers make "deterministic construal errors", treating bars as min/max or hard limits. Judging significance by whether bars overlap is "not reliable and should be avoided". Show the CI of the difference instead. Graded error bars (several CI levels) add information but also "visual noise". Caps are optional and add noise when there are many bars. — [Wilke, Fundamentals of Data Visualization, ch. 16](https://clauswilke.com/dataviz/visualizing-uncertainty.html)

### Current state of p2p-sim
- `.chart-axes text` uses 13px `--muted` plus tabular-nums. Size is fine, but light `--muted` is 3.93:1, which fails for text.
- Attack charts: `.attack-chart-axis` is 8px `--soc-dim` (4.00:1). It fails on both size and contrast. The attack chart hover tooltip text is 9px.
- `.chart-frame-legend` is a separate legend. Direct end-of-line labels would serve projector viewers better.

### Inferences
- For the dot-whisker CI plots, add a subtitle or axis note such as "dot = mean, whisker = 95% CI across N runs". When comparing configurations, consider plotting the difference with its CI.
- Use a minimum chart text of 12px (13-14px for projector), `--ink` for direct labels and `--muted` (fixed to ≥4.5:1) for ticks. Gridlines can stay low-contrast because they are decorative, but data lines must reach 3:1.

### Gaps
- Observable Plot and IBM Carbon Charts accessibility pages were not fetched. Any specific numeric guidance they give (e.g. minimum stroke widths) is not captured here.
