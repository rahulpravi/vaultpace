import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, Appearance } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { getCurrencySymbol } from '../store/useStore';
import { Account, Budget, Transaction, UserSettings } from '../types';
import { VaultGaugeWidget } from './VaultGaugeWidget';
import { VaultStatsWidget } from './VaultStatsWidget';
import { VaultActionsWidget } from './VaultActionsWidget';
import { VaultQuickAddWidget } from './VaultQuickAddWidget';
import { VaultOverviewWidget } from './VaultOverviewWidget';

export const WIDGET_SNAPSHOT_STORAGE_KEY = '@vaultpace_widget_snapshot';

export interface WidgetSnapshot {
  netWorth: number; // in integer cents
  monthlySpent: number; // in integer cents
  monthlyCap: number; // in integer cents (0 if none)
  monthlyIncome: number; // in integer cents
  netDebt: number; // in integer cents (Lent - Borrowed)
  todaySpent: number; // in integer cents
  daysLeftInMonth: number; // Dynamically computed from current date
  currencySymbol: string;
  isPrivacyMasked: boolean;
  theme: 'dark' | 'light';
  updatedAt?: number;
}

function calculateDefaultDaysLeft(): number {
  const now = new Date();
  const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return Math.max(lastDayOfMonth - now.getDate(), 0);
}

export const DEFAULT_WIDGET_SNAPSHOT: WidgetSnapshot = {
  netWorth: 0,
  monthlySpent: 0,
  monthlyCap: 2500000, // ₹25,000.00
  monthlyIncome: 0,
  netDebt: 0,
  todaySpent: 0,
  daysLeftInMonth: calculateDefaultDaysLeft(),
  currencySymbol: '₹',
  isPrivacyMasked: true,
  theme: 'dark',
  updatedAt: Date.now(),
};

/**
 * Formats integer cents into compact smartwatch representation:
 * e.g., 1050000 cents ($10,500) -> "$10.5k", 125000000 cents -> "$1.2M", 45000 cents -> "$450"
 */
export function formatCompactCurrency(cents: number, symbol: string): string {
  const isNegative = cents < 0;
  const absAmount = Math.abs(cents) / 100;

  let formatted: string;
  if (absAmount >= 1_000_000) {
    formatted = `${(absAmount / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  } else if (absAmount >= 10_000) {
    formatted = `${(absAmount / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  } else if (absAmount >= 1_000) {
    formatted = absAmount.toLocaleString('en-US', { maximumFractionDigits: 0 });
  } else {
    formatted = absAmount.toLocaleString('en-US', {
      minimumFractionDigits: absAmount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    });
  }
  return `${isNegative ? '-' : ''}${symbol}${formatted}`;
}

/**
 * Formats integer cents for the Budget Arc Gauge readout:
 * e.g., 132432 cents -> "1,324.32", 12500000 cents -> "125,000"
 */
export function formatGaugeCurrency(cents: number): string {
  const isNegative = cents < 0;
  const absAmount = Math.abs(cents) / 100;

  let formatted: string;
  if (absAmount >= 100_000) {
    formatted = absAmount.toLocaleString('en-US', { maximumFractionDigits: 0 });
  } else {
    formatted = absAmount.toLocaleString('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  }
  return `${isNegative ? '-' : ''}${formatted}`;
}

/**
 * Reads the latest widget snapshot from AsyncStorage.
 * Guaranteed safe for background/headless tasks without importing full store/SQLite.
 */
export async function getWidgetSnapshot(): Promise<WidgetSnapshot> {
  try {
    const raw = await AsyncStorage.getItem(WIDGET_SNAPSHOT_STORAGE_KEY);
    if (!raw) return DEFAULT_WIDGET_SNAPSHOT;
    const parsed = JSON.parse(raw);
    return {
      netWorth: typeof parsed.netWorth === 'number' ? parsed.netWorth : 0,
      monthlySpent: typeof parsed.monthlySpent === 'number' ? parsed.monthlySpent : 0,
      monthlyCap: typeof parsed.monthlyCap === 'number' ? parsed.monthlyCap : 0,
      monthlyIncome: typeof parsed.monthlyIncome === 'number' ? parsed.monthlyIncome : 0,
      netDebt: typeof parsed.netDebt === 'number' ? parsed.netDebt : 0,
      todaySpent: typeof parsed.todaySpent === 'number' ? parsed.todaySpent : 0,
      daysLeftInMonth:
        typeof parsed.daysLeftInMonth === 'number'
          ? parsed.daysLeftInMonth
          : calculateDefaultDaysLeft(),
      currencySymbol: parsed.currencySymbol || '₹',
      isPrivacyMasked: parsed.isPrivacyMasked !== undefined ? Boolean(parsed.isPrivacyMasked) : true,
      theme: parsed.theme === 'light' ? 'light' : 'dark',
      updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return DEFAULT_WIDGET_SNAPSHOT;
  }
}

/**
 * Saves widget snapshot to AsyncStorage.
 */
export async function saveWidgetSnapshot(snapshot: WidgetSnapshot): Promise<void> {
  try {
    await AsyncStorage.setItem(WIDGET_SNAPSHOT_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Fail silently in headless/background environments
  }
}

/**
 * Computes the lightweight snapshot strictly from store state.
 */
export function computeWidgetSnapshot(state: {
  accounts: Account[];
  transactions: Transaction[];
  budgets: Budget[];
  settings: UserSettings;
}): WidgetSnapshot {
  // 1. Calculate Net Worth
  const netWorth = (state.accounts || []).reduce((sum, a) => sum + (a.current_balance || 0), 0);

  // 2. Today, Monthly spending, Monthly income & Net Debts
  const todayStr = new Date().toISOString().split('T')[0];
  const currentMonthStr = todayStr.slice(0, 7);

  let todaySpent = 0;
  let monthlySpent = 0;
  let monthlyIncome = 0;
  let totalLent = 0;
  let totalBorrowed = 0;

  for (const t of state.transactions || []) {
    // Active unsettled debts: Lent - Borrowed
    if (t.transaction_type === 'lend' && !t.is_settled && !t.is_settlement) {
      totalLent += t.amount;
    } else if (t.transaction_type === 'borrow' && !t.is_settled && !t.is_settlement) {
      totalBorrowed += t.amount;
    }

    if (t.is_settlement || t.notes?.toLowerCase().startsWith('settled:')) continue;

    if (t.transaction_type === 'expense') {
      if (t.transaction_date === todayStr) {
        todaySpent += t.amount;
      }
      if (t.transaction_date && t.transaction_date.startsWith(currentMonthStr)) {
        monthlySpent += t.amount;
      }
    } else if (t.transaction_type === 'income') {
      if (t.transaction_date && t.transaction_date.startsWith(currentMonthStr)) {
        monthlyIncome += t.amount;
      }
    }
  }

  const netDebt = totalLent - totalBorrowed;

  // 3. Days left in current calendar month
  const daysLeftInMonth = calculateDefaultDaysLeft();

  // 4. Monthly Budget Cap
  const targetBudget =
    (state.budgets || []).find((b) => b.id === 'b-1' || b.period_type === 'monthly') ||
    state.budgets?.[0];
  const monthlyCap = targetBudget?.amount_limit || 0;

  // 5. Currency Symbol
  const currencySymbol = getCurrencySymbol(state.settings?.default_currency);

  // 6. Privacy Mask preference (Default ON)
  const isPrivacyMasked =
    state.settings?.mask_widget_balances !== undefined
      ? Boolean(state.settings.mask_widget_balances)
      : true;

  // 7. Active Theme Resolution (System / Light / Dark)
  const themeMode = state.settings?.theme_mode || 'system';
  const isDark =
    themeMode === 'dark'
      ? true
      : themeMode === 'light'
      ? false
      : Appearance.getColorScheme() === 'dark';
  const theme: 'dark' | 'light' = isDark ? 'dark' : 'light';

  return {
    netWorth,
    monthlySpent,
    monthlyCap,
    monthlyIncome,
    netDebt,
    todaySpent,
    daysLeftInMonth,
    currencySymbol,
    isPrivacyMasked,
    theme,
    updatedAt: Date.now(),
  };
}

/**
 * Synchronizes widgets from store:
 * 1. Writes latest snapshot to AsyncStorage
 * 2. On Android, requests native widget updates for all registered widgets,
 *    passing responsive width and height dimensions from widgetInfo.
 */
export async function syncWidgetsFromStore(state: {
  accounts: Account[];
  transactions: Transaction[];
  budgets: Budget[];
  settings: UserSettings;
}): Promise<void> {
  try {
    const snapshot = computeWidgetSnapshot(state);
    await saveWidgetSnapshot(snapshot);

    if (Platform.OS !== 'android') return;

    await Promise.allSettled([
      requestWidgetUpdate({
        widgetName: 'VaultGaugeWidget',
        renderWidget: (widgetInfo) =>
          VaultGaugeWidget({
            snapshot,
            width: widgetInfo.width,
            height: widgetInfo.height,
          }),
      }),
      requestWidgetUpdate({
        widgetName: 'VaultStatsWidget',
        renderWidget: (widgetInfo) =>
          VaultStatsWidget({
            snapshot,
            width: widgetInfo.width,
            height: widgetInfo.height,
          }),
      }),
      requestWidgetUpdate({
        widgetName: 'VaultActionsWidget',
        renderWidget: (widgetInfo) =>
          VaultActionsWidget({
            snapshot,
            width: widgetInfo.width,
            height: widgetInfo.height,
          }),
      }),
      // Backward compatibility for existing installations
      requestWidgetUpdate({
        widgetName: 'VaultQuickAdd',
        renderWidget: () => VaultQuickAddWidget(),
      }),
      requestWidgetUpdate({
        widgetName: 'VaultOverview',
        renderWidget: () => VaultOverviewWidget({ snapshot }),
      }),
    ]);
  } catch {
    // Prevent unhandled rejections during headless/offline background runs
  }
}
