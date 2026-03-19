import React, { createContext, useContext, useMemo } from 'react';
import { typography as baseTypography } from './theme';

// ─── Age-Adaptive Typography System ───
// 3 tiers based on patient age, per evidence-based guidelines:
//   Standard  (18–39): Modern compact — matches iOS HIG defaults
//   Comfort   (40–59): Slightly enlarged — easier reading for presbyopia onset
//   Accessible (60+):  Full accessibility — per ODPHP/JMIR elderly research

export type TypographyTier = 'standard' | 'comfort' | 'accessible';

/** Derive the typography tier from the patient's age. */
export function getTierFromAge(age: number | undefined): TypographyTier {
  if (!age || age < 40) return 'standard';
  if (age < 60) return 'comfort';
  return 'accessible';
}

// Scale factors per tier (multiplied against base sizes)
const SCALE: Record<TypographyTier, number> = {
  standard: 0.85,   // ~15px body (iOS-like)
  comfort: 0.94,    // ~17px body
  accessible: 1.0,  // 18px body (full accessibility per typography guide)
};

// Spacing scale — more padding for elderly
const SPACING_SCALE: Record<TypographyTier, number> = {
  standard: 0.85,
  comfort: 0.92,
  accessible: 1.0,
};

// Icon size scale
const ICON_SCALE: Record<TypographyTier, number> = {
  standard: 0.88,
  comfort: 0.94,
  accessible: 1.0,
};

export interface AdaptiveTypography {
  tier: TypographyTier;
  scale: number;
  spacingScale: number;
  iconScale: number;
  // Scaled sizes (convenience — computed from baseTypography × scale)
  sizes: {
    xs: number;
    sm: number;
    base: number;
    md: number;
    lg: number;
    xl: number;
    xxl: number;
    numeric: number;
  };
  // All base typography properties pass through
  fontFamily: string;
  fontFamilySemiBold: string;
  fontFamilyBold: string;
  fontFamilyClinical: string;
  fontFamilyClinicalBold: string;
  fontFamilyMono: string;
  fontFamilyMonoRegular: string;
  lineHeights: typeof baseTypography.lineHeights;
  letterSpacing: typeof baseTypography.letterSpacing;
  styles: typeof baseTypography.styles;
}

function buildAdaptiveTypography(tier: TypographyTier): AdaptiveTypography {
  const s = SCALE[tier];
  const floor = 13; // Hard floor — nothing below 13px even for standard tier

  const scaleSize = (px: number) => Math.max(floor, Math.round(px * s));

  return {
    tier,
    scale: s,
    spacingScale: SPACING_SCALE[tier],
    iconScale: ICON_SCALE[tier],
    sizes: {
      xs: Math.max(11, Math.round(baseTypography.sizes.xs * s)),
      sm: scaleSize(baseTypography.sizes.sm),
      base: scaleSize(baseTypography.sizes.base),
      md: scaleSize(baseTypography.sizes.md),
      lg: scaleSize(baseTypography.sizes.lg),
      xl: scaleSize(baseTypography.sizes.xl),
      xxl: scaleSize(baseTypography.sizes.xxl),
      numeric: scaleSize(baseTypography.sizes.numeric),
    },
    // Font families are the same across tiers
    fontFamily: baseTypography.fontFamily,
    fontFamilySemiBold: baseTypography.fontFamilySemiBold,
    fontFamilyBold: baseTypography.fontFamilyBold,
    fontFamilyClinical: baseTypography.fontFamilyClinical,
    fontFamilyClinicalBold: baseTypography.fontFamilyClinicalBold,
    fontFamilyMono: baseTypography.fontFamilyMono,
    fontFamilyMonoRegular: baseTypography.fontFamilyMonoRegular,
    lineHeights: baseTypography.lineHeights,
    letterSpacing: baseTypography.letterSpacing,
    styles: baseTypography.styles,
  };
}

// ─── Context ───
const AdaptiveTypographyContext = createContext<AdaptiveTypography>(
  buildAdaptiveTypography('comfort') // default to comfort tier
);

interface Props {
  age?: number;
  tierOverride?: TypographyTier; // allow manual override from settings
  children: React.ReactNode;
}

/** Wrap the app with this provider; pass the patient's age. */
export function AdaptiveTypographyProvider({ age, tierOverride, children }: Props) {
  const tier = tierOverride ?? getTierFromAge(age);
  const value = useMemo(() => buildAdaptiveTypography(tier), [tier]);

  return (
    <AdaptiveTypographyContext.Provider value={value}>
      {children}
    </AdaptiveTypographyContext.Provider>
  );
}

/** Use adaptive typography in any component. */
export function useAdaptiveTypography(): AdaptiveTypography {
  return useContext(AdaptiveTypographyContext);
}
