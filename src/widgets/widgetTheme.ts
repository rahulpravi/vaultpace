import type { HexColor } from 'react-native-android-widget';

export type WidgetThemeMode = 'dark' | 'light';

export interface WidgetPalette {
  cardBg: HexColor;
  pillBg: HexColor;
  pillBorder: HexColor;
  cardBorder: HexColor;
  textPrimary: HexColor;
  textMuted: HexColor;
  textSubtle: HexColor;
  arcTrack: HexColor;
  arcDot: HexColor;
  brandBg: HexColor;
  brandBorder: HexColor;
  brandText: HexColor;
  // Semantic Accents
  emerald: HexColor;
  emeraldBg: HexColor;
  emeraldBorder: HexColor;
  coral: HexColor;
  coralBg: HexColor;
  coralBorder: HexColor;
  amber: HexColor;
  amberBg: HexColor;
  amberBorder: HexColor;
  indigo: HexColor;
  indigoBg: HexColor;
  indigoBorder: HexColor;
  // Accessory / Chevron / Eye
  eyeColor: HexColor;
  chevronColor: HexColor;
}

/**
 * Returns a high-contrast palette tailored for Android Home Screen Widgets
 * adapting cleanly between Dark and Light mode.
 */
export function getWidgetPalette(theme?: WidgetThemeMode): WidgetPalette {
  const isDark = theme !== 'light';

  if (isDark) {
    return {
      cardBg: '#0B0F19',
      pillBg: '#1C2233',
      pillBorder: '#242C40',
      cardBorder: '#242C40',
      textPrimary: '#F8FAFC',
      textMuted: '#94A3B8',
      textSubtle: '#64748B',
      arcTrack: '#2D3548',
      arcDot: '#FFFFFF',
      brandBg: '#131B2E',
      brandBorder: '#242C40',
      brandText: '#10B981',
      emerald: '#10B981',
      emeraldBg: '#064E3B',
      emeraldBorder: '#065F46',
      coral: '#EF4444',
      coralBg: '#451A1A',
      coralBorder: '#7F1D1D',
      amber: '#F59E0B',
      amberBg: '#452A0A',
      amberBorder: '#78350F',
      indigo: '#6366F1',
      indigoBg: '#1E1B4B',
      indigoBorder: '#312E81',
      eyeColor: '#94A3B8',
      chevronColor: '#64748B',
    };
  }

  return {
    cardBg: '#FFFFFF',
    pillBg: '#F1F5F9',
    pillBorder: '#E2E8F0',
    cardBorder: '#E2E8F0',
    textPrimary: '#0F172A',
    textMuted: '#64748B',
    textSubtle: '#94A3B8',
    arcTrack: '#E2E8F0',
    arcDot: '#64748B',
    brandBg: '#ECFDF5',
    brandBorder: '#A7F3D0',
    brandText: '#059669',
    emerald: '#059669',
    emeraldBg: '#D1FAE5',
    emeraldBorder: '#A7F3D0',
    coral: '#DC2626',
    coralBg: '#FEE2E2',
    coralBorder: '#FECACA',
    amber: '#D97706',
    amberBg: '#FEF3C7',
    amberBorder: '#FDE68A',
    indigo: '#4F46E5',
    indigoBg: '#E0E7FF',
    indigoBorder: '#C7D2FE',
    eyeColor: '#64748B',
    chevronColor: '#94A3B8',
  };
}
