import React from 'react';
import { FlexWidget, TextWidget } from 'react-native-android-widget';

/**
 * VaultQuickAddWidget (4x1 Zero-Exposure Private Bar)
 * Strict primitive rules: FlexWidget, TextWidget only.
 * Shows zero balances. Provides instant 1-tap shortcuts for Expense, Income & Debts.
 */
export function VaultQuickAddWidget() {
  return (
    <FlexWidget
      style={{
        height: 'match_parent',
        width: 'match_parent',
        backgroundColor: '#0B0F19',
        borderRadius: 22,
        paddingHorizontal: 12,
        paddingVertical: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderWidth: 1,
        borderColor: '#1E293B',
      }}
      clickAction="OPEN_URI"
      clickActionData={{ uri: 'vaultpace://home' }}
    >
      {/* Brand Badge */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          backgroundColor: '#131B2E',
          borderRadius: 12,
          paddingHorizontal: 10,
          paddingVertical: 6,
          borderWidth: 1,
          borderColor: '#1E293B',
        }}
      >
        <TextWidget
          text="VAULT"
          style={{
            fontSize: 11,
            fontWeight: '900',
            color: '#10B981',
            letterSpacing: 0.5,
          }}
        />
      </FlexWidget>

      {/* 3 Quick Action Pills */}
      <FlexWidget
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          flexGap: 6,
        }}
      >
        {/* - Expense Pill */}
        <FlexWidget
          style={{
            backgroundColor: '#1E1B2E',
            borderRadius: 12,
            paddingHorizontal: 10,
            paddingVertical: 7,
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

        {/* + Income Pill */}
        <FlexWidget
          style={{
            backgroundColor: '#132822',
            borderRadius: 12,
            paddingHorizontal: 10,
            paddingVertical: 7,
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

        {/* Debts Pill */}
        <FlexWidget
          style={{
            backgroundColor: '#261F18',
            borderRadius: 12,
            paddingHorizontal: 10,
            paddingVertical: 7,
            borderWidth: 1,
            borderColor: 'rgba(245, 158, 11, 0.35)',
          }}
          clickAction="OPEN_URI"
          clickActionData={{ uri: 'vaultpace://debts' }}
        >
          <TextWidget
            text="Debts"
            style={{
              fontSize: 11,
              fontWeight: '700',
              color: '#F59E0B',
            }}
          />
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}
