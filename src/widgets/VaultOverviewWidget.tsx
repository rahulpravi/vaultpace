import React from 'react';
import { FlexWidget, TextWidget, SvgWidget } from 'react-native-android-widget';
import { WidgetSnapshot } from './widgetSync';

export interface VaultOverviewWidgetProps {
  snapshot: WidgetSnapshot;
}

function formatWidgetCurrency(cents: number, symbol: string): string {
  const isNegative = cents < 0;
  const absAmount = Math.abs(cents) / 100;
  const formatted = absAmount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${isNegative ? '-' : ''}${symbol}${formatted}`;
}

const EYE_OPEN_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#94A3B8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z"/>
  <circle cx="12" cy="12" r="3"/>
</svg>`;

const EYE_OFF_SVG = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#10B981" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  <path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/>
  <path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/>
  <path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/>
  <line x1="2" x2="22" y1="2" y2="22"/>
</svg>`;

export function VaultOverviewWidget({ snapshot }: VaultOverviewWidgetProps) {
  const isMasked = Boolean(snapshot?.isPrivacyMasked);
  const symbol = snapshot?.currencySymbol || '₹';

  // Monthly Cap pacing & progress calculation
  const monthlyCap = snapshot?.monthlyCap || 0;
  const monthlySpent = snapshot?.monthlySpent || 0;
  const hasCap = monthlyCap > 0;
  const spentPercent = hasCap ? Math.round((monthlySpent / monthlyCap) * 100) : 0;
  const progressPercent = Math.min(Math.max(spentPercent, 0), 100);

  // Status color: Emerald <80%, Amber >=80%, Coral Red >=100%
  let barColor: '#10B981' | '#F59E0B' | '#EF4444' = '#10B981';
  if (spentPercent >= 100) {
    barColor = '#EF4444';
  } else if (spentPercent >= 80) {
    barColor = '#F59E0B';
  } else {
    barColor = '#10B981';
  }

  // Value readouts
  const netWorthDisplay = isMasked
    ? `${symbol} ••••••`
    : formatWidgetCurrency(snapshot?.netWorth || 0, symbol);

  const todayDisplay = isMasked
    ? `TODAY: -${symbol} ••••••`
    : snapshot?.todaySpent && snapshot.todaySpent > 0
    ? `TODAY: -${formatWidgetCurrency(snapshot.todaySpent, symbol).replace(/^-/, '')}`
    : `TODAY: ${symbol}0.00`;

  const capTextDisplay = isMasked
    ? `${symbol} •••••• / ${symbol} •••••• (${spentPercent}%)`
    : hasCap
    ? `${formatWidgetCurrency(monthlySpent, symbol)} / ${formatWidgetCurrency(monthlyCap, symbol)} (${spentPercent}%)`
    : `${formatWidgetCurrency(monthlySpent, symbol)} spent (No Cap)`;

  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#0B0F19',
        borderRadius: 22,
        padding: 14,
        flexDirection: 'column',
        justifyContent: 'space-between',
        borderWidth: 1,
        borderColor: '#1E293B',
      }}
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'vaultpace://home' }}
    >
      {/* 1. TOP ROW: Brand + Today's Spend + Privacy Eye Toggle */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          width: 'match_parent',
        }}
      >
        {/* Brand Pill */}
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: '#131B2E',
            borderRadius: 10,
            paddingHorizontal: 8,
            paddingVertical: 4,
            borderWidth: 1,
            borderColor: '#1E293B',
          }}
        >
          <TextWidget
            text="VAULTPACE"
            style={{
              fontSize: 10,
              fontWeight: '900',
              color: '#10B981',
              letterSpacing: 0.6,
            }}
          />
        </FlexWidget>

        {/* Right side: Today Pill + Privacy Eye Button */}
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexGap: 8,
          }}
        >
          {/* Today Pill */}
          <FlexWidget
            style={{
              backgroundColor: '#131B2E',
              borderRadius: 10,
              paddingHorizontal: 8,
              paddingVertical: 4,
              borderWidth: 1,
              borderColor: '#1E293B',
            }}
          >
            <TextWidget
              text={todayDisplay}
              style={{
                fontSize: 10,
                fontWeight: '700',
                color: isMasked ? '#94A3B8' : snapshot?.todaySpent ? '#EF4444' : '#10B981',
              }}
            />
          </FlexWidget>

          {/* Privacy Eye Toggle Button */}
          <FlexWidget
            style={{
              backgroundColor: isMasked ? '#132822' : '#131B2E',
              borderRadius: 10,
              padding: 5,
              borderWidth: 1,
              borderColor: isMasked ? 'rgba(16, 185, 129, 0.4)' : '#1E293B',
              alignItems: 'center',
              justifyContent: 'center',
            }}
            clickAction="TOGGLE_WIDGET_PRIVACY"
          >
            <SvgWidget
              svg={isMasked ? EYE_OFF_SVG : EYE_OPEN_SVG}
              style={{
                width: 16,
                height: 16,
              }}
            />
          </FlexWidget>
        </FlexWidget>
      </FlexWidget>

      {/* 2. MIDDLE SECTION: Bold Net Worth + Monthly Cap Progress Bar */}
      <FlexWidget
        style={{
          flexDirection: 'column',
          width: 'match_parent',
          marginVertical: 4,
        }}
      >
        {/* Net Worth Readout */}
        <FlexWidget
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            flexGap: 6,
          }}
        >
          <TextWidget
            text="NET WORTH"
            style={{
              fontSize: 10,
              fontWeight: '700',
              color: '#64748B',
              letterSpacing: 0.5,
            }}
          />
          <TextWidget
            text={netWorthDisplay}
            style={{
              fontSize: 20,
              fontWeight: '900',
              color: '#FFFFFF',
              letterSpacing: -0.3,
            }}
          />
        </FlexWidget>

        {/* Progress Bar & Spending Readout */}
        <FlexWidget
          style={{
            flexDirection: 'column',
            marginTop: 6,
            width: 'match_parent',
          }}
        >
          {/* Progress Bar Track */}
          <FlexWidget
            style={{
              height: 5,
              width: 'match_parent',
              backgroundColor: '#1E293B',
              borderRadius: 3,
              flexDirection: 'row',
              overflow: 'hidden',
            }}
          >
            <FlexWidget
              style={{
                height: 5,
                flex: Math.max(progressPercent, progressPercent > 0 ? 2 : 0),
                backgroundColor: barColor,
                borderRadius: 3,
              }}
            />
            <FlexWidget
              style={{
                height: 5,
                flex: Math.max(100 - progressPercent, 0),
              }}
            />
          </FlexWidget>

          {/* Progress Subtitle */}
          <FlexWidget
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              marginTop: 4,
            }}
          >
            <TextWidget
              text="Monthly Cap"
              style={{
                fontSize: 9,
                fontWeight: '600',
                color: '#64748B',
              }}
            />
            <TextWidget
              text={capTextDisplay}
              style={{
                fontSize: 9,
                fontWeight: '700',
                color: barColor,
              }}
            />
          </FlexWidget>
        </FlexWidget>
      </FlexWidget>

      {/* 3. BOTTOM ROW: 1-Tap Expense & Income Quick Launch Pills */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'flex-end',
          flexGap: 8,
          width: 'match_parent',
        }}
      >
        <FlexWidget
          style={{
            backgroundColor: '#1E1B2E',
            borderRadius: 11,
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderWidth: 1,
            borderColor: 'rgba(239, 68, 68, 0.35)',
          }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'vaultpace://add?mode=expense' }}
        >
          <TextWidget
            text="- Expense"
            style={{
              fontSize: 11,
              fontWeight: '700',
              color: '#EF4444',
            }}
          />
        </FlexWidget>

        <FlexWidget
          style={{
            backgroundColor: '#132822',
            borderRadius: 11,
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderWidth: 1,
            borderColor: 'rgba(16, 185, 129, 0.35)',
          }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'vaultpace://add?mode=income' }}
        >
          <TextWidget
            text="+ Income"
            style={{
              fontSize: 11,
              fontWeight: '700',
              color: '#10B981',
            }}
          />
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}
