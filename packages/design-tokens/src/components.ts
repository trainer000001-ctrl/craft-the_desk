import { primitiveBorders, primitiveMotion, primitiveRadii, primitiveSpacing } from './primitives';

/**
 * CRAFT Design System — Layer C: Component Tokens
 * References Layer B CSS custom properties so components stay theme-agnostic.
 */

export const componentTokens = {
  button: {
    radius: primitiveRadii.control,
    paddingYCompact: primitiveSpacing[1] + 2, // 6px
    paddingXCompact: primitiveSpacing[3], // 12px
    paddingYDefault: primitiveSpacing[2], // 8px
    paddingXDefault: primitiveSpacing[4], // 16px
    minTouchTarget: 40,
    transitionMs: primitiveMotion.durations.micro,
    variants: {
      primary: {
        bg: 'var(--accent-primary)',
        bgHover: 'var(--accent-primary-hover)',
        bgActive: 'var(--accent-primary-active)',
        fg: 'var(--accent-primary-on-fill)',
        border: 'transparent',
      },
      secondary: {
        bg: 'var(--interactive-default)',
        bgHover: 'var(--interactive-hover)',
        bgActive: 'var(--interactive-active)',
        fg: 'var(--foreground-primary)',
        border: 'var(--border-strong)',
      },
      ghost: {
        bg: 'transparent',
        bgHover: 'var(--interactive-hover)',
        bgActive: 'var(--interactive-active)',
        fg: 'var(--foreground-secondary)',
        border: 'transparent',
      },
      danger: {
        bg: 'transparent',
        bgHover: 'var(--interactive-hover)',
        bgActive: 'var(--interactive-active)',
        fg: 'var(--status-danger)',
        border: 'var(--status-danger)',
      },
    },
  },
  input: {
    radius: primitiveRadii.control,
    borderWidth: primitiveBorders.widths.hairline,
    bg: 'var(--background-primary)',
    fg: 'var(--foreground-primary)',
    placeholder: 'var(--foreground-muted)',
    border: 'var(--border-default)',
    borderFocus: 'var(--border-focus)',
    borderError: 'var(--status-danger)',
    borderValid: 'var(--status-success)',
    disabledBg: 'var(--interactive-disabled)',
    transitionMs: primitiveMotion.durations.standard,
  },
  surface: {
    radius: primitiveRadii.panel,
    borderWidth: primitiveBorders.widths.hairline,
    base: 'var(--background-secondary)',
    elevated: 'var(--background-elevated)',
    overlay: 'var(--background-overlay)',
    editorial: 'var(--background-editorial)',
  },
  focusRing: {
    width: primitiveBorders.widths.emphasis,
    offset: 2,
    color: 'var(--border-focus)',
  },
} as const;
