---
name: Cantrus
description: Gestão de obras para construtoras brasileiras; ink navy, concrete neutrals and one tijolo signal.
colors:
  primary: "oklch(0.32 0.07 258)"
  primary-hover: "oklch(0.26 0.065 258)"
  primary-bg: "oklch(0.945 0.008 255)"
  accent: "oklch(0.47 0.15 36)"
  accent-soft: "oklch(0.72 0.13 42)"
  accent-bg: "oklch(0.95 0.03 40)"
  success: "oklch(0.45 0.11 155)"
  success-bg: "oklch(0.95 0.035 155)"
  warning-text: "oklch(0.4 0.085 65)"
  warning-bg: "oklch(0.965 0.045 85)"
  danger: "oklch(0.5 0.17 28)"
  danger-text: "oklch(0.38 0.13 28)"
  danger-bg: "oklch(0.955 0.03 25)"
  sidebar-ink: "oklch(0.24 0.055 258)"
  neutral-900: "oklch(0.22 0.03 258)"
  neutral-800: "oklch(0.28 0.03 258)"
  neutral-700: "oklch(0.37 0.03 258)"
  neutral-600: "oklch(0.45 0.025 258)"
  neutral-500: "oklch(0.54 0.02 258)"
  neutral-400: "oklch(0.7 0.015 258)"
  neutral-300: "oklch(0.86 0.01 258)"
  neutral-200: "oklch(0.915 0.008 258)"
  neutral-100: "oklch(0.968 0.005 250)"
  surface: "oklch(0.995 0.002 250)"
  brand-brick: "oklch(0.44 0.13 34)"
  brand-paper: "oklch(0.972 0.004 250)"
  brand-cream: "oklch(0.97 0.012 60)"
typography:
  display:
    fontFamily: "Archivo, system-ui, -apple-system, 'Segoe UI', sans-serif"
    fontSize: "2rem"
    fontWeight: 800
    lineHeight: 1.05
    letterSpacing: "-0.015em"
    fontVariation: "'wdth' 75"
  figure:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "1.125rem"
    fontWeight: 860
    lineHeight: 1
    fontVariation: "'wdth' 75"
    fontFeature: "tnum"
  title:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 700
  body:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 500
    lineHeight: 1.5
    fontFeature: "tnum"
  label:
    fontFamily: "Archivo, system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
    letterSpacing: "0.01em"
rounded:
  sm: "4px"
  md: "6px"
  lg: "8px"
  pill: "999px"
spacing:
  "1": "8px"
  "2": "16px"
  "3": "24px"
  "4": "32px"
  "5": "40px"
  "6": "48px"
  "8": "64px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.neutral-800}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "40px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.primary}"
    rounded: "{rounded.md}"
  button-ghost-hover:
    backgroundColor: "{colors.primary-bg}"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
  badge:
    backgroundColor: "{colors.neutral-200}"
    textColor: "{colors.neutral-700}"
    rounded: "{rounded.pill}"
    padding: "2px 9px"
  badge-danger:
    backgroundColor: "{colors.danger-bg}"
    textColor: "{colors.danger-text}"
  filter-chip:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.neutral-800}"
    rounded: "{rounded.md}"
    padding: "8px 14px"
    height: "40px"
  filter-chip-on:
    backgroundColor: "{colors.primary-bg}"
    textColor: "{colors.neutral-800}"
  table-head:
    backgroundColor: "{colors.primary-bg}"
    textColor: "{colors.neutral-700}"
    typography: "{typography.label}"
    padding: "10px 16px"
  table-cell:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.neutral-900}"
    typography: "{typography.body}"
    padding: "12px 16px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.neutral-900}"
    rounded: "{rounded.md}"
    height: "42px"
---

# Design System: Cantrus

## Overview

**Creative North Star: "Tinta e Tijolo"**

Cantrus speaks in two registers that share one ink navy. The brand register (landing, login, client portal, public pages) is saturated: tijolo is the surface, condensed Archivo display type, long rhythm. The product register (everything after login) is contained: concrete neutrals tinted toward the ink hue, navy only where you can act, and tijolo only as a small signal. This file records the product register; `client/src/styles/brand.css` is the brand register's source, and both are rendered live at the unlisted `/design-system` page.

Density is a virtue in the product register. Tables run full, labels stay short, numbers set the layout and always use tabular figures. Lists say in words why each row needs attention instead of leaning on color or KPI tiles. Motion only marks state, 150 to 250 ms.

**Key Characteristics:**
- OKLCH everywhere; neutrals pulled toward the ink hue (258).
- Navy means "you can act on this"; headers, money and informative status stay neutral.
- Tijolo is reserved: the active nav icon, the avatar and mark, and obra progress.
- Flat surfaces separated by 1px lines; shadow only on floating layers.
- Archivo variable: normal width for UI, condensed (wdth 75) for page titles and headline figures.

## Colors

Contained palette: ink navy for action, concrete neutrals for everything else, tijolo as the one brand signal, and status hues that hold 4.5:1 or better on their own tint.

### Primary
- **Cantrus Ink Navy** (`primary`): primary buttons, links, current selection, focus rings, the "on" state of toggle chips. Never a table header, a money value or informative status.
- **Concrete** (`primary-bg`): sticky table header rows, ghost-button hover, selected chip fill, quiet chips.

### Secondary
- **Tijolo** (`accent`): the avatar, the mark, and obra progress (stage courses, progress fills). Never a button color in the app.
- **Tijolo Claro** (`accent-soft`): the icon of the active nav item and focus on the ink sidebar.
- **Tijolo Fundo** (`accent-bg`): the in-progress stage tint on the obra detail page.

### Neutral
- **Ink Sidebar** (`sidebar-ink`): the app sidebar ground; text on it is near-white with a dimmed 0.76-lightness secondary.
- **Neutral 900 to 100**: 900 for text and headings, 700 for column labels, 600 for secondary lines and counts, 300 for card and control borders, 200 for row dividers and neutral badges, 100 for the page ground and row hover.
- **Surface** (`surface`): cards, tables, inputs, chips.

### Status
- **Success / Warning / Danger** with matching `-bg` tints; text tones (`danger-text`, `warning-text`) for status words on light ground.

### Named Rules
**The Navy Acts Rule.** Navy appears only on what can be clicked, what is selected, and focus. Column headers are labels and stay neutral 700.

**The One Brick Rule.** Tijolo marks "you are here" (active nav icon, avatar) and obra progress. It is never a second CTA color.

**The Status Speaks Rule.** Status hue colors words, not areas: the reason text and the attention count carry red, amber or green; group headings and row backgrounds stay neutral. Status is never color alone; it always has its own text.

## Typography

**Display Font:** Archivo (with system-ui, -apple-system, Segoe UI)
**Body Font:** Archivo

**Character:** One variable family doing two jobs: normal width for working UI, condensed and heavy for page titles and the figures a user is meant to count.

### Hierarchy
- **Display** (800, 2rem / 1.75rem under 768px, line-height 1.05, -0.015em, wdth 75): page h1 in the app shell, enforced by the shell.
- **Figure** (860, 1.125rem, wdth 75, tabular): counts the page asks you to read first, such as attention-chip counts.
- **Title** (700, 1rem): card titles; group headings inside tables run 800 at 0.9375rem.
- **Body** (500, 0.9375rem, tabular): table cells, row names (700 when they are links), secondary lines at 0.8125rem in neutral 600.
- **Label** (700, 0.8125rem, 0.01em): column headers, select prefixes, sidebar group toggles.

### Named Rules
**The Tabular Rule.** Every product page sets `font-variant-numeric: tabular-nums`; R$ values and dates align.

**The Weight Carries Urgency Rule.** Attention reasons run 700 in their status hue; ordinary reasons drop to 500 in neutral 700, so weight and hue both fall when nothing is wrong.

## Layout

App shell: fixed 248px ink sidebar, content rail with `32px clamp(20px, 3vw, 40px) 48px` padding on a neutral-100 ground; operational pages use the full rail. 8px base grid (`spacing`), with 14px and 20px used between page head, filter strip, tool row and table.

Page head: h1 with a one-line count sentence beneath, primary action at the right, wrapping on narrow widths.

Breakpoints: 1100px (secondary visualizations such as stage courses collapse to their caption) and 767px (phone). On phone, content padding is 16px, horizontal chip strips scroll without a scrollbar and inert zero chips are hidden, tool rows become a two-column grid with search spanning, and dense tables collapse into cards. No horizontal page overflow at 390px.

## Elevation & Depth

Flat by default. Surfaces separate with 1px neutral lines and the concrete header tint, not shadow. Shadow exists only on layers that float (toasts, tooltips, dialogs).

### Shadow Vocabulary
- **Float** (`box-shadow: 0 12px 40px oklch(0.22 0.03 258 / 0.22)`): toasts and dialogs.
- **Tooltip** (`box-shadow: 0 4px 12px oklch(0.22 0.03 258 / 0.2)`): tooltip bubble.

### Named Rules
**The Line Not Shadow Rule.** If it does not float above the page, it gets a border, not a shadow. A selected control uses an inset 1px ring in its own color, which is a border, not elevation.

## Shapes

Small, firm corners: 4px for tooltips and inline controls, 6px for buttons, inputs and chips, 8px for cards, panels and tables (the sticky header's outer corners follow the panel's 8px). Pills (999px) only for badges and counts. The stage-course brick is a 14 x 9px rectangle with 2px corners.

## Components

### Buttons
- **Shape:** gently squared (6px), 40px tall, 32px for `sm`.
- **Primary:** ink navy with surface text, 700 weight at 0.875rem; hover deepens to `primary-hover`.
- **Secondary:** surface with neutral-300 border; hover darkens the border to neutral 500.
- **Ghost:** navy text, concrete fill on hover.
- **Focus:** 2px navy outline, 2px offset. Hover changes color, never filter or translate.
- **Create actions:** a drawn 16px plus (stroke 2.25, round caps, `PlusIcon`) followed by a verb label ("Nova obra"). Never a typed "+" glyph.

### Chips (toggle filters)
- **Style:** surface, neutral-300 border, 6px, 40px tall (44px on phone), label 700 at 0.875rem with a leading count in the Figure style. The count takes the status text hue of what it counts.
- **State:** `aria-pressed`; on = concrete fill, navy border plus inset 1px navy ring. A zero chip is disabled and its count goes neutral 600; on phone it is hidden. Chips are URL-backed filters, so state survives reload and sharing.

### Cards / Containers
- **Corner Style:** 8px.
- **Background:** surface on the neutral-100 page.
- **Shadow Strategy:** none (see Elevation).
- **Border:** 1px neutral 300; inner dividers neutral 200.
- **Internal Padding:** 14px 18px head, 16px 18px body.

### Inputs / Fields
- **Style:** surface, 1px neutral-300 border, 6px, 42px tall in filter rows; search carries a 18px stroked magnifier at 12px inset. Select controls carry a visible label prefix inside the same bordered box.
- **Focus:** 2px navy outline, 1px offset, border turns navy; on composite controls the outline sits on the wrapper (`:focus-within`).

### Navigation
- **Style:** ink sidebar, 0.9375rem 500 links in dimmed text; hover lifts to near-white on a 7% white wash. Current page: 11% white wash, 700 weight, and the icon in Tijolo Claro.

### Data Tables
- **Head:** sticky concrete row, neutral-700 labels, numbers right-aligned.
- **Groups:** a `th scope="rowgroup"` heading per group in neutral 900, 800 weight, with a neutral pill count; groups are ordered by what needs action, and closed records collapse behind a ghost "Mostrar".
- **Rows:** 12px 16px cells, neutral-200 dividers, neutral-100 hover. The record name is the link (keyboard and screen readers); the rest of the row is a mouse shortcut to it that ignores clicks on links, buttons and text selection.
- **Phone:** each row becomes a three-line card (name and client/code; reason; date and money), with the header hidden and inline labels where a value would be ambiguous.

### Stage Courses (signature)
One brick per stage, at most ten (past ten each brick stands for a share of the obra). Solid tijolo = feita, half tijolo fill with tijolo outline = em andamento, 1.5px dashed neutral-400 = projeto. A caption "N de M · x%" in neutral 600, 0.75rem 600, sits beneath; the bricks carry a `role="img"` label in words. Below 1100px only the caption remains; on phone the column is dropped from the card.

## Do's and Don'ts

### Do:
- **Do** keep navy to actions, links, selection and focus; label colors are neutral 700.
- **Do** spend tijolo only on the active nav icon, avatar and mark, and obra progress.
- **Do** put status hue on the reason words and the counts, with the reason written out ("Alvenaria venceu há 5 dias").
- **Do** use tabular figures on every product page and right-align money columns.
- **Do** lead create buttons with the drawn plus icon and a verb.
- **Do** make toggle filters real buttons with `aria-pressed`, a count, and URL-backed state.

### Don't:
- **Don't** use tijolo as a button or second CTA color in the app.
- **Don't** tint whole rows or group headings with status color.
- **Don't** type "+" or other glyphs as icons; draw them as SVG.
- **Don't** add shadows to cards, tables or chips; separate with lines.
- **Don't** let color carry status alone; every status has its text.
