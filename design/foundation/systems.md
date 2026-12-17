# CRAFT — Typography, Spacing, Surfaces, Motion & Accessibility

## Typography (`primitiveTypography`)
- **Display**: `Bricolage Grotesque` (weights 500, 600, 700) — expressive grotesk for display headlines (`clamp(2.25rem, 4.2vw, 3.5rem)`) and headings H1–H4 (`32px / 24px / 18px / 15px`).
- **Body**: `DM Sans` (weights 400, 500, 600) — clean long-form reading (`16px` body large, `14px` regular, `13px` small, `12px` caption, `65–75ch` reading measure).
- **Metadata & Telemetry**: `IBM Plex Mono` (`font-variant-numeric: tabular-nums`) — `11px` technical labels, timestamps, counts, and token specs.

## Spacing & Density (`primitiveSpacing`, `densityProfiles`)
- **Base unit**: `4px` (`0, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80`).
- **Compact**: `12px` panel padding, `32px` control height (navigation rails, inspectors, data lists).
- **Comfortable (Default)**: `20px` panel padding, `38px` control height (primary workspace).
- **Spacious**: `32px` panel padding, `44px` control height (long-form knowledge & editorial views).

## Surfaces, Geometry & Iconography
- **Radii**: `none (0px)`, `subtle (2px)`, `control (3px)`, `panel (4px)`, `overlay (6px)`, `full (9999px — avatars/live dots only)`.
- **Borders**: 1px hairline (`--border-default`), 1px emphasis (`--border-strong`), 2px keyboard focus ring (`--border-focus` with `2px` offset).
- **Elevation**: Single-elevation flat surfaces separated by 1px borders and subtle surface stepping; drop shadows reserved for floating overlays/dialogs (`--elevation-overlay`).
- **Iconography**: `lucide-react` line icons at `14px / 16px / 20px / 24px` with consistent `1.75` stroke weight. Zero emoji UI icons.

## Motion (`primitiveMotion`)
- **Micro**: `120ms` (button/hover press)
- **Standard**: `160ms` (inputs, tab switches, border focus)
- **Panel**: `220ms` (drawers, side inspectors)
- **Contextual**: `280ms` (modals, theme/view transitions)
- **Curves**: `cubic-bezier(0.16, 1, 0.3, 1)` standard; `prefers-reduced-motion: reduce` disables transitions automatically.

## Accessibility & Verification (`src/design/tokens/contrast.ts`)
- All 22 primary foreground/background semantic combinations (11 Dark + 11 Light) are tested automatically via `npm run test` against WCAG 2.1 AA (`>= 4.5:1`).
- Every status state pairs semantic color with an explicit icon and readable text label (never hue-only).
- Keyboard focus rings remain visible across all controls (`:focus-visible`).
