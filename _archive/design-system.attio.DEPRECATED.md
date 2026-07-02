# Attio-Inspired CRM Dashboard Design System

Source Figma file: `Attio - CRM Landing Page - Mobile Responsive (Community)`  
Primary source page: `Design System`, node `72:1789`  
Target stack: Next.js 16.2.9, React 19.2.4, TypeScript 5, Tailwind CSS 4, Radix UI.

This document converts the Figma Design System into implementation rules for a CRM/dashboard product. The source file is a landing page design system, not a complete dashboard product. Therefore, the dashboard rules below preserve the visual language from Figma while adapting it to a data-heavy SaaS dashboard.

---

## 1. Design Principles

The interface should feel like a premium B2B SaaS product: clean, calm, precise, lightly dimensional and highly legible. Use white and near-white surfaces, restrained blue accents, thin borders, compact spacing and very limited shadow.

Core principles:

1. Prefer structure over decoration.
2. Use neutral surfaces and borders as the main visual system.
3. Use blue only for primary actions, focus states, active navigation, selected filters and positive emphasis.
4. Avoid heavy gradients, saturated backgrounds or excessive shadow in the dashboard shell.
5. Cards should be quiet: white surface, subtle border, rounded corners, small elevation only when needed.
6. Keep density professional: enough whitespace to feel premium, but compact enough for CRM data workflows.
7. All visual decisions should come from the tokens in `tokens.css`.

---

## 2. Color System

### 2.1 Brand Blue

Extracted from the Design System color section.

| Token | Hex | Usage |
|---|---:|---|
| Blue 600 | `#266DF0` | Primary buttons, active states, selected nav, focus ring |
| Blue 500 | `#538BF3` | Hover states, secondary emphasis |
| Blue 400 | `#79A5F6` | Soft icon accents, charts |
| Blue 300 | `#B3CCFA` | Soft backgrounds, chart fills |
| Blue 200 | `#D9E5FC` | Subtle selected rows, badges |
| Blue 100 | `#F5F8FE` | Very soft blue surface |

Use `Blue 600` as the main brand color for dashboard actions. Do not use stronger blues unless explicitly added to the token file.

### 2.2 Dark / Neutral Scale

Extracted from the Design System color section.

| Token | Hex | Usage |
|---|---:|---|
| Dark 600 / Heading | `#1D1E20` | Primary text, headings |
| Dark 500 | `#4B4F58` | Secondary text, icons |
| Dark 400 | `#9CA1AA` | Tertiary text, placeholders |
| Dark 300 | `#B2B6BD` | Disabled text, inactive icons |
| Dark 200 | `#D3D5D9` | Borders, dividers |
| Dark 100 | `#F4F5F6` | Muted surface |

### 2.3 Base Scale

Extracted from the Design System color section.

| Token | Hex | Usage |
|---|---:|---|
| Base 600 | `#1D1E20` | Main foreground |
| Base 500 | `#31373D` | Strong secondary foreground |
| Base 400 | `#555E67` | Body foreground |
| Base 300 | `#9098A0` | Muted foreground |
| Base 200 | `#EDEEF0` | Border / divider |
| Base 100 | `#F7F8FA` | Page background / muted surface |

The Figma metadata shows `Base 100` and `Base 200` very close together. For implementation, `Base 100` is normalized to a lighter application background so cards remain visible.

### 2.4 Semantic Colors

Semantic colors are derived from the source palette and normalized for dashboard usage.

| Token | Hex | Usage |
|---|---:|---|
| Background | `#F7F8FA` | App/page background |
| Surface | `#FFFFFF` | Cards, panels, popovers |
| Surface Muted | `#F4F5F6` | Secondary cards, empty states |
| Foreground | `#1D1E20` | Primary content |
| Muted Foreground | `#555E67` | Body text |
| Subtle Foreground | `#9098A0` | Metadata, descriptions |
| Border | `#EDEEF0` | Default border |
| Border Strong | `#D3D5D9` | Input borders, table dividers |
| Primary | `#266DF0` | Primary actions |
| Primary Hover | `#538BF3` | Primary hover |
| Primary Soft | `#F5F8FE` | Soft selected state |
| Focus Ring | `#79A5F6` | Keyboard focus |

---

## 3. Typography

### 3.1 Font Family

The Design System uses `Inter` for body text. Use Inter as the default application font.

Recommended implementation:

```css
--ds-font-sans: "Inter", ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
```

If the project has access to a separate Figma heading font, map it to `--ds-font-display`. Otherwise, use Inter for both display and UI.

### 3.2 Dashboard Typography Scale

The Figma file includes large marketing headings. For dashboards, use a restrained subset.

| Token | Size | Line Height | Letter Spacing | Weight | Usage |
|---|---:|---:|---:|---:|---|
| Display 2XL | 52px | 58px | -1.2px | 600/700 | Rare hero/dashboard intro |
| Display XL | 40px | 44px | -0.8px | 600/700 | Major page title |
| Heading LG | 32px | 38px | -0.5px | 600/700 | Page header mobile/desktop |
| Heading MD | 24px | 32px | -0.3px | 600 | Section title |
| Heading SM | 20px | 28px | -0.2px | 600 | Card title |
| Body XL | 22px | 32px | -0.3px | 400/500/600 | Large metric label |
| Body LG | 18px | 26px | -0.2px | 400/500/600 | Lead text |
| Body MD | 16px | 24px | -0.2px | 400/500/600 | Default paragraph |
| Body SM | 14px | 20px | -0.1px | 400/500/600 | Dashboard default UI text |
| Body XS | 12px | 18px | 0px | 400/500/600 | Metadata, badges, table helpers |
| Caption | 10px | 14px | 0.6px | 500/600 | Overline, labels |

### 3.3 Typography Rules

Use `Body SM` as the default dashboard UI size. Use `Body XS` for labels, helper text, timestamps and table metadata. Use `Heading SM` for card titles. Use `Heading LG` for page titles.

Avoid using the Figma landing page H1 scale inside the dashboard except on an onboarding/empty marketing screen.

---

## 4. Grid and Layout

### 4.1 Source Grid

Extracted from the Figma Design System grid section.

Desktop:

- Container width: `1140px`
- Columns: `12`
- Gap: `24px`
- Outer padding/margin: `94px`

Mobile:

- Reference width: `393px`
- Columns: `4`
- Gap: `24px`
- Outer padding: `24px`

### 4.2 Dashboard Adaptation

Dashboards need a wider working area than landing pages. Use the Figma grid logic, but adapt it for an app shell.

Desktop app shell:

- Sidebar width: `264px`
- Header height: `72px`
- Main padding: `24px`
- Content grid: `12 columns`
- Grid gap: `24px`
- Card padding: `20px` or `24px`

Tablet:

- Sidebar can collapse to `80px` icon rail.
- Main padding: `20px`.
- KPI cards: 2 columns.

Mobile:

- Sidebar becomes drawer.
- Header height: `64px`.
- Main padding: `16px` to `24px`.
- KPI cards: 1 column.
- Data tables become horizontally scrollable or card lists.

---

## 5. Spacing

Use a 4px spacing system.

| Token | Value | Usage |
|---|---:|---|
| 1 | 4px | Tight icon/text gap |
| 2 | 8px | Compact gap, badge padding |
| 3 | 12px | Input horizontal rhythm |
| 4 | 16px | Default component gap |
| 5 | 20px | Compact card padding |
| 6 | 24px | Main grid gap / card padding |
| 8 | 32px | Section gap |
| 10 | 40px | Large section gap |
| 12 | 48px | Major vertical rhythm |
| 16 | 64px | Page-level gap |

Rules:

- Default card padding: `24px` on desktop, `20px` on tablet, `16px` on mobile.
- Default grid gap: `24px` on desktop, `20px` on tablet, `16px` on mobile.
- Do not use arbitrary spacing values unless the component requires pixel alignment.

---

## 6. Radius

The Figma components use rounded forms with values around 8px, 16px, 22px and 26px.

| Token | Value | Usage |
|---|---:|---|
| Radius XS | 6px | Small tags, tiny controls |
| Radius SM | 8px | Buttons, inputs, tabs |
| Radius MD | 12px | Dropdowns, popovers |
| Radius LG | 16px | Cards, panels |
| Radius XL | 22px | Large cards, hero panels |
| Radius 2XL | 26px | Marketing-style feature panels |
| Radius Full | 999px | Pills, avatars, badges |

Dashboard default:

- Buttons: `8px`
- Inputs/selects: `8px`
- Cards: `16px`
- Dialogs: `16px` or `22px`
- Badges: `999px`

---

## 7. Borders and Shadows

Use borders as the primary separation method.

Default border:

```css
1px solid var(--ds-color-border)
```

Stronger border:

```css
1px solid var(--ds-color-border-strong)
```

Shadow rules:

- Cards should usually have no shadow or a very subtle one.
- Popovers, dropdowns and dialogs may use stronger elevation.
- Avoid large blurred shadows in dense dashboard sections.

Recommended shadows:

- `--ds-shadow-xs`: small UI elevation
- `--ds-shadow-sm`: card hover / dropdown base
- `--ds-shadow-md`: dialog / popover

---

## 8. Components

The Figma Design System includes Avatar, Button, Flag, Tab, Badge, Logo, Tag, Navigation/Navbar, Card, Indicator, Dropdown, Menu, List Menu, Menu Tab, Picture and Testimonial components. For the dashboard, implement the following component layer.

### 8.1 Button

Source variants:

- Large / Primary / Filled
- Large / Primary Blue / Filled
- Large / Primary Dark / Filled
- Large / Secondary Blue / Outline
- Large / Secondary Dark / Outline
- Medium / Primary / Filled
- Medium / Secondary / Outline
- Link
- Float Button

Dashboard implementation:

Variants:

- `primary`
- `secondary`
- `outline`
- `ghost`
- `link`
- `destructive` only if needed

Sizes:

- `sm`: 32px height
- `md`: 40px height
- `lg`: 48px height
- `icon`: 40px square
- `float`: 48px square

Rules:

- Use `Blue 600` for primary.
- Use `#FFFFFF` foreground on primary.
- Use `8px` radius.
- Use visible focus ring with `Blue 400`.
- Disable state uses `Dark 300` text and `Dark 100` background.

### 8.2 Card

Dashboard card rules:

- Background: `Surface`
- Border: `Border`
- Radius: `16px`
- Padding: `24px`
- Shadow: none by default
- Header area should have title, optional description, optional action.

Variants:

- `default`
- `muted`
- `interactive`
- `metric`
- `chart`

### 8.3 Badge

Source variants: `Dark` and `Light`.

Dashboard variants:

- `default`
- `blue`
- `neutral`
- `success`
- `warning`
- `danger`

Use neutral badges by default. Use blue badges for selected filters, plan labels, CRM stage emphasis or active segments.

### 8.4 Tabs

Source variants: default and badge tab.

Use Radix Tabs for implementation.

Rules:

- Tab height: `40px`
- Radius: `8px`
- Active background: `Surface`
- Active border: `Border`
- Active text: `Foreground`
- Inactive text: `Muted Foreground`
- Optional badge count: `Body XS`, pill background.

### 8.5 Select / Dropdown

Source dropdown reference width: around `345px`, height `58px`.

Use Radix Select.

Rules:

- Trigger height: `40px` for dashboard filters.
- Large marketing/form select can use `48px`.
- Radius: `8px`
- Border: `Border Strong`
- Content surface: `Surface`
- Popover shadow: `--ds-shadow-md`

### 8.6 Dialog

Use Radix Dialog.

Rules:

- Width: `min(640px, calc(100vw - 32px))`
- Radius: `16px`
- Padding: `24px`
- Overlay: `rgba(29, 30, 32, 0.40)`
- Header title: `Heading SM` or `Heading MD`

### 8.7 Tooltip

Use Radix Tooltip.

Rules:

- Background: `Base 600`
- Text: white
- Radius: `8px`
- Font: `Body XS`
- Padding: `8px 10px`

### 8.8 Sidebar Navigation

The Figma source includes desktop and mobile navbar components. Adapt it to a dashboard sidebar.

Desktop:

- Width: `264px`
- Background: `Surface`
- Border-right: `Border`
- Padding: `16px`
- Logo block height: `56px`
- Nav item height: `40px`
- Nav item radius: `8px`
- Active item background: `Blue 100`
- Active item text/icon: `Blue 600`

Collapsed/tablet:

- Width: `80px`
- Icon-only navigation
- Tooltip labels on hover/focus

Mobile:

- Navigation opens as Radix Dialog drawer.

### 8.9 Header

Dashboard header:

- Height: `72px`
- Background: `Surface`
- Border-bottom: `Border`
- Left area: page title / breadcrumb
- Center or left: search input
- Right area: actions, notifications, avatar

### 8.10 Data Table

Dashboard-specific component inferred from CRM use case.

Rules:

- Header font: `Body XS`, uppercase optional, muted foreground.
- Row font: `Body SM`.
- Row height: `56px` minimum.
- Border-bottom: `Border`.
- Hover: `Base 100` or `Blue 100` at low intensity.
- Selected: `Blue 100`.
- Use horizontal scroll on mobile.

### 8.11 Metric Card

Rules:

- Title: `Body XS`, muted.
- Value: `Heading MD` or `Heading LG` depending importance.
- Delta: small badge with trend icon.
- Use blue only for active/positive emphasis.

### 8.12 Chart Card

Rules:

- Use card shell.
- Header includes title, metric, timeframe select.
- Use neutral grid lines.
- Use `Blue 600`, `Blue 400`, `Blue 300` as chart sequence.
- Avoid excessive chart colors.

---

## 9. Icons

The Figma file includes outline icons: arrow-right, arrow-down, arrow-tr, cancel, menu, grid, shiny, chart, copy, box and social/brand icons.

Dashboard icon rules:

- Default size: `20px`
- Small size: `16px`
- Feature/empty state size: `24px` or `32px`
- Stroke width: visually similar to 1.5px or 2px
- Default color: `Dark 500`
- Active color: `Blue 600`

Use a consistent icon package such as Lucide or Radix icons. Do not mix icon styles.

---

## 10. Motion and Interaction

Use restrained motion:

- Duration: `150ms` for hover/focus.
- Duration: `200ms` for dropdown/dialog open.
- Easing: `cubic-bezier(0.16, 1, 0.3, 1)` for overlays.
- Avoid bouncy transitions.

Hover rules:

- Buttons: color change.
- Cards: optional border-strong or very subtle shadow.
- Table rows: muted background.
- Nav items: muted background.

Focus rules:

- Use visible focus ring.
- Do not remove outlines unless replaced with accessible focus style.

---

## 11. Accessibility

Required:

- Minimum body text contrast should meet WCAG AA.
- All interactive elements must have visible focus states.
- Dialog, Select, Tooltip and Tabs should use Radix primitives for accessibility.
- Tables should use semantic table markup where possible.
- Icon-only buttons need `aria-label`.
- Color cannot be the only indicator of state.

---

## 12. Implementation Rules for Codex

When implementing the dashboard, Codex must follow these rules:

1. Read `docs/design-system.md`, `docs/dashboard-spec.md` and `src/styles/tokens.css` before editing UI.
2. Do not invent colors, shadows, border radii, font sizes or spacing outside `tokens.css`.
3. Use Tailwind CSS 4 theme variables from `tokens.css`.
4. Use Radix UI for Dialog, Select, Separator, Tabs and Tooltip.
5. Use reusable components in `src/components/ui`.
6. Use dashboard-specific composed components in `src/components/dashboard`.
7. Keep data/mock helpers in `src/lib` or `src/features/dashboard`.
8. Avoid inline styles except for dynamic chart dimensions or CSS variables.
9. Maintain TypeScript types for component props and dashboard data structures.
10. Run lint, typecheck and build after implementation.
