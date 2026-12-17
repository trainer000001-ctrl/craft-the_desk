/**
 * CRAFT Design System — Layer A: Primitive Tokens
 * Single source of truth for raw palette values, typography, spacing,
 * geometry, elevation, motion, iconography, and responsive breakpoints.
 */

export const primitiveColors = {
  // Warm industrial neutrals (dark ink to archival paper)
  ink950: '#111310',
  ink900: '#191C18',
  ink800: '#222620',
  ink700: '#292E27',
  ink600: '#343A32',
  ink500: '#4B5147',
  ink400: '#74796E',
  ink350: '#8E9387',
  ink300: '#A8ABA0',
  ink200: '#C8C6BA',

  // Archival paper neutrals (light mode editorial workshop)
  paper50: '#FDFBF5',
  paper100: '#F7F4EA',
  paper200: '#F0EBDD',
  paper300: '#E5DFCE',
  paper400: '#D4CEBC',
  paper500: '#B0A994',
  paper600: '#575C52',
  paper700: '#3E423A',
  paper900: '#151713',

  // Signature Signal Orange scale
  orange500: '#FF642E',
  orange400: '#FF8A59',
  orange600: '#E04D1B',
  orange700: '#B83A0E',
  orange800: '#942D09',

  // Restrained Acid Lime & Workshop Olive
  lime400: '#C8E86C',
  lime500: '#A5C947',
  lime700: '#3C5A0B',

  // Semantic signal primitives (restrained, industrial warmth)
  amber400: '#E8A849',
  amber700: '#8F5304',
  crimson400: '#F06A62',
  crimson700: '#B4261E',
  slateBlue400: '#79A8D8',
  slateBlue700: '#1F558A',
  violet400: '#B79AF0',
  violet700: '#5B399E',
} as const;

export const primitiveTypography = {
  families: {
    display: '"Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif',
    body: '"DM Sans", ui-sans-serif, system-ui, sans-serif',
    mono: '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace',
  },
  scale: {
    display: {
      size: 'clamp(2.25rem, 4.2vw, 3.5rem)',
      px: 56,
      lineHeight: 1.02,
      weight: 700,
      tracking: '-0.03em',
      transform: 'uppercase',
      family: 'display',
    },
    h1: {
      size: '2rem',
      px: 32,
      lineHeight: 1.12,
      weight: 700,
      tracking: '-0.025em',
      transform: 'none',
      family: 'display',
    },
    h2: {
      size: '1.5rem',
      px: 24,
      lineHeight: 1.18,
      weight: 700,
      tracking: '-0.02em',
      transform: 'none',
      family: 'display',
    },
    h3: {
      size: '1.125rem',
      px: 18,
      lineHeight: 1.28,
      weight: 600,
      tracking: '-0.015em',
      transform: 'none',
      family: 'display',
    },
    h4: {
      size: '0.9375rem',
      px: 15,
      lineHeight: 1.35,
      weight: 600,
      tracking: '-0.01em',
      transform: 'none',
      family: 'display',
    },
    bodyLarge: {
      size: '1rem',
      px: 16,
      lineHeight: 1.65,
      weight: 400,
      tracking: '0em',
      transform: 'none',
      family: 'body',
    },
    bodyRegular: {
      size: '0.875rem',
      px: 14,
      lineHeight: 1.55,
      weight: 400,
      tracking: '0.005em',
      transform: 'none',
      family: 'body',
    },
    bodySmall: {
      size: '0.8125rem',
      px: 13,
      lineHeight: 1.48,
      weight: 400,
      tracking: '0.005em',
      transform: 'none',
      family: 'body',
    },
    caption: {
      size: '0.75rem',
      px: 12,
      lineHeight: 1.4,
      weight: 400,
      tracking: '0.01em',
      transform: 'none',
      family: 'body',
    },
    metadata: {
      size: '0.6875rem',
      px: 11,
      lineHeight: 1.35,
      weight: 500,
      tracking: '0.04em',
      transform: 'none',
      family: 'mono',
    },
    technicalLabel: {
      size: '0.6875rem',
      px: 11,
      lineHeight: 1.2,
      weight: 600,
      tracking: '0.14em',
      transform: 'uppercase',
      family: 'mono',
    },
    button: {
      size: '0.75rem',
      px: 12,
      lineHeight: 1.2,
      weight: 600,
      tracking: '0.02em',
      transform: 'none',
      family: 'body',
    },
    navigation: {
      size: '0.8125rem',
      px: 13,
      lineHeight: 1.2,
      weight: 500,
      tracking: '0.01em',
      transform: 'none',
      family: 'body',
    },
  },
} as const;

export const primitiveSpacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
  20: 80,
} as const;

export const primitiveRadii = {
  none: 0,
  subtle: 2,
  control: 3,
  panel: 4,
  overlay: 6,
  full: 9999,
} as const;

export const primitiveBorders = {
  widths: {
    hairline: 1,
    emphasis: 2,
  },
  styles: {
    solid: 'solid',
    dashed: 'dashed',
  },
} as const;

export const primitiveMotion = {
  durations: {
    micro: 120,
    standard: 160,
    panel: 220,
    contextual: 280,
  },
  easings: {
    standard: 'cubic-bezier(0.16, 1, 0.3, 1)',
    enter: 'cubic-bezier(0.12, 0.9, 0.24, 1)',
    exit: 'cubic-bezier(0.4, 0, 1, 1)',
  },
} as const;

export const primitiveIcons = {
  library: 'lucide-react',
  sizes: {
    xs: 14,
    sm: 16,
    md: 20,
    lg: 24,
  },
  strokeWidth: {
    compact: 1.75,
    standard: 1.75,
    emphasis: 2,
  },
} as const;

export const primitiveResponsive = {
  breakpoints: {
    mobile: 390,
    tablet: 768,
    laptop: 1024,
    desktop: 1440,
    largeDesktop: 1920,
  },
  containers: {
    readingMax: 760,
    contentMax: 1280,
    workspaceMax: 1460,
    sidebarExpanded: 248,
    sidebarCollapsed: 64,
    inspectorWidth: 340,
    gutterMobile: 16,
    gutterTablet: 24,
    gutterDesktop: 32,
  },
} as const;

export type TypographyTokenKey = keyof typeof primitiveTypography.scale;
export type SpacingTokenKey = keyof typeof primitiveSpacing;
export type RadiusTokenKey = keyof typeof primitiveRadii;
export type MotionDurationKey = keyof typeof primitiveMotion.durations;
