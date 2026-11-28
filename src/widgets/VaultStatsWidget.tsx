import React from 'react';
import { FlexWidget, TextWidget, SvgWidget } from 'react-native-android-widget';
import { WidgetSnapshot, formatCompactCurrency } from './widgetSync';
import { getWidgetPalette } from './widgetTheme';

export interface VaultStatsWidgetProps {
  snapshot: WidgetSnapshot;
  width?: number;
  height?: number;
}

/**
 * VaultStatsWidget (Responsive Smartwatch Stats Grid)
 * Bento grid layout of Net Worth, Spent, Income & Net IOUs.
 * Adapts to Dark / Light theme and dynamically switches to a 4-column row when resized wide.
 */
export function VaultStatsWidget({ snapshot, width = 160, height = 160 }: VaultStatsWidgetProps) {
  const isMasked = Boolean(snapshot?.isPrivacyMasked);
  const symbol = snapshot?.currencySymbol || '₹';
  const palette = getWidgetPalette(snapshot?.theme);

  const baseDimension = Math.min(width, height);
  const scale = Math.min(Math.max(baseDimension / 160, 0.78), 1.8);
  const isWideRow = width > height * 1.6;

  // Readouts
  const netWorthDisplay = isMasked
    ? `${symbol} •••`
    : formatCompactCurrency(snapshot?.netWorth || 0, symbol);

  const spentDisplay = isMasked
    ? `-${symbol} •••`
    : `-${formatCompactCurrency(snapshot?.monthlySpent || 0, symbol)}`;

  const incomeDisplay = isMasked
    ? `+${symbol} •••`
    : `+${formatCompactCurrency(snapshot?.monthlyIncome || 0, symbol)}`;

  const netDebtCents = snapshot?.netDebt || 0;
  const debtSign = netDebtCents > 0 ? '+' : netDebtCents < 0 ? '-' : '';
  const debtDisplay = isMasked
    ? `±${symbol} •••`
    : `${debtSign}${formatCompactCurrency(Math.abs(netDebtCents), symbol)}`;

  // SVG Icons
  const netWorthIconSvg = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="${palette.emerald}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1"/>
    <path d="M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4"/>
  </svg>`;

  const spentIconSvg = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="${palette.coral}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="m19 15-6 6-4-4-5 5"/>
    <path d="m14 15 5 0 0 5"/>
  </svg>`;

  const incomeIconSvg = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="${palette.indigo}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="m19 9-6-6-4 4-5-5"/>
    <path d="m14 9 5 0 0-5"/>
  </svg>`;

  const debtIconSvg = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="${palette.amber}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="m16 3 4 4-4 4"/>
    <path d="M20 7H4"/>
    <path d="m8 21-4-4 4-4"/>
    <path d="M4 17h16"/>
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

  // 4-COLUMN HORIZONTAL ROW LAYOUT (Wide & Short)
  if (isWideRow) {
    return (
      <FlexWidget
        style={{
          width: 'match_parent',
          height: 'match_parent',
          backgroundColor: palette.cardBg,
          borderRadius: 24,
          padding: Math.round(8 * scale),
          flexDirection: 'column',
          justifyContent: 'space-between',
          borderWidth: 1,
          borderColor: palette.cardBorder,
        }}
        clickAction="OPEN_URI"
        clickActionData={{ uri: 'vaultpace://home' }}
      >
        {/* Header */}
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
              backgroundColor: palette.brandBg,
              borderRadius: 8,
              paddingHorizontal: 6,
              paddingVertical: 2,
              borderWidth: 1,
              borderColor: palette.brandBorder,
            }}
          >
            <TextWidget
              text="VAULT STATS"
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

        {/* 4 Items in a Row */}
        <FlexWidget
          style={{
            width: 'match_parent',
            flexDirection: 'row',
            alignItems: 'center',
            flex: 1,
          }}
        >
          {/* Net Worth */}
          <FlexWidget
            style={{
              flex: 1,
              height: 'match_parent',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: palette.pillBg,
              borderRadius: 12,
              padding: 4,
              borderWidth: 1,
              borderColor: palette.pillBorder,
            }}
          >
            <TextWidget
              text={netWorthDisplay}
              style={{
                fontSize: Math.round(10.5 * scale),
                fontWeight: '800',
                color: palette.textPrimary,
                adjustsFontSizeToFit: true,
              }}
              maxLines={1}
              truncate="END"
            />
            <TextWidget
              text="Net Worth"
              style={{ fontSize: 7, fontWeight: '600', color: palette.textMuted }}
              maxLines={1}
              truncate="END"
            />
          </FlexWidget>

          <FlexWidget style={{ width: 6, height: 'match_parent' }} />

          {/* Spent */}
          <FlexWidget
            style={{
              flex: 1,
              height: 'match_parent',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: palette.pillBg,
              borderRadius: 12,
              padding: 4,
              borderWidth: 1,
              borderColor: palette.pillBorder,
            }}
          >
            <TextWidget
              text={spentDisplay}
              style={{
                fontSize: Math.round(10.5 * scale),
                fontWeight: '800',
                color: palette.coral,
                adjustsFontSizeToFit: true,
              }}
              maxLines={1}
              truncate="END"
            />
            <TextWidget
              text="Spent"
              style={{ fontSize: 7, fontWeight: '600', color: palette.textMuted }}
              maxLines={1}
              truncate="END"
            />
          </FlexWidget>

          <FlexWidget style={{ width: 6, height: 'match_parent' }} />

          {/* Income */}
          <FlexWidget
            style={{
              flex: 1,
              height: 'match_parent',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: palette.pillBg,
              borderRadius: 12,
              padding: 4,
              borderWidth: 1,
              borderColor: palette.pillBorder,
            }}
          >
            <TextWidget
              text={incomeDisplay}
              style={{
                fontSize: Math.round(10.5 * scale),
                fontWeight: '800',
                color: palette.indigo,
                adjustsFontSizeToFit: true,
              }}
              maxLines={1}
              truncate="END"
            />
            <TextWidget
              text="Income"
              style={{ fontSize: 7, fontWeight: '600', color: palette.textMuted }}
              maxLines={1}
              truncate="END"
            />
          </FlexWidget>

          <FlexWidget style={{ width: 6, height: 'match_parent' }} />

          {/* Net IOU */}
          <FlexWidget
            style={{
              flex: 1,
              height: 'match_parent',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: palette.pillBg,
              borderRadius: 12,
              padding: 4,
              borderWidth: 1,
              borderColor: palette.pillBorder,
            }}
          >
            <TextWidget
              text={debtDisplay}
              style={{
                fontSize: Math.round(10.5 * scale),
                fontWeight: '800',
                color: palette.amber,
                adjustsFontSizeToFit: true,
              }}
              maxLines={1}
              truncate="END"
            />
            <TextWidget
              text="Net IOU"
              style={{ fontSize: 7, fontWeight: '600', color: palette.textMuted }}
              maxLines={1}
              truncate="END"
            />
          </FlexWidget>
        </FlexWidget>
      </FlexWidget>
    );
  }

  // BALANCED 2×2 BENTO GRID LAYOUT
  const iconSize = Math.max(Math.round(20 * scale), 16);
  const iconRadius = Math.round(iconSize / 2);
  const iconSvgSize = Math.max(Math.round(11 * scale), 9);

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
          marginBottom: 8,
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

      {/* 2. 2×2 CIRCULAR ICON BENTO GRID */}
      <FlexWidget
        style={{
          width: 'match_parent',
          height: 'match_parent',
          flex: 1,
          flexDirection: 'column',
        }}
      >
        {/* ROW 1: Net Worth + Spent */}
        <FlexWidget
          style={{
            width: 'match_parent',
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          {/* Top-Left: Net Worth */}
          <FlexWidget
            style={{
              flex: 1,
              height: 'match_parent',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: palette.pillBg,
              borderRadius: 14,
              padding: 6,
              borderWidth: 1,
              borderColor: palette.pillBorder,
            }}
          >
            <FlexWidget
              style={{
                width: iconSize,
                height: iconSize,
                borderRadius: iconRadius,
                backgroundColor: palette.emeraldBg,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 3,
              }}
            >
              <SvgWidget svg={netWorthIconSvg} style={{ width: iconSvgSize, height: iconSvgSize }} />
            </FlexWidget>
            <TextWidget
              text={netWorthDisplay}
              style={{
                fontSize: Math.round(11 * scale),
                fontWeight: '800',
                color: palette.textPrimary,
                adjustsFontSizeToFit: true,
                textAlign: 'center',
              }}
              maxLines={1}
              truncate="END"
            />
            <TextWidget
              text="Net Worth"
              style={{
                fontSize: 8,
                fontWeight: '600',
                color: palette.textMuted,
                textAlign: 'center',
              }}
              maxLines={1}
              truncate="END"
            />
          </FlexWidget>

          {/* Fixed Spacer 8dp */}
          <FlexWidget style={{ width: 8, height: 'match_parent' }} />

          {/* Top-Right: Spent */}
          <FlexWidget
            style={{
              flex: 1,
              height: 'match_parent',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: palette.pillBg,
              borderRadius: 14,
              padding: 6,
              borderWidth: 1,
              borderColor: palette.pillBorder,
            }}
          >
            <FlexWidget
              style={{
                width: iconSize,
                height: iconSize,
                borderRadius: iconRadius,
                backgroundColor: palette.coralBg,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 3,
              }}
            >
              <SvgWidget svg={spentIconSvg} style={{ width: iconSvgSize, height: iconSvgSize }} />
            </FlexWidget>
            <TextWidget
              text={spentDisplay}
              style={{
                fontSize: Math.round(11 * scale),
                fontWeight: '800',
                color: palette.coral,
                adjustsFontSizeToFit: true,
                textAlign: 'center',
              }}
              maxLines={1}
              truncate="END"
            />
            <TextWidget
              text="Spent"
              style={{
                fontSize: 8,
                fontWeight: '600',
                color: palette.textMuted,
                textAlign: 'center',
              }}
              maxLines={1}
              truncate="END"
            />
          </FlexWidget>
        </FlexWidget>

        {/* Row Spacer 8dp */}
        <FlexWidget style={{ width: 'match_parent', height: 8 }} />

        {/* ROW 2: Income + Net Debt */}
        <FlexWidget
          style={{
            width: 'match_parent',
            flex: 1,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          {/* Bottom-Left: Income */}
          <FlexWidget
            style={{
              flex: 1,
              height: 'match_parent',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: palette.pillBg,
              borderRadius: 14,
              padding: 6,
              borderWidth: 1,
              borderColor: palette.pillBorder,
            }}
          >
            <FlexWidget
              style={{
                width: iconSize,
                height: iconSize,
                borderRadius: iconRadius,
                backgroundColor: palette.indigoBg,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 3,
              }}
            >
              <SvgWidget svg={incomeIconSvg} style={{ width: iconSvgSize, height: iconSvgSize }} />
            </FlexWidget>
            <TextWidget
              text={incomeDisplay}
              style={{
                fontSize: Math.round(11 * scale),
                fontWeight: '800',
                color: palette.indigo,
                adjustsFontSizeToFit: true,
                textAlign: 'center',
              }}
              maxLines={1}
              truncate="END"
            />
            <TextWidget
              text="Income"
              style={{
                fontSize: 8,
                fontWeight: '600',
                color: palette.textMuted,
                textAlign: 'center',
              }}
              maxLines={1}
              truncate="END"
            />
          </FlexWidget>

          {/* Fixed Spacer 8dp */}
          <FlexWidget style={{ width: 8, height: 'match_parent' }} />

          {/* Bottom-Right: Net IOU */}
          <FlexWidget
            style={{
              flex: 1,
              height: 'match_parent',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: palette.pillBg,
              borderRadius: 14,
              padding: 6,
              borderWidth: 1,
              borderColor: palette.pillBorder,
            }}
          >
            <FlexWidget
              style={{
                width: iconSize,
                height: iconSize,
                borderRadius: iconRadius,
                backgroundColor: palette.amberBg,
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: 3,
              }}
            >
              <SvgWidget svg={debtIconSvg} style={{ width: iconSvgSize, height: iconSvgSize }} />
            </FlexWidget>
            <TextWidget
              text={debtDisplay}
              style={{
                fontSize: Math.round(11 * scale),
                fontWeight: '800',
                color: palette.amber,
                adjustsFontSizeToFit: true,
                textAlign: 'center',
              }}
              maxLines={1}
              truncate="END"
            />
            <TextWidget
              text="Net IOU"
              style={{
                fontSize: 8,
                fontWeight: '600',
                color: palette.textMuted,
                textAlign: 'center',
              }}
              maxLines={1}
              truncate="END"
            />
          </FlexWidget>
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}
