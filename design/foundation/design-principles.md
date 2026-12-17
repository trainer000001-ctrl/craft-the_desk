# CRAFT — Design Principles & System Governance

## Five Visual Principles
1. **Controlled Riot**: Expressive display weight, deliberate asymmetry, and industrial graphic punctuation—strictly bounded by predictable grids and clear reading order.
2. **Industrial Editorial**: Independent magazine hierarchy paired with technical monospace metadata and crisp structural dividers.
3. **Intelligent Workshop**: Dense, resourceful workbench layouts that make active knowledge, provenance, and agent activity inspectable without clutter.
4. **Compact But Powerful**: Comfortable compactness by default; every pixel justifies its footprint without rounded-card-inside-card padding bloat.
5. **Digital Tactility**: Warm ink/paper tones, subtle grain, stamped monospace details, and restrained hairline separation—never heavy texture under small body text.

## Governance Rules (Mandatory for Phase 2+ Screens)
1. **Single Source of Truth**: Consume Layer B CSS variables (`--background-*`, `--foreground-*`, `--accent-*`, `--border-*`, `--status-*`, `--interactive-*`) or TypeScript tokens from `src/design/tokens/`. Never hardcode raw hex values in screens or components.
2. **No Duplicate Token Systems**: Legacy `--craft-*` variables alias Layer B tokens directly. Do not introduce secondary theme maps.
3. **Zero-Pill Metadata**: Render static tags, dates, categories, and statuses as clean unboxed typography with `·` or `/` separators—reserve bordered controls strictly for interactive buttons/tabs.
4. **No Arbitrary Accents**: Signal Orange is the primary interactive accent; Acid Lime is reserved for genuine positive/live states.
5. **No Page-Level Brand Overrides**: Screens may compose layout rhythm and density modes (`compact`, `comfortable`, `spacious`) but must not redefine typefaces, radii, or palette hues.
6. **Verified Contrast**: Any new color pairing must be added to `src/design/tokens/contrast.ts` and pass `npm run test` (`>= 4.5:1` WCAG AA).
