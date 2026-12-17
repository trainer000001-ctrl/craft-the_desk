import { primitiveColors, primitiveSpacing } from './primitives';

/**
 * CRAFT Design System — Layer B: Semantic Tokens
 * Purpose-based color, surface, elevation, and density aliases resolving
 * cleanly across Dark (primary Warm Industrial Ink) and Light (Editorial Paper) themes.
 */

export type CraftThemeMode = 'dark' | 'light';
export type CraftDensityMode = 'compact' | 'comfortable' | 'spacious';

export interface SemanticColorTokens {
  // Backgrounds
  backgroundPrimary: string;
  backgroundSecondary: string;
  backgroundElevated: string;
  backgroundOverlay: string;
  backgroundEditorial: string;

  // Foregrounds
  foregroundPrimary: string;
  foregroundSecondary: string;
  foregroundMuted: string;
  foregroundInverted: string;
  foregroundEditorial: string;
  foregroundEditorialMuted: string;

  // Accents
  accentPrimary: string;
  accentPrimaryHover: string;
  accentPrimaryActive: string;
  accentSecondary: string;
  accentPrimaryOnFill: string;

  // Borders
  borderDefault: string;
  borderSubtle: string;
  borderStrong: string;
  borderFocus: string;

  // Semantic States
  statusSuccess: string;
  statusWarning: string;
  statusDanger: string;
  statusInformation: string;
  statusNeutral: string;
  statusProcessing: string;

  // Interactive Surfaces
  interactiveDefault: string;
  interactiveHover: string;
  interactiveActive: string;
  interactiveDisabled: string;
  interactiveFocus: string;

  // Elevation Shadows
  elevationPanel: string;
  elevationOverlay: string;
}

export const semanticThemes: Record<CraftThemeMode, SemanticColorTokens> = {
  dark: {
    backgroundPrimary: primitiveColors.ink950,
    backgroundSecondary: primitiveColors.ink900,
    backgroundElevated: primitiveColors.ink800,
    backgroundOverlay: primitiveColors.ink700,
    backgroundEditorial: primitiveColors.paper200,

    foregroundPrimary: '#F3F0E8',
    foregroundSecondary: primitiveColors.ink300,
    foregroundMuted: primitiveColors.ink350, // Refined from #74796E to guarantee >= 4.5:1 AA on #111310/#191C18/#222620
    foregroundInverted: primitiveColors.ink950,
    foregroundEditorial: primitiveColors.paper900,
    foregroundEditorialMuted: primitiveColors.paper600,

    accentPrimary: primitiveColors.orange500,
    accentPrimaryHover: primitiveColors.orange400,
    accentPrimaryActive: primitiveColors.orange600,
    accentSecondary: primitiveColors.lime400,
    accentPrimaryOnFill: primitiveColors.ink950,

    borderDefault: primitiveColors.ink600,
    borderSubtle: '#262B24',
    borderStrong: primitiveColors.ink500,
    borderFocus: primitiveColors.orange500,

    statusSuccess: primitiveColors.lime400,
    statusWarning: primitiveColors.amber400,
    statusDanger: primitiveColors.crimson400,
    statusInformation: primitiveColors.slateBlue400,
    statusNeutral: primitiveColors.ink300,
    statusProcessing: primitiveColors.violet400,

    interactiveDefault: primitiveColors.ink800,
    interactiveHover: primitiveColors.ink700,
    interactiveActive: primitiveColors.ink600,
    interactiveDisabled: '#1D201B',
    interactiveFocus: primitiveColors.orange500,

    elevationPanel: '0 1px 0 rgba(0, 0, 0, 0.35)',
    elevationOverlay: '0 16px 40px rgba(0, 0, 0, 0.55)',
  },

  light: {
    backgroundPrimary: primitiveColors.paper200,
    backgroundSecondary: primitiveColors.paper100,
    backgroundElevated: primitiveColors.paper50,
    backgroundOverlay: primitiveColors.paper300,
    backgroundEditorial: primitiveColors.ink900,

    foregroundPrimary: primitiveColors.paper900,
    foregroundSecondary: primitiveColors.paper700,
    foregroundMuted: primitiveColors.paper600,
    foregroundInverted: primitiveColors.paper50,
    foregroundEditorial: '#F3F0E8',
    foregroundEditorialMuted: primitiveColors.ink300,

    accentPrimary: primitiveColors.orange700, // Deepened terracotta-signal orange for >= 4.5:1 AA on warm paper
    accentPrimaryHover: primitiveColors.orange800,
    accentPrimaryActive: '#7A2306',
    accentSecondary: primitiveColors.lime700,
    accentPrimaryOnFill: primitiveColors.paper50,

    borderDefault: primitiveColors.paper400,
    borderSubtle: primitiveColors.paper300,
    borderStrong: primitiveColors.paper500,
    borderFocus: primitiveColors.orange700,

    statusSuccess: primitiveColors.lime700,
    statusWarning: primitiveColors.amber700,
    statusDanger: primitiveColors.crimson700,
    statusInformation: primitiveColors.slateBlue700,
    statusNeutral: primitiveColors.paper600,
    statusProcessing: primitiveColors.violet700,

    interactiveDefault: primitiveColors.paper100,
    interactiveHover: primitiveColors.paper300,
    interactiveActive: primitiveColors.paper400,
    interactiveDisabled: '#EAE4D5',
    interactiveFocus: primitiveColors.orange700,

    elevationPanel: '0 1px 2px rgba(21, 23, 19, 0.06)',
    elevationOverlay: '0 16px 36px rgba(21, 23, 19, 0.16)',
  },
};

export interface DensityProfile {
  label: string;
  summary: string;
  panelPadding: number;
  sectionGap: number;
  itemGap: number;
  controlHeight: number;
  controlPaddingX: number;
  rowPaddingY: number;
}

export const densityProfiles: Record<CraftDensityMode, DensityProfile> = {
  compact: {
    label: 'Compact',
    summary: 'Navigation rails, technical metadata, data tables, and side inspectors.',
    panelPadding: primitiveSpacing[3],
    sectionGap: primitiveSpacing[4],
    itemGap: primitiveSpacing[2],
    controlHeight: 32,
    controlPaddingX: primitiveSpacing[3],
    rowPaddingY: primitiveSpacing[2],
  },
  comfortable: {
    label: 'Comfortable',
    summary: 'Default CRAFT workbench balance — compact density with clear scan rhythm.',
    panelPadding: primitiveSpacing[5],
    sectionGap: primitiveSpacing[6],
    itemGap: primitiveSpacing[3],
    controlHeight: 38,
    controlPaddingX: primitiveSpacing[4],
    rowPaddingY: primitiveSpacing[3],
  },
  spacious: {
    label: 'Spacious',
    summary: 'Long-form reading, canonical knowledge pages, and editorial showcases.',
    panelPadding: primitiveSpacing[8],
    sectionGap: primitiveSpacing[10],
    itemGap: primitiveSpacing[5],
    controlHeight: 44,
    controlPaddingX: primitiveSpacing[5],
    rowPaddingY: primitiveSpacing[4],
  },
};
