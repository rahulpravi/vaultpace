import { NativeModules, Platform, DeviceEventEmitter } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DetectedPayment, Category, Account, Transaction } from '../types';
import { useStore, formatCurrency } from '../store/useStore';
import { syncWidgetsFromStore } from '../widgets/widgetSync';
import { showAlert } from '../store/useAlertStore';
import { triggerHaptic } from '../utils/haptics';

const { PaymentListenerModule } = NativeModules;

export const MERCHANT_MEMORY_STORAGE_KEY = '@vaultpace_merchant_memory';

export interface LearnedMapping {
  categoryId: string;
  walletId: string;
  updatedAt: number;
}

export type MerchantMemory = Record<string, LearnedMapping>;

// Native Module Safe Bridge Wrappers
export const PaymentDetectorNative = {
  isAvailable(): boolean {
    return Platform.OS === 'android' && Boolean(PaymentListenerModule);
  },

  async isNotificationAccessGranted(): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      return await PaymentListenerModule.isNotificationAccessGranted();
    } catch {
      return false;
    }
  },

  openNotificationAccessSettings(): void {
    if (!this.isAvailable()) return;
    try {
      PaymentListenerModule.openNotificationAccessSettings();
    } catch {}
  },

  openAppDetailsSettings(): void {
    if (!this.isAvailable()) return;
    try {
      PaymentListenerModule.openAppDetailsSettings();
    } catch {}
  },

  openBatteryOptimizationSettings(): void {
    if (!this.isAvailable()) return;
    try {
      PaymentListenerModule.openBatteryOptimizationSettings();
    } catch {}
  },

  async setConfig(config: {
    enabled: boolean;
    allowedPackages: string[];
    maskLockScreenAmounts: boolean;
  }): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      return await PaymentListenerModule.setConfig(JSON.stringify(config));
    } catch {
      return false;
    }
  },

  async getPendingItems(): Promise<DetectedPayment[]> {
    if (!this.isAvailable()) return [];
    try {
      const jsonStr = await PaymentListenerModule.getPendingItems();
      const rawList = JSON.parse(jsonStr || '[]');
      if (!Array.isArray(rawList)) return [];
      return rawList.map((item: any) => ({
        id: item.id || `pay_${Date.now()}`,
        amount: Number(item.amount) || 0,
        type: item.type === 'income' ? 'income' : 'expense',
        merchant: item.merchant || 'Payment',
        bankHint: item.bankHint || '',
        sourcePackage: item.sourcePackage || '',
        rawTitle: item.rawTitle || '',
        timestamp: Number(item.timestamp) || Date.now(),
        status: item.status || 'PENDING',
        utr: item.utr || undefined,
      }));
    } catch {
      return [];
    }
  },

  async removePendingItem(id: string): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      return await PaymentListenerModule.removePendingItem(id);
    } catch {
      return false;
    }
  },

  async clearAllPending(): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      return await PaymentListenerModule.clearAllPending();
    } catch {
      return false;
    }
  },

  async simulateTestNotification(title: string, text: string, pkg: string): Promise<boolean> {
    if (!this.isAvailable()) return false;
    try {
      return await PaymentListenerModule.simulateTestNotification(title, text, pkg);
    } catch {
      return false;
    }
  },
};

// 1. Learned Merchant Memory Storage
export async function getLearnedMerchantMemory(): Promise<MerchantMemory> {
  try {
    const raw = await AsyncStorage.getItem(MERCHANT_MEMORY_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

export async function learnMerchantMapping(
  merchant: string,
  categoryId: string,
  walletId: string
): Promise<void> {
  const normKey = merchant.trim().toLowerCase();
  if (!normKey || normKey === 'payment' || normKey === 'received payment') return;

  try {
    const current = await getLearnedMerchantMemory();
    current[normKey] = {
      categoryId,
      walletId,
      updatedAt: Date.now(),
    };
    await AsyncStorage.setItem(MERCHANT_MEMORY_STORAGE_KEY, JSON.stringify(current));
  } catch {}
}

// 2. Built-in Indian Heuristic Matcher
const CATEGORY_HEURISTICS: { regex: RegExp; keywords: string[]; preferredName: string }[] = [
  {
    regex:
      /\b(swiggy|zomato|cafe|bakery|restaurant|tea|hotel|mcdonald|kfc|starbucks|burger|pizza|eats|food|canteen|bistro|dhaba|chaat|juice|kitchen)\b/i,
    keywords: ['food', 'dining', 'restaurant', 'food & drink'],
    preferredName: 'Food',
  },
  {
    regex:
      /\b(uber|ola|rapido|ksrtc|petrol|hpcl|bpcl|ioc|fuel|metro|irctc|railway|auto|cab|taxi|parking|toll|fastag|transport|travel|flight|makemytrip|goibibo)\b/i,
    keywords: ['travel', 'transport'],
    preferredName: 'Travel',
  },
  {
    regex:
      /\b(jio|airtel|vi|bsnl|kseb|electricity|water|broadband|bescom|tneb|gas|utility|recharge|dth|tata sky|sun direct|bill)\b/i,
    keywords: ['bills', 'utilities'],
    preferredName: 'Other',
  },
  {
    regex:
      /\b(amazon|flipkart|myntra|meesho|zepto|blinkit|instamart|dmart|bigbasket|supermarket|grocery|groceries|mart|store|retail|mall|nykaa|zudio|dmart)\b/i,
    keywords: ['groceries', 'shopping'],
    preferredName: 'Groceries',
  },
  {
    regex:
      /\b(apollo|pharmacy|medplus|hospital|clinic|chemist|dr|doctor|dental|diagnostic|lab|netmeds|1mg|practo|medicals)\b/i,
    keywords: ['health', 'wellness', 'medical'],
    preferredName: 'Health & Wellness',
  },
  {
    regex: /\b(salary|payroll|wages|dividend|interest|stipend)\b/i,
    keywords: ['salary', 'income'],
    preferredName: 'Salary',
  },
  {
    regex: /\b(freelance|upwork|fiverr|client|consulting|commission|bonus)\b/i,
    keywords: ['freelance', 'bonus'],
    preferredName: 'Freelance & Bonus',
  },
];

/**
 * Smart Auto-Match Category & Wallet with Local Learning Loop:
 * 1. Checks learned memory for the merchant name.
 * 2. Runs Indian keyword heuristics for category.
 * 3. Fuzzy matches bank/wallet hint with user's configured accounts.
 */
export async function autoMatchCategoryAndWallet(
  merchant: string,
  bankHint: string,
  type: 'expense' | 'income',
  categories: Category[],
  accounts: Account[]
): Promise<{ categoryId: string; walletId: string }> {
  const normMerchant = merchant.trim().toLowerCase();
  const validCategories = categories.filter((c) => c.category_type === type);
  const validAccounts = accounts.filter(
    (a) =>
      a &&
      a.name?.toLowerCase() !== 'consolidated' &&
      a.name?.toLowerCase() !== 'all' &&
      a.id !== 'consolidated' &&
      a.id !== 'all'
  );

  let matchedCatId = '';
  let matchedWalletId = '';

  // Step 1: Check Learned Merchant Memory
  if (normMerchant) {
    const memory = await getLearnedMerchantMemory();
    const learned = memory[normMerchant];
    if (learned) {
      if (validCategories.some((c) => c.id === learned.categoryId)) {
        matchedCatId = learned.categoryId;
      }
      if (validAccounts.some((a) => a.id === learned.walletId)) {
        matchedWalletId = learned.walletId;
      }
    }
  }

  // Step 2: Category Heuristic Matcher if not learned
  if (!matchedCatId && normMerchant) {
    for (const h of CATEGORY_HEURISTICS) {
      if (h.regex.test(normMerchant)) {
        // Try finding matching category
        const cat = validCategories.find(
          (c) =>
            c.name.toLowerCase() === h.preferredName.toLowerCase() ||
            h.keywords.some((kw) => c.name.toLowerCase().includes(kw))
        );
        if (cat) {
          matchedCatId = cat.id;
          break;
        }
      }
    }
  }

  // Fallback Category
  if (!matchedCatId) {
    const otherCat = validCategories.find((c) => c.name.toLowerCase() === 'other');
    matchedCatId = (otherCat || validCategories[0])?.id || (type === 'income' ? 'cat-income-other' : 'cat-expense-other');
  }

  // Step 3: Wallet Matcher if not learned
  if (!matchedWalletId) {
    const normBank = bankHint.trim().toLowerCase();
    if (normBank) {
      // Find account containing the bank hint (e.g. "sbi", "federal", "slice", "hdfc", "gpay")
      const matchedAcc = validAccounts.find((a) => {
        const accName = a.name.toLowerCase();
        return accName.includes(normBank) || normBank.includes(accName);
      });
      if (matchedAcc) {
        matchedWalletId = matchedAcc.id;
      }
    }

    // Secondary wallet heuristic: prefer bank account for electronic/UPI transactions
    if (!matchedWalletId) {
      const bankAcc = validAccounts.find((a) => a.account_type === 'bank');
      matchedWalletId = bankAcc?.id || validAccounts[0]?.id || 'acc-1';
    }
  }

  return {
    categoryId: matchedCatId,
    walletId: matchedWalletId,
  };
}

// 3. Queue Drain & Synchronizer
export async function drainPaymentQueue(): Promise<{ autoApprovedCount: number }> {
  if (!PaymentDetectorNative.isAvailable()) return { autoApprovedCount: 0 };

  try {
    const items = await PaymentDetectorNative.getPendingItems();
    if (!items || items.length === 0) {
      useStore.getState().setPendingDetectedPayments([]);
      return { autoApprovedCount: 0 };
    }

    const {
      accounts,
      categories,
      addTransaction,
      settings,
      removePendingDetectedPayment,
    } = useStore.getState();

    let autoApprovedCount = 0;
    const remainingPending: DetectedPayment[] = [];

    const todayStr = new Date().toISOString().split('T')[0];
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:00`;

    for (const item of items) {
      if (item.status === 'AUTO_APPROVED') {
        // Automatically save to SQLite / Zustand
        const amountCents = Math.round(item.amount * 100);
        if (amountCents > 0) {
          const { categoryId, walletId } = await autoMatchCategoryAndWallet(
            item.merchant,
            item.bankHint,
            item.type,
            categories,
            accounts
          );

          addTransaction({
            amount: amountCents,
            transaction_type: item.type,
            account_id: walletId,
            category_id: categoryId,
            notes: item.merchant,
            transaction_date: todayStr,
            transaction_time: timeStr,
          });

          // Learn mapping for future automation
          await learnMerchantMapping(item.merchant, categoryId, walletId);
          autoApprovedCount++;
        }

        // Remove from native queue
        await PaymentDetectorNative.removePendingItem(item.id);
        removePendingDetectedPayment(item.id);
      } else if (item.status === 'PENDING') {
        // Compute pre-matched suggestions for the review inbox
        const { categoryId, walletId } = await autoMatchCategoryAndWallet(
          item.merchant,
          item.bankHint,
          item.type,
          categories,
          accounts
        );
        remainingPending.push({
          ...item,
          suggestedCategoryId: categoryId,
          suggestedWalletId: walletId,
        });
      } else {
        // Dismissed items: remove from active queue
        await PaymentDetectorNative.removePendingItem(item.id);
        removePendingDetectedPayment(item.id);
      }
    }

    // Refresh Home Screen widgets and store state
    if (autoApprovedCount > 0) {
      syncWidgetsFromStore(useStore.getState());
      triggerHaptic('success');
      showAlert({
        type: 'success',
        title: 'Auto-Saved Payment',
        message: `Successfully logged ${autoApprovedCount} detected payment${autoApprovedCount > 1 ? 's' : ''} to your ledger.`,
      });
    }

    useStore.getState().setPendingDetectedPayments(remainingPending);
    return { autoApprovedCount };
  } catch {
    return { autoApprovedCount: 0 };
  }
}

// 4. Manual Approval, Edit, and Discard actions
export async function approveDetectedPayment(
  payment: DetectedPayment,
  categoryIdOverride?: string,
  walletIdOverride?: string
): Promise<void> {
  const { accounts, categories, addTransaction, removePendingDetectedPayment } = useStore.getState();

  const finalCategoryId =
    categoryIdOverride ||
    payment.suggestedCategoryId ||
    (await autoMatchCategoryAndWallet(payment.merchant, payment.bankHint, payment.type, categories, accounts)).categoryId;

  const finalWalletId =
    walletIdOverride ||
    payment.suggestedWalletId ||
    (await autoMatchCategoryAndWallet(payment.merchant, payment.bankHint, payment.type, categories, accounts)).walletId;

  const amountCents = Math.round(payment.amount * 100);
  if (amountCents > 0) {
    const todayStr = new Date().toISOString().split('T')[0];
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:00`;

    addTransaction({
      amount: amountCents,
      transaction_type: payment.type,
      account_id: finalWalletId,
      category_id: finalCategoryId,
      notes: payment.merchant,
      transaction_date: todayStr,
      transaction_time: timeStr,
    });

    // Save learned mapping
    await learnMerchantMapping(payment.merchant, finalCategoryId, finalWalletId);
  }

  // Remove from native queue and store
  await PaymentDetectorNative.removePendingItem(payment.id);
  removePendingDetectedPayment(payment.id);
  syncWidgetsFromStore(useStore.getState());
  triggerHaptic('success');
}

export async function discardDetectedPayment(id: string): Promise<void> {
  await PaymentDetectorNative.removePendingItem(id);
  useStore.getState().removePendingDetectedPayment(id);
  triggerHaptic('light');
}

export async function approveAllDetectedPayments(payments: DetectedPayment[]): Promise<number> {
  let count = 0;
  for (const payment of payments) {
    await approveDetectedPayment(payment);
    count++;
  }
  return count;
}

export async function clearAllDetectedPayments(): Promise<void> {
  await PaymentDetectorNative.clearAllPending();
  useStore.getState().setPendingDetectedPayments([]);
  triggerHaptic('light');
}

// 5. Config Sync
export async function syncPaymentDetectorConfig(): Promise<void> {
  const { settings } = useStore.getState();
  const enabled = Boolean(settings.payment_detector_enabled);
  const maskAmounts = Boolean(settings.payment_detector_mask_lockscreen);
  const allowed = settings.payment_detector_allowed_packages || [];

  await PaymentDetectorNative.setConfig({
    enabled,
    maskLockScreenAmounts: maskAmounts,
    allowedPackages: allowed,
  });
}
