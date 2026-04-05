// Med-SEAL Design System — Singapore DSS-aligned mobile design tokens
// Unified with the Med-SEAL landing page (dev/landing-page) colour system
// Typography: Evidence-based system from docs/medseal-typography-study-and-guidance.md

export const colors = {
  white: '#ffffff',
  black: '#000000',
  background: '#ffffff',
  surfaceDefault: '#ffffff',
  surfaceRaised: '#ffffff',
  surfaceMuted: '#f9fafb',
  singpass: '#F4333D',

  // Semantic text
  textPrimary: '#1A1A1A',
  textSecondary: '#4b5563',
  textMuted: '#9ca3af',
  textInverse: '#ffffff',
  textLink: '#0066cc',

  // Semantic roles
  borderSubtle: '#e5e7eb',
  borderDefault: '#d1d5db',
  disabled: '#d1d5db',
  disabledText: '#9ca3af',
  focusRing: '#3b82f6',

  // Legacy aliases
  text: '#1A1A1A',
  textSecondaryLegacy: '#5A5A5A',

  // Functional semantic aliases
  success: '#16a34a',
  successBg: '#f0fdf4',
  successBorder: '#dcfce7',
  warning: '#d97706',
  warningBg: '#fffbeb',
  warningBorder: '#fef3c7',
  danger: '#dc2626',
  dangerBg: '#fef2f2',
  dangerBorder: '#fee2e2',
  info: '#0066cc',
  infoBg: '#eff6ff',
  infoBorder: '#dbeafe',

  primary: {
    50:  '#eff6ff',
    100: '#dbeafe',
    200: '#bfdbfe',
    300: '#93c5fd',
    400: '#60a5fa',
    500: '#3b82f6',
    600: '#0066cc',
    700: '#1d4ed8',
    800: '#1e40af',
    900: '#1e3a8a',
  },

  teal: {
    50:  '#f0fdfa',
    100: '#ccfbf1',
    200: '#99f6e4',
    300: '#5eead4',
    400: '#2dd4bf',
    500: '#14b8a6',
    600: '#0d9488',
    700: '#0f766e',
    800: '#115e59',
    900: '#134e4a',
  },

  gray: {
    50:  '#f9fafb',
    100: '#f3f4f6',
    200: '#e5e7eb',
    300: '#d1d5db',
    400: '#9ca3af',
    500: '#6b7280',
    600: '#4b5563',
    700: '#374151',
    800: '#1f2937',
    900: '#111827',
    950: '#030712',
  },

  green: {
    50:  '#f0fdf4',
    100: '#dcfce7',
    300: '#86efac',
    400: '#4ade80',
    500: '#22c55e',
    600: '#16a34a',
    700: '#15803d',
  },
  amber: {
    50:  '#fffbeb',
    100: '#fef3c7',
    400: '#fbbf24',
    500: '#f59e0b',
    600: '#d97706',
    700: '#b45309',
  },
  red: {
    50:  '#fef2f2',
    100: '#fee2e2',
    400: '#f87171',
    500: '#ef4444',
    600: '#dc2626',
  },
};

// 8pt-based spacing scale
export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 40,
  xxxl: 48,
};

export const radius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  full: 9999,
};

export const touchTargets = {
  min: 48,
  primary: 56,
  spacing: 12,
};

export const iconSizes = {
  xs: 14,
  sm: 16,
  md: 20,
  lg: 24,
  xl: 28,
  xxl: 32,
};

export const typography = {
  fontFamily: 'OpenSans_400Regular',
  fontFamilySemiBold: 'OpenSans_600SemiBold',
  fontFamilyBold: 'OpenSans_700Bold',
  fontFamilyClinical: 'AtkinsonHyperlegible_400Regular',
  fontFamilyClinicalBold: 'AtkinsonHyperlegible_700Bold',
  fontFamilyMono: 'RobotoMono_500Medium',
  fontFamilyMonoRegular: 'RobotoMono_400Regular',

  sizes: {
    xs: 13,
    sm: 16,
    base: 18,
    md: 20,
    lg: 24,
    xl: 28,
    xxl: 32,
    numeric: 22,
  },

  lineHeights: {
    body: 1.6,
    heading: 1.3,
    data: 1.3,
  },

  letterSpacing: {
    normal: 0,
    headingTight: -0.5,
    clinical: 0.5,
    mono: 1,
  },

  styles: {
    pageTitle: {
      fontFamily: 'OpenSans_700Bold',
      fontSize: 24,
      lineHeight: 31.2,
      letterSpacing: 0,
      color: '#1f2937',
    },
    sectionTitle: {
      fontFamily: 'OpenSans_600SemiBold',
      fontSize: 13,
      lineHeight: 18,
      letterSpacing: 0.8,
      color: '#6b7280',
      textTransform: 'uppercase' as const,
    },
    cardTitle: {
      fontFamily: 'OpenSans_600SemiBold',
      fontSize: 16,
      lineHeight: 22,
      letterSpacing: 0,
      color: '#1f2937',
    },
    body: {
      fontFamily: 'OpenSans_400Regular',
      fontSize: 15,
      lineHeight: 22,
      letterSpacing: 0,
      color: '#374151',
    },
    bodySmall: {
      fontFamily: 'OpenSans_400Regular',
      fontSize: 13,
      lineHeight: 18,
      letterSpacing: 0,
      color: '#6b7280',
    },
    caption: {
      fontFamily: 'OpenSans_400Regular',
      fontSize: 12,
      lineHeight: 16,
      letterSpacing: 0,
      color: '#9ca3af',
    },
    buttonLabel: {
      fontFamily: 'OpenSans_600SemiBold',
      fontSize: 16,
      lineHeight: 22,
      letterSpacing: 0.2,
    },
    statusLabel: {
      fontFamily: 'OpenSans_600SemiBold',
      fontSize: 12,
      lineHeight: 16,
      letterSpacing: 0.2,
    },
    dataValue: {
      fontFamily: 'RobotoMono_500Medium',
      fontSize: 22,
      lineHeight: 28.6,
      letterSpacing: 1,
      color: '#1f2937',
    },
    criticalAlert: {
      fontFamily: 'AtkinsonHyperlegible_700Bold',
      fontSize: 32,
      lineHeight: 41.6,
      letterSpacing: 0.5,
    },
    heading: {
      fontFamily: 'OpenSans_600SemiBold',
      fontSize: 24,
      lineHeight: 31.2,
      letterSpacing: 0,
    },
    cardHeading: {
      fontFamily: 'OpenSans_600SemiBold',
      fontSize: 20,
      lineHeight: 28,
      letterSpacing: 0,
    },
    clinical: {
      fontFamily: 'AtkinsonHyperlegible_700Bold',
      fontSize: 20,
      lineHeight: 28,
      letterSpacing: 0.5,
    },
    numeric: {
      fontFamily: 'RobotoMono_500Medium',
      fontSize: 22,
      lineHeight: 28.6,
      letterSpacing: 1,
    },
  },
};

export const shadows = {
  none: {
    shadowColor: 'transparent',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 6,
    elevation: 4,
  },
  lg: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
  },
};

// App-level constants
export const APP_NAME = 'Med-SEAL';
export const APP_TAGLINE = 'Patient Portal';
export const APP_VERSION = '2.1.0';
export const SERVICE_DESCRIPTION = 'A healthcare service prototype by Med-SEAL';
export const SERVICE_DISCLAIMER = 'This is a prototype service for demonstration purposes.';
export const SUPPORT_EMAIL = 'support@medseal.sg';
export const PRIVACY_URL = 'https://medseal.sg/privacy';
export const TERMS_URL = 'https://medseal.sg/terms';
