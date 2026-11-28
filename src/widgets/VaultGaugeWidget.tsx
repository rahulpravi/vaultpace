import React from 'react';
import { FlexWidget, TextWidget, SvgWidget, OverlapWidget } from 'react-native-android-widget';
import { WidgetSnapshot, formatGaugeCurrency } from './widgetSync';
import { getWidgetPalette } from './widgetTheme';

export interface VaultGaugeWidgetProps {
  snapshot: WidgetSnapshot;
  width?: number;
  height?: number;
}

/**
 * VaultGaugeWidget (Responsive Smartwatch Budget Gauge)
 * Curved Arc Progress Meter with milestone tick dots, adaptive Dark/Light theme,
 * and responsive multi-column layouts when resized wide.
 */
export function VaultGaugeWidget({ snapshot, width = 160, height = 160 }: VaultGaugeWidgetProps) {
  const isMasked = Boolean(snapshot?.isPrivacyMasked);
  const symbol = snapshot?.currencySymbol || '₹';
  const palette = getWidgetPalette(snapshot?.theme);

  const baseDimension = Math.min(width, height);
  const scale = Math.min(Math.max(baseDimension / 160, 0.78), 1.8);
  const isWide = width > height * 1.45;

  const monthlyCap = snapshot?.monthlyCap || 0;
  const monthlySpent = snapshot?.monthlySpent || 0;
  const hasCap = monthlyCap > 0;
  const spentPercent = hasCap ? Math.round((monthlySpent / monthlyCap) * 100) : 0;
  const spentRatio = hasCap ? Math.min(Math.max(monthlySpent / monthlyCap, 0), 1) : 0;

  // Status color: Emerald <80%, Amber >=80%, Coral Red >=100%
  let gaugeColor = palette.emerald;
  if (spentPercent >= 100) {
    gaugeColor = palette.coral;
  } else if (spentPercent >= 80) {
    gaugeColor = palette.amber;
  }

  // Arc Gauge Geometry (viewBox: 0 0 160 88, cx: 80, cy: 74, r: 54)
  const arcLength = 169.65;
  const clampedRatio = Math.min(Math.max(spentRatio, 0.02), 1.0);
  const strokeDashoffset = (1 - clampedRatio) * arcLength;

  const progressPath =
    spentRatio > 0
      ? `<path d="M 26 74 A 54 54 0 0 1 134 74" fill="none" stroke="${gaugeColor}" stroke-width="10" stroke-linecap="round" stroke-dasharray="${arcLength}" stroke-dashoffset="${strokeDashoffset}"/>`
      : '';

  // 5 Milestone tick dots along arc centerline (0%, 25%, 50%, 75%, 100%)
  const milestoneDots = `
    <circle cx="26" cy="74" r="2.3" fill="${palette.arcDot}" opacity="0.95"/>
    <circle cx="42" cy="36" r="2.3" fill="${palette.arcDot}" opacity="0.95"/>
    <circle cx="80" cy="20" r="2.3" fill="${palette.arcDot}" opacity="0.95"/>
    <circle cx="118" cy="36" r="2.3" fill="${palette.arcDot}" opacity="0.95"/>
    <circle cx="134" cy="74" r="2.3" fill="${palette.arcDot}" opacity="0.95"/>
  `;

  const gaugeSvg = `<svg width="100%" height="100%" viewBox="0 0 160 88">
    <path d="M 26 74 A 54 54 0 0 1 134 74" fill="none" stroke="${palette.arcTrack}" stroke-width="10" stroke-linecap="round"/>
    ${progressPath}
    ${milestoneDots}
  </svg>`;

  const eyeIconSvg = isMasked
    ? `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${palette.emerald}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/>
        <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/>
        <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/>
        <line x1="2" x2="22" y1="2" y2="22"/>
      </svg>`
    : `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${palette.eyeColor}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/>
        <circle cx="12" cy="12" r="3"/>
      </svg>`;

  // Center display texts
  const spentAmountText = isMasked
    ? `${symbol} ••••••`
    : `${symbol}${formatGaugeCurrency(monthlySpent)}`;

  const subAmountText = isMasked
    ? `${symbol} •••••• CAP`
    : hasCap
    ? `${symbol}${formatGaugeCurrency(monthlyCap)} CAP`
    : 'NO CAP';

  // Days left footer text
  const daysLeft = snapshot?.daysLeftInMonth !== undefined ? snapshot.daysLeftInMonth : 0;
  let footerText: string;
  if (daysLeft === 0) {
    footerText = 'LAST DAY OF MONTH';
  } else if (daysLeft === 1) {
    footerText = 'REMAINING: 1 DAY';
  } else {
    footerText = `REMAINING: ${daysLeft} DAYS`;
  }

  // WIDE ASPECT RATIO (2-Column Horizontal Layout)
  if (isWide) {
    return (
      <FlexWidget
        style={{
          width: 'match_parent',
          height: 'match_parent',
          backgroundColor: palette.cardBg,
          borderRadius: 24,
          padding: Math.round(10 * scale),
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderWidth: 1,
          borderColor: palette.cardBorder,
        }}
        clickAction="OPEN_URI"
        clickActionData={{ uri: 'vaultpace://home' }}
      >
        {/* Left Column: Arc Gauge Visualizer */}
        <FlexWidget
          style={{
            flex: 1,
            height: 'match_parent',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <SvgWidget
            svg={gaugeSvg}
            style={{
              width: 'match_parent',
              height: 'match_parent',
            }}
          />
        </FlexWidget>

        {/* Right Column: Values & Tracking Info */}
        <FlexWidget
          style={{
            flex: 1.25,
            height: 'match_parent',
            flexDirection: 'column',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            paddingLeft: 8,
          }}
        >
          {/* Top Row: Brand & Eye */}
          <FlexWidget
            style={{
              width: 'match_parent',
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <FlexWidget
              style={{
                backgroundColor: palette.brandBg,
                borderRadius: 8,
                paddingHorizontal: 6,
                paddingVertical: 2,
                borderWidth: 1,
                borderColor: palette.brandBorder,
              }}
            >
              <TextWidget
                text="VAULT"
                style={{
                  fontSize: 9,
                  fontWeight: '900',
                  color: palette.brandText,
                  letterSpacing: 0.5,
                }}
              />
            </FlexWidget>

            <FlexWidget
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                backgroundColor: palette.pillBg,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 1,
                borderColor: palette.pillBorder,
              }}
              clickAction="TOGGLE_WIDGET_PRIVACY"
            >
              <SvgWidget svg={eyeIconSvg} style={{ width: 13, height: 13 }} />
            </FlexWidget>
          </FlexWidget>

          {/* Amount & Subtext */}
          <FlexWidget
            style={{
              width: 'match_parent',
              flexDirection: 'column',
              justifyContent: 'center',
            }}
          >
            <TextWidget
              text={spentAmountText}
              style={{
                fontSize: Math.round(16 * scale),
                fontWeight: '900',
                color: isMasked ? palette.textPrimary : gaugeColor,
                adjustsFontSizeToFit: true,
              }}
              maxLines={1}
              truncate="END"
            />
            <TextWidget
              text={subAmountText}
              style={{
                fontSize: Math.round(9 * scale),
                fontWeight: '700',
                color: palette.textMuted,
                adjustsFontSizeToFit: true,
              }}
              maxLines={1}
              truncate="END"
            />
          </FlexWidget>

          {/* Footer */}
          <TextWidget
            text={footerText}
            style={{
              fontSize: 8,
              fontWeight: '800',
              color: palette.textPrimary,
              letterSpacing: 0.6,
            }}
            maxLines={1}
            truncate="END"
          />
        </FlexWidget>
      </FlexWidget>
    );
  }

  // STANDARD 2×2 / SQUARE / TALL LAYOUT
  return (
    <FlexWidget
      style={{
        width: 'match_parent',
        height: 'match_parent',
        backgroundColor: palette.cardBg,
        borderRadius: 24,
        padding: Math.min(Math.max(Math.round(10 * scale), 10), 16),
        flexDirection: 'column',
        justifyContent: 'flex-start',
        alignItems: 'center',
        borderWidth: 1,
        borderColor: palette.cardBorder,
      }}
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'vaultpace://home' }}
    >
      {/* 1. TOP ROW: Brand Tag + Privacy Eye Toggle */}
      <FlexWidget
        style={{
          width: 'match_parent',
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 4,
        }}
      >
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: palette.brandBg,
            borderRadius: 8,
            paddingHorizontal: 6,
            paddingVertical: 3,
            borderWidth: 1,
            borderColor: palette.brandBorder,
          }}
        >
          <TextWidget
            text="VAULT"
            style={{
              fontSize: 9,
              fontWeight: '900',
              color: palette.brandText,
              letterSpacing: 0.5,
            }}
          />
        </FlexWidget>

        <FlexWidget
          style={{
            width: 22,
            height: 22,
            borderRadius: 11,
            backgroundColor: palette.pillBg,
            alignItems: 'center',
            justifyContent: 'center',
            borderWidth: 1,
            borderColor: palette.pillBorder,
          }}
          clickAction="TOGGLE_WIDGET_PRIVACY"
        >
          <SvgWidget svg={eyeIconSvg} style={{ width: 13, height: 13 }} />
        </FlexWidget>
      </FlexWidget>

      {/* 2. CENTER ARC GAUGE WITH OVERLAPPING READOUT */}
      <FlexWidget
        style={{
          width: 'match_parent',
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <OverlapWidget
          style={{
            width: 'match_parent',
            height: 'match_parent',
          }}
        >
          <SvgWidget
            svg={gaugeSvg}
            style={{
              width: 'match_parent',
              height: 'match_parent',
            }}
          />

          <FlexWidget
            style={{
              width: 'match_parent',
              height: 'match_parent',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'flex-end',
              paddingBottom: 4,
            }}
          >
            <TextWidget
              text={spentAmountText}
              style={{
                fontSize: Math.round(16 * scale),
                fontWeight: '900',
                color: isMasked ? palette.textPrimary : gaugeColor,
                textAlign: 'center',
                adjustsFontSizeToFit: true,
              }}
              maxLines={1}
              truncate="END"
            />
            <TextWidget
              text="SPENT"
              style={{
                fontSize: Math.round(8 * scale),
                fontWeight: '700',
                color: palette.textSubtle,
                letterSpacing: 0.8,
                textAlign: 'center',
              }}
            />
            <TextWidget
              text={subAmountText}
              style={{
                fontSize: Math.round(9 * scale),
                fontWeight: '700',
                color: palette.textMuted,
                textAlign: 'center',
                adjustsFontSizeToFit: true,
              }}
              maxLines={1}
              truncate="END"
            />
          </FlexWidget>
        </OverlapWidget>
      </FlexWidget>

      {/* 3. FOOTER: Tracking Days Left in Month */}
      <FlexWidget
        style={{
          width: 'match_parent',
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: 4,
        }}
      >
        <TextWidget
          text={footerText}
          style={{
            fontSize: Math.round(9 * scale),
            fontWeight: '800',
            color: palette.textPrimary,
            letterSpacing: 0.8,
            textAlign: 'center',
          }}
          maxLines={1}
          truncate="END"
        />
      </FlexWidget>
    </FlexWidget>
  );
}
