import React from 'react';
import { FlexWidget, TextWidget, SvgWidget } from 'react-native-android-widget';
import { WidgetSnapshot } from './widgetSync';
import { getWidgetPalette } from './widgetTheme';

export interface VaultActionsWidgetProps {
  snapshot?: WidgetSnapshot;
  width?: number;
  height?: number;
}

/**
 * VaultActionsWidget (Responsive Smartwatch Quick Actions)
 * 100% Private 1-tap pill shortcut list for Expense, Income, Debts & Ledger.
 * Displays zero balance data, adapts to Dark/Light theme, and switches
 * between 4-row vertical stack, 2×2 grid, and 4-column compact bar based on aspect ratio.
 */
export function VaultActionsWidget({ snapshot, width = 160, height = 160 }: VaultActionsWidgetProps) {
  const palette = getWidgetPalette(snapshot?.theme);

  const baseDimension = Math.min(width, height);
  const scale = Math.min(Math.max(baseDimension / 160, 0.78), 1.8);
  const isWide = width > height * 1.45;
  const isCompactBar = isWide && height < 95;

  // 4 Core Action SVG Icons
  const expenseIconSvg = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
    <line x1="5" y1="12" x2="19" y2="12"/>
  </svg>`;

  const incomeIconSvg = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
    <line x1="12" y1="5" x2="12" y2="19"/>
    <line x1="5" y1="12" x2="19" y2="12"/>
  </svg>`;

  const debtsIconSvg = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="m16 3 4 4-4 4"/>
    <path d="M20 7H4"/>
    <path d="m8 21-4-4 4-4"/>
    <path d="M4 17h16"/>
  </svg>`;

  const ledgerIconSvg = `<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
    <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1-2.5-2.5Z"/>
    <path d="M6 6h10"/>
    <path d="M6 10h10"/>
    <path d="M6 14h6"/>
  </svg>`;

  const iconBadgeSize = Math.max(Math.round(20 * scale), 18);
  const iconBadgeRadius = Math.round(iconBadgeSize / 2);

  // 1. COMPACT 4-COLUMN ACTION BAR (Wide & Very Short: height < 95)
  if (isCompactBar) {
    return (
      <FlexWidget
        style={{
          width: 'match_parent',
          height: 'match_parent',
          backgroundColor: palette.cardBg,
          borderRadius: 24,
          paddingHorizontal: 8,
          paddingVertical: 6,
          flexDirection: 'row',
          alignItems: 'center',
          borderWidth: 1,
          borderColor: palette.cardBorder,
        }}
      >
        {/* Expense */}
        <FlexWidget
          style={{
            flex: 1,
            height: 'match_parent',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: palette.pillBg,
            borderRadius: 14,
            paddingVertical: 4,
            borderWidth: 1,
            borderColor: palette.pillBorder,
          }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'vaultpace://add?mode=expense' }}
        >
          <FlexWidget
            style={{
              width: iconBadgeSize,
              height: iconBadgeSize,
              borderRadius: iconBadgeRadius,
              backgroundColor: palette.coral,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 2,
            }}
          >
            <SvgWidget svg={expenseIconSvg} style={{ width: 10, height: 10 }} />
          </FlexWidget>
          <TextWidget
            text="Expense"
            style={{ fontSize: 8, fontWeight: '700', color: palette.textPrimary }}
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
            borderRadius: 14,
            paddingVertical: 4,
            borderWidth: 1,
            borderColor: palette.pillBorder,
          }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'vaultpace://add?mode=income' }}
        >
          <FlexWidget
            style={{
              width: iconBadgeSize,
              height: iconBadgeSize,
              borderRadius: iconBadgeRadius,
              backgroundColor: palette.emerald,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 2,
            }}
          >
            <SvgWidget svg={incomeIconSvg} style={{ width: 10, height: 10 }} />
          </FlexWidget>
          <TextWidget
            text="Income"
            style={{ fontSize: 8, fontWeight: '700', color: palette.textPrimary }}
            maxLines={1}
            truncate="END"
          />
        </FlexWidget>

        <FlexWidget style={{ width: 6, height: 'match_parent' }} />

        {/* Debts */}
        <FlexWidget
          style={{
            flex: 1,
            height: 'match_parent',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: palette.pillBg,
            borderRadius: 14,
            paddingVertical: 4,
            borderWidth: 1,
            borderColor: palette.pillBorder,
          }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'vaultpace://debts' }}
        >
          <FlexWidget
            style={{
              width: iconBadgeSize,
              height: iconBadgeSize,
              borderRadius: iconBadgeRadius,
              backgroundColor: palette.amber,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 2,
            }}
          >
            <SvgWidget svg={debtsIconSvg} style={{ width: 10, height: 10 }} />
          </FlexWidget>
          <TextWidget
            text="Debts"
            style={{ fontSize: 8, fontWeight: '700', color: palette.textPrimary }}
            maxLines={1}
            truncate="END"
          />
        </FlexWidget>

        <FlexWidget style={{ width: 6, height: 'match_parent' }} />

        {/* Ledger */}
        <FlexWidget
          style={{
            flex: 1,
            height: 'match_parent',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: palette.pillBg,
            borderRadius: 14,
            paddingVertical: 4,
            borderWidth: 1,
            borderColor: palette.pillBorder,
          }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'vaultpace://ledger' }}
        >
          <FlexWidget
            style={{
              width: iconBadgeSize,
              height: iconBadgeSize,
              borderRadius: iconBadgeRadius,
              backgroundColor: palette.indigo,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 2,
            }}
          >
            <SvgWidget svg={ledgerIconSvg} style={{ width: 10, height: 10 }} />
          </FlexWidget>
          <TextWidget
            text="Ledger"
            style={{ fontSize: 8, fontWeight: '700', color: palette.textPrimary }}
            maxLines={1}
            truncate="END"
          />
        </FlexWidget>
      </FlexWidget>
    );
  }

  // 2. 2×2 PILL GRID (Wide & Medium: width > height * 1.45)
  if (isWide) {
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
      >
        {/* Header */}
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
          <TextWidget
            text="QUICK ACTIONS"
            style={{
              fontSize: 8,
              fontWeight: '800',
              color: palette.textSubtle,
              letterSpacing: 0.8,
            }}
          />
        </FlexWidget>

        {/* Grid Wrapper */}
        <FlexWidget
          style={{
            width: 'match_parent',
            height: 'match_parent',
            flex: 1,
            flexDirection: 'column',
          }}
        >
          {/* Grid Row 1: Expense + Income */}
          <FlexWidget
            style={{
              width: 'match_parent',
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <FlexWidget
              style={{
                flex: 1,
                height: 'match_parent',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: palette.pillBg,
                borderRadius: 14,
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderWidth: 1,
                borderColor: palette.pillBorder,
              }}
              clickAction="OPEN_URI"
              clickActionData={{ uri: 'vaultpace://add?mode=expense' }}
            >
              <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <FlexWidget
                  style={{
                    width: iconBadgeSize,
                    height: iconBadgeSize,
                    borderRadius: iconBadgeRadius,
                    backgroundColor: palette.coral,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <SvgWidget svg={expenseIconSvg} style={{ width: 10, height: 10 }} />
                </FlexWidget>
                <TextWidget
                  text="Expense"
                  style={{
                    fontSize: Math.round(10.5 * scale),
                    fontWeight: '700',
                    color: palette.textPrimary,
                    marginLeft: 6,
                  }}
                  maxLines={1}
                  truncate="END"
                />
              </FlexWidget>
              <TextWidget text="›" style={{ fontSize: 12, fontWeight: '800', color: palette.chevronColor }} />
            </FlexWidget>

            {/* Spacer */}
            <FlexWidget style={{ width: 8, height: 'match_parent' }} />

            <FlexWidget
              style={{
                flex: 1,
                height: 'match_parent',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: palette.pillBg,
                borderRadius: 14,
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderWidth: 1,
                borderColor: palette.pillBorder,
              }}
              clickAction="OPEN_URI"
              clickActionData={{ uri: 'vaultpace://add?mode=income' }}
            >
              <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <FlexWidget
                  style={{
                    width: iconBadgeSize,
                    height: iconBadgeSize,
                    borderRadius: iconBadgeRadius,
                    backgroundColor: palette.emerald,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <SvgWidget svg={incomeIconSvg} style={{ width: 10, height: 10 }} />
                </FlexWidget>
                <TextWidget
                  text="Income"
                  style={{
                    fontSize: Math.round(10.5 * scale),
                    fontWeight: '700',
                    color: palette.textPrimary,
                    marginLeft: 6,
                  }}
                  maxLines={1}
                  truncate="END"
                />
              </FlexWidget>
              <TextWidget text="›" style={{ fontSize: 12, fontWeight: '800', color: palette.chevronColor }} />
            </FlexWidget>
          </FlexWidget>

          {/* Row Spacer */}
          <FlexWidget style={{ width: 'match_parent', height: 8 }} />

          {/* Grid Row 2: Debts + Ledger */}
          <FlexWidget
            style={{
              width: 'match_parent',
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
            }}
          >
            <FlexWidget
              style={{
                flex: 1,
                height: 'match_parent',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: palette.pillBg,
                borderRadius: 14,
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderWidth: 1,
                borderColor: palette.pillBorder,
              }}
              clickAction="OPEN_URI"
              clickActionData={{ uri: 'vaultpace://debts' }}
            >
              <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <FlexWidget
                  style={{
                    width: iconBadgeSize,
                    height: iconBadgeSize,
                    borderRadius: iconBadgeRadius,
                    backgroundColor: palette.amber,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <SvgWidget svg={debtsIconSvg} style={{ width: 10, height: 10 }} />
                </FlexWidget>
                <TextWidget
                  text="Debts"
                  style={{
                    fontSize: Math.round(10.5 * scale),
                    fontWeight: '700',
                    color: palette.textPrimary,
                    marginLeft: 6,
                  }}
                  maxLines={1}
                  truncate="END"
                />
              </FlexWidget>
              <TextWidget text="›" style={{ fontSize: 12, fontWeight: '800', color: palette.chevronColor }} />
            </FlexWidget>

            {/* Spacer */}
            <FlexWidget style={{ width: 8, height: 'match_parent' }} />

            <FlexWidget
              style={{
                flex: 1,
                height: 'match_parent',
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: palette.pillBg,
                borderRadius: 14,
                paddingHorizontal: 8,
                paddingVertical: 4,
                borderWidth: 1,
                borderColor: palette.pillBorder,
              }}
              clickAction="OPEN_URI"
              clickActionData={{ uri: 'vaultpace://ledger' }}
            >
              <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
                <FlexWidget
                  style={{
                    width: iconBadgeSize,
                    height: iconBadgeSize,
                    borderRadius: iconBadgeRadius,
                    backgroundColor: palette.indigo,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <SvgWidget svg={ledgerIconSvg} style={{ width: 10, height: 10 }} />
                </FlexWidget>
                <TextWidget
                  text="Ledger"
                  style={{
                    fontSize: Math.round(10.5 * scale),
                    fontWeight: '700',
                    color: palette.textPrimary,
                    marginLeft: 6,
                  }}
                  maxLines={1}
                  truncate="END"
                />
              </FlexWidget>
              <TextWidget text="›" style={{ fontSize: 12, fontWeight: '800', color: palette.chevronColor }} />
            </FlexWidget>
          </FlexWidget>
        </FlexWidget>
      </FlexWidget>
    );
  }

  // 3. STANDARD / SQUARE / TALL 4-ROW PILL STACK LAYOUT
  const pillPaddingV = Math.max(Math.round(4 * scale), 4);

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
    >
      {/* Top Header */}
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

        <TextWidget
          text="QUICK ACTIONS"
          style={{
            fontSize: 8,
            fontWeight: '800',
            color: palette.textSubtle,
            letterSpacing: 0.8,
          }}
        />
      </FlexWidget>

      {/* Pills Container */}
      <FlexWidget
        style={{
          width: 'match_parent',
          height: 'match_parent',
          flex: 1,
          flexDirection: 'column',
        }}
      >
        {/* Pill 1: + Add Expense */}
        <FlexWidget
          style={{
            width: 'match_parent',
            flex: 1,
            backgroundColor: palette.pillBg,
            borderWidth: 1,
            borderColor: palette.pillBorder,
            borderRadius: 14,
            paddingHorizontal: 8,
            paddingVertical: pillPaddingV,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'vaultpace://add?mode=expense' }}
        >
          <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
            <FlexWidget
              style={{
                width: iconBadgeSize,
                height: iconBadgeSize,
                borderRadius: iconBadgeRadius,
                backgroundColor: palette.coral,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <SvgWidget svg={expenseIconSvg} style={{ width: 10, height: 10 }} />
            </FlexWidget>
            <TextWidget
              text="Add Expense"
              style={{
                fontSize: Math.round(11 * scale),
                fontWeight: '700',
                color: palette.textPrimary,
                marginLeft: 8,
              }}
              maxLines={1}
              truncate="END"
            />
          </FlexWidget>
          <TextWidget
            text="›"
            style={{
              fontSize: 13,
              fontWeight: '800',
              color: palette.chevronColor,
            }}
          />
        </FlexWidget>

        {/* Fixed Spacer 6dp */}
        <FlexWidget style={{ width: 'match_parent', height: 6 }} />

        {/* Pill 2: + Add Income */}
        <FlexWidget
          style={{
            width: 'match_parent',
            flex: 1,
            backgroundColor: palette.pillBg,
            borderWidth: 1,
            borderColor: palette.pillBorder,
            borderRadius: 14,
            paddingHorizontal: 8,
            paddingVertical: pillPaddingV,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'vaultpace://add?mode=income' }}
        >
          <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
            <FlexWidget
              style={{
                width: iconBadgeSize,
                height: iconBadgeSize,
                borderRadius: iconBadgeRadius,
                backgroundColor: palette.emerald,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <SvgWidget svg={incomeIconSvg} style={{ width: 10, height: 10 }} />
            </FlexWidget>
            <TextWidget
              text="Add Income"
              style={{
                fontSize: Math.round(11 * scale),
                fontWeight: '700',
                color: palette.textPrimary,
                marginLeft: 8,
              }}
              maxLines={1}
              truncate="END"
            />
          </FlexWidget>
          <TextWidget
            text="›"
            style={{
              fontSize: 13,
              fontWeight: '800',
              color: palette.chevronColor,
            }}
          />
        </FlexWidget>

        {/* Fixed Spacer 6dp */}
        <FlexWidget style={{ width: 'match_parent', height: 6 }} />

        {/* Pill 3: Debts & IOUs */}
        <FlexWidget
          style={{
            width: 'match_parent',
            flex: 1,
            backgroundColor: palette.pillBg,
            borderWidth: 1,
            borderColor: palette.pillBorder,
            borderRadius: 14,
            paddingHorizontal: 8,
            paddingVertical: pillPaddingV,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'vaultpace://debts' }}
        >
          <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
            <FlexWidget
              style={{
                width: iconBadgeSize,
                height: iconBadgeSize,
                borderRadius: iconBadgeRadius,
                backgroundColor: palette.amber,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <SvgWidget svg={debtsIconSvg} style={{ width: 10, height: 10 }} />
            </FlexWidget>
            <TextWidget
              text="Debts & IOUs"
              style={{
                fontSize: Math.round(11 * scale),
                fontWeight: '700',
                color: palette.textPrimary,
                marginLeft: 8,
              }}
              maxLines={1}
              truncate="END"
            />
          </FlexWidget>
          <TextWidget
            text="›"
            style={{
              fontSize: 13,
              fontWeight: '800',
              color: palette.chevronColor,
            }}
          />
        </FlexWidget>

        {/* Fixed Spacer 6dp */}
        <FlexWidget style={{ width: 'match_parent', height: 6 }} />

        {/* Pill 4: Audit Ledger */}
        <FlexWidget
          style={{
            width: 'match_parent',
            flex: 1,
            backgroundColor: palette.pillBg,
            borderWidth: 1,
            borderColor: palette.pillBorder,
            borderRadius: 14,
            paddingHorizontal: 8,
            paddingVertical: pillPaddingV,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'vaultpace://ledger' }}
        >
          <FlexWidget style={{ flexDirection: 'row', alignItems: 'center', flex: 1 }}>
            <FlexWidget
              style={{
                width: iconBadgeSize,
                height: iconBadgeSize,
                borderRadius: iconBadgeRadius,
                backgroundColor: palette.indigo,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <SvgWidget svg={ledgerIconSvg} style={{ width: 10, height: 10 }} />
            </FlexWidget>
            <TextWidget
              text="Audit Ledger"
              style={{
                fontSize: Math.round(11 * scale),
                fontWeight: '700',
                color: palette.textPrimary,
                marginLeft: 8,
              }}
              maxLines={1}
              truncate="END"
            />
          </FlexWidget>
          <TextWidget
            text="›"
            style={{
              fontSize: 13,
              fontWeight: '800',
              color: palette.chevronColor,
            }}
          />
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}
