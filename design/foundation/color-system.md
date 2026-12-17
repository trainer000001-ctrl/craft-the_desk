# CRAFT — Color System

Single source of truth: `src/design/tokens/primitives.ts`, `src/design/tokens/semantic.ts`, and `src/index.css`.

## Core Warm Industrial Dark Palette (Primary Theme)
- **Ink (`--background-primary`)**: `#111310`
- **Surface (`--background-secondary`)**: `#191C18`
- **Surface Raised (`--background-elevated`)**: `#222620`
- **Surface Soft (`--background-overlay`)**: `#292E27`
- **Editorial Paper (`--background-editorial`)**: `#F0EBDD`
- **Text Primary (`--foreground-primary`)**: `#F3F0E8`
- **Text Secondary (`--foreground-secondary`)**: `#A8ABA0`
- **Text Muted (`--foreground-muted`)**: `#8E9387` *(refined from raw `#74796E` after WCAG AA audit to ensure >= 4.5:1 across all dark surfaces)*
- **Borders**: `#343A32` (default), `#4B5147` (strong)
- **Signal Orange (`--accent-primary`)**: `#FF642E` (hover `#FF8A59`, active `#E04D1B`, ink-on-fill `#111310`)
- **Acid Lime (`--accent-secondary` / `--status-success`)**: `#C8E86C`

## Archival Paper Light Theme
Purpose-built editorial workshop surfaces (never a naive inversion):
- **Primary Canvas**: `#F0EBDD` (Paper 200)
- **Secondary Surface**: `#F7F4EA` (Paper 100)
- **Elevated Surface**: `#FDFBF5` (Paper 50)
- **Text Primary / Secondary / Muted**: `#151713` / `#3E423A` / `#575C52`
- **Signal Orange (Deepened for AA)**: `#B83A0E` with `#FDFBF5` fill text (`>= 5.5:1`)
- **Success (Workshop Olive)**: `#3C5A0B`

## Color Discipline (60 / 30 / 10)
- **60%** dominant neutral canvas (`--background-primary`)
- **30%** structural surfaces, borders, and typographic hierarchy
- **10%** Signal Orange focal accents and restrained Acid Lime live/positive indicators
