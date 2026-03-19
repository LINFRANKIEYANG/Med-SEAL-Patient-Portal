// Med-SEAL Design Tokens for React Native
// Unified with the Med-SEAL landing page (dev/landing-page) colour system
// Typography: Evidence-based system from docs/medseal-typography-study-and-guidance.md
//   - Open Sans: body, UI, chat (ODPHP-recommended, NUHS-aligned)
//   - Atkinson Hyperlegible: clinical safety text (Braille Institute research)
//   - Roboto Mono: numerical data (monospaced digit alignment)

export const colors = {
  // ─── Core surface ───
  white: '#ffffff',
  black: '#000000',
  text: '#1A1A1A',             // Primary text — AAA contrast (16.8:1 on white)
  textSecondary: '#5A5A5A',    // Secondary text — AAA contrast (7.0:1 on white)
  background: '#ffffff',       // matches landing page body background
  singpass: '#F4333D',         // Singpass brand colour (cannot be modified)

  // ─── Primary blue (from landing-page globals.css) ───
  primary: {
    50:  '#eff6ff',
    100: '#dbeafe',
    200: '#bfdbfe',
    300: '#93c5fd',
    400: '#60a5fa',
    500: '#3b82f6',
    600: '#0066cc',   // hero accent — primary CTA colour
    700: '#1d4ed8',
    800: '#1e40af',
    900: '#1e3a8a',
  },

  // ─── Teal accent (from landing-page globals.css) ───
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

  // ─── Gray (from landing-page globals.css — Tailwind standard) ───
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

  // ─── Functional status colours (preserved for accessibility indicators) ───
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

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  full: 9999,
};

// Skill 2: Touch targets and interaction design (R-T01, R-T02)
export const touchTargets = {
  min: 48,
  primary: 56,
  spacing: 12,
};

// ─── Evidence-based typography system ───
// From docs/medseal-typography-study-and-guidance.md
// 3 font families, 7 type scale levels, 16px hard floor

export const typography = {
  // ─── Font families ───
  // Open Sans: primary body/UI (ODPHP-recommended, NUHS-aligned)
  fontFamily: 'OpenSans_400Regular',
  fontFamilySemiBold: 'OpenSans_600SemiBold',
  fontFamilyBold: 'OpenSans_700Bold',

  // Atkinson Hyperlegible: clinical safety text (Braille Institute)
  fontFamilyClinical: 'AtkinsonHyperlegible_400Regular',
  fontFamilyClinicalBold: 'AtkinsonHyperlegible_700Bold',

  // Roboto Mono: numerical/data display (monospaced digits)
  fontFamilyMono: 'RobotoMono_500Medium',
  fontFamilyMonoRegular: 'RobotoMono_400Regular',

  // ─── Type scale (modular 1.2 — Minor Third, anchored at 18px) ───
  sizes: {
    xs: 13,     // Timestamps only (exception to 16px floor — non-critical metadata)
    sm: 16,     // Supporting text — hard floor (ODPHP minimum)
    base: 18,   // Body text — exceeds 16px min, approaches 19px elderly recommendation
    md: 20,     // Card headings, clinical data
    lg: 24,     // Section headings
    xl: 28,     // Unused currently, reserved for hero text
    xxl: 32,    // Critical alerts only (Atkinson Hyperlegible)
    numeric: 22, // Standalone numerical data (Roboto Mono)
  },

  // ─── Line heights ───
  lineHeights: {
    body: 1.6,      // ODPHP recommends 1.5x min; 1.6x for elderly comfort
    heading: 1.3,   // Tighter for headings — standard practice
    data: 1.3,      // Monospaced numerals need less vertical space
  },

  // ─── Letter spacing ───
  letterSpacing: {
    normal: 0,        // Open Sans body — default spacing is generous
    headingTight: -0.5, // Open Sans 24px+ — slight tightening at large sizes
    clinical: 0.5,    // Atkinson Hyperlegible — extra separation for safety
    mono: 1,          // Roboto Mono — additional spacing between digits
  },

  // ─── Semantic text styles (from Section 4.2 of typography guide) ───
  styles: {
    // Level 1: Critical display — emergency alerts
    criticalAlert: {
      fontFamily: 'AtkinsonHyperlegible_700Bold',
      fontSize: 32,
      lineHeight: 41.6,
      letterSpacing: 0.5,
    },
    // Level 2: Section heading
    heading: {
      fontFamily: 'OpenSans_600SemiBold',
      fontSize: 24,
      lineHeight: 31.2,
      letterSpacing: 0,
    },
    // Level 3: Card heading
    cardHeading: {
      fontFamily: 'OpenSans_600SemiBold',
      fontSize: 20,
      lineHeight: 28,
      letterSpacing: 0,
    },
    // Level 4: Body text
    body: {
      fontFamily: 'OpenSans_400Regular',
      fontSize: 18,
      lineHeight: 28.8,
      letterSpacing: 0,
    },
    // Level 5: Clinical data (medication names, dosages)
    clinical: {
      fontFamily: 'AtkinsonHyperlegible_700Bold',
      fontSize: 20,
      lineHeight: 28,
      letterSpacing: 0.5,
    },
    // Level 6: Numerical data (biometrics, lab values)
    numeric: {
      fontFamily: 'RobotoMono_500Medium',
      fontSize: 22,
      lineHeight: 28.6,
      letterSpacing: 1,
    },
    // Level 7: Supporting text (timestamps, metadata)
    caption: {
      fontFamily: 'OpenSans_400Regular',
      fontSize: 16,
      lineHeight: 24,
      letterSpacing: 0,
    },
  },
};

export const shadows = {
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 3,
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 4,
  },
};
