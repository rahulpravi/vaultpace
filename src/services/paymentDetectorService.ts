import { NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DetectedPayment, Category, Account } from '../types';
import { useStore, DEFAULT_SELF_TRANSFER_KEYWORDS } from '../store/useStore';
import { syncWidgetsFromStore } from '../widgets/widgetSync';
import { showAlert } from '../store/useAlertStore';
import { triggerHaptic } from '../utils/haptics';

const { PaymentListenerModule } = NativeModules;

export const MERCHANT_MEMORY_STORAGE_KEY = '@vaultpace_merchant_memory';
export const CROSS_ACCOUNT_PAIR_WINDOW_MS = 180 * 1000; // 3 minutes

export interface LearnedMapping {
  categoryId: string;
  walletId: string;
  updatedAt: number;
}

export type MerchantMemory = Record<string, LearnedMapping>;

const GENERIC_WALLET_WORDS = new Set([
  'bank',
  'account',
  'wallet',
  'vault',
  'card',
  'savings',
  'cash',
  'credit',
  'a/c',
  'ac',
  'my',
  'primary',
  'personal',
  'checking',
  'current',
]);

const ATM_REGEX = /\b(atm|cash\s*withdrawal|atm\s*wdl|cash\s*wdl|atm\s*cash)\b/i;

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

export function getValidUserAccounts(accounts: Account[]): Account[] {
  return (accounts || []).filter(
    (a) =>
      a &&
      a.name?.toLowerCase() !== 'consolidated' &&
      a.name?.toLowerCase() !== 'all' &&
      a.id !== 'consolidated' &&
      a.id !== 'all'
  );
}

/**
 * Extracts significant non-generic tokens from an account name (e.g. "Fedral Bank" -> ["fedral"]).
 */
function extractDistinctAccountTokens(accountName: string): string[] {
  return accountName
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !GENERIC_WALLET_WORDS.has(w));
}

function tokensFuzzyMatch(tokenA: string, tokenB: string): boolean {
  if (!tokenA || !tokenB) return false;
  if (tokenA === tokenB) return true;
  if (Math.min(tokenA.length, tokenB.length) >= 4) {
    if (tokenA.startsWith(tokenB) || tokenB.startsWith(tokenA)) return true;
  }
  if (tokenA.length >= 5 && tokenB.length >= 5) {
    const dist = levenshtein(tokenA, tokenB);
    if (dist <= 1) return true;
    if (tokenA.length >= 7 && tokenB.length >= 7 && dist <= 2) return true;
  }
  return false;
}

/**
 * Matches a bank hint, merchant string, or app label against user's configured wallets,
 * including minor spelling variations like "Federal" <-> "Fedral Bank".
 */
export function findBestMatchingWallet(
  hint: string | undefined,
  accounts: Account[],
  excludeAccountId?: string
): Account | undefined {
  const normHint = (hint || '').trim().toLowerCase();
  if (!normHint) return undefined;

  const validAccounts = getValidUserAccounts(accounts).filter((a) => a.id !== excludeAccountId);
  if (validAccounts.length === 0) return undefined;

  // Pass 1: Direct full name / substring inclusion
  for (const acc of validAccounts) {
    const accName = acc.name.trim().toLowerCase();
    if (!accName) continue;
    if (accName === normHint || accName.includes(normHint) || normHint.includes(accName)) {
      return acc;
    }
  }

  // Pass 2: Distinct word / fuzzy token matching (handles e.g. "Federal" <-> "Fedral Bank")
  const hintTokens = normHint
    .split(/[^a-z0-9]+/)
    .map((w) => w.trim())
    .filter((w) => w.length >= 3 && !GENERIC_WALLET_WORDS.has(w));

  if (hintTokens.length === 0) return undefined;

  for (const acc of validAccounts) {
    const accTokens = extractDistinctAccountTokens(acc.name);
    for (const hTok of hintTokens) {
      for (const aTok of accTokens) {
        if (tokensFuzzyMatch(hTok, aTok)) {
          return acc;
        }
      }
    }
  }

  return undefined;
}

export function findCashWallet(accounts: Account[]): Account | undefined {
  const validAccounts = getValidUserAccounts(accounts);
  return (
    validAccounts.find((a) => a.account_type === 'cash') ||
    validAccounts.find((a) => a.name.toLowerCase().includes('cash'))
  );
}

export function findOtherBankWallet(
  accounts: Account[],
  excludeWalletId?: string
): Account | undefined {
  const candidates = getValidUserAccounts(accounts).filter((a) => a.id !== excludeWalletId);
  return (
    candidates.find((a) => a.account_type === 'bank') ||
    candidates.find((a) => a.account_type === 'savings') ||
    candidates[0]
  );
}

function getPackageHint(sourcePackage?: string): string {
  const pkg = (sourcePackage || '').toLowerCase();
  if (pkg.includes('slice')) return 'Slice';
  if (pkg.includes('cred')) return 'CRED';
  if (pkg.includes('paytm')) return 'Paytm';
  if (pkg.includes('amazon')) return 'Amazon Pay';
  return '';
}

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
        type:
          item.type === 'income'
            ? 'income'
            : item.type === 'transfer'
            ? 'transfer'
            : 'expense',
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
  if (
    !normKey ||
    normKey === 'payment' ||
    normKey === 'received payment' ||
    normKey.startsWith('self transfer') ||
    normKey === 'atm cash withdrawal'
  ) {
    return;
  }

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
      /\b(amazon|flipkart|myntra|meesho|zepto|blinkit|instamart|dmart|bigbasket|supermarket|grocery|groceries|mart|store|retail|mall|nykaa|zudio)\b/i,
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
 * 1. Explicit bankHint fuzzy-matched against wallets (so multi-bank SMS stays accurate).
 * 2. Checks learned memory for the merchant name.
 * 3. Runs Indian keyword heuristics for category.
 */
export async function autoMatchCategoryAndWallet(
  merchant: string,
  bankHint: string,
  type: 'expense' | 'income' | 'transfer',
  categories: Category[],
  accounts: Account[],
  sourcePackage?: string,
  memoryOverride?: MerchantMemory
): Promise<{ categoryId: string; walletId: string; explicitWalletMatched: boolean }> {
  const normMerchant = merchant.trim().toLowerCase();
  const catType = type === 'income' ? 'income' : 'expense';
  const validCategories = categories.filter((c) => c.category_type === catType);
  const validAccounts = getValidUserAccounts(accounts);

  let matchedCatId = '';
  let matchedWalletId = '';
  let explicitWalletMatched = false;

  // Step 1: Prioritize explicit bankHint match before learned memory
  const explicitBankWallet =
    findBestMatchingWallet(bankHint, validAccounts) ||
    findBestMatchingWallet(getPackageHint(sourcePackage), validAccounts);
  if (explicitBankWallet) {
    matchedWalletId = explicitBankWallet.id;
    explicitWalletMatched = true;
  }

  // Step 2: Check Learned Merchant Memory
  if (normMerchant) {
    const memory = memoryOverride ?? (await getLearnedMerchantMemory());
    const learned = memory[normMerchant];
    if (learned) {
      if (type !== 'transfer' && validCategories.some((c) => c.id === learned.categoryId)) {
        matchedCatId = learned.categoryId;
      }
      if (!matchedWalletId && validAccounts.some((a) => a.id === learned.walletId)) {
        matchedWalletId = learned.walletId;
      }
    }
  }

  // Step 3: Category Heuristic Matcher if not learned
  if (type !== 'transfer' && !matchedCatId && normMerchant) {
    for (const h of CATEGORY_HEURISTICS) {
      if (h.regex.test(normMerchant)) {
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

  // Fallback Category (unused for transfer)
  if (type !== 'transfer' && !matchedCatId) {
    const otherCat = validCategories.find((c) => c.name.toLowerCase() === 'other');
    matchedCatId =
      (otherCat || validCategories[0])?.id ||
      (catType === 'income' ? 'cat-income-other' : 'cat-expense-other');
  }

  // Step 4: Fallback Wallet (prefer bank account for UPI/bank alerts)
  if (!matchedWalletId) {
    const bankAcc = validAccounts.find((a) => a.account_type === 'bank');
    matchedWalletId = bankAcc?.id || validAccounts[0]?.id || 'acc-1';
  }

  return {
    categoryId: type === 'transfer' ? '' : matchedCatId,
    walletId: matchedWalletId,
    explicitWalletMatched,
  };
}

function matchesIdentifierRule(text: string, identifier: string): boolean {
  const normRule = identifier.trim().toLowerCase();
  if (!normRule || normRule.length < 2) return false;

  const candidates = [normRule];
  if (normRule.includes('@')) {
    const handle = normRule.split('@')[0]?.trim();
    if (handle && handle.length >= 3) {
      candidates.push(handle);
    }
  }

  const lowerText = text.toLowerCase();
  for (const token of candidates) {
    const boundaryRegex = new RegExp(
      `(?:^|[^a-z0-9])${escapeRegExp(token)}(?:$|[^a-z0-9])`,
      'i'
    );
    if (boundaryRegex.test(lowerText)) {
      return true;
    }
  }
  return false;
}

/**
 * Single-Notification Self-Transfer Classifier:
 * - Detects ATM / Cash Withdrawals -> transfer from bank wallet to Cash Wallet.
 * - Detects own names, saved UPI VPAs/handles, 'self', or user wallet names -> transfer between bank wallets.
 */
export function classifySelfTransferFromItem(
  item: Pick<DetectedPayment, 'merchant' | 'rawTitle' | 'bankHint' | 'type'>,
  detectedWalletId: string,
  accounts: Account[],
  selfIdentifiers: string[] = DEFAULT_SELF_TRANSFER_KEYWORDS
): {
  isSelfTransfer: boolean;
  fromWalletId: string;
  toWalletId: string;
  reason: string;
  isAtm: boolean;
  displayMerchant: string;
} {
  const validAccounts = getValidUserAccounts(accounts);
  if (validAccounts.length < 2) {
    return {
      isSelfTransfer: false,
      fromWalletId: detectedWalletId,
      toWalletId: '',
      reason: '',
      isAtm: false,
      displayMerchant: item.merchant,
    };
  }

  const combinedText = `${item.merchant || ''} ${item.rawTitle || ''}`.trim();
  const isAtm = ATM_REGEX.test(combinedText);

  if (isAtm) {
    const cashWallet = findCashWallet(validAccounts);
    const detectedAcc = validAccounts.find((a) => a.id === detectedWalletId);
    const bankSource =
      detectedAcc && detectedAcc.id !== cashWallet?.id
        ? detectedAcc
        : findOtherBankWallet(validAccounts, cashWallet?.id);

    const fromWalletId = bankSource?.id || detectedWalletId;
    const toWalletId =
      (cashWallet && cashWallet.id !== fromWalletId ? cashWallet.id : undefined) ||
      findOtherBankWallet(validAccounts, fromWalletId)?.id ||
      '';

    if (fromWalletId && toWalletId && fromWalletId !== toWalletId) {
      return {
        isSelfTransfer: true,
        fromWalletId,
        toWalletId,
        reason: 'ATM / Cash Withdrawal',
        isAtm: true,
        displayMerchant:
          item.merchant && !item.merchant.toLowerCase().endsWith('payment')
            ? item.merchant
            : 'ATM Cash Withdrawal',
      };
    }
  }

  // Check if merchant mentions one of user's OTHER wallets (e.g. paid to "Fedral Bank")
  const matchedCounterpartyWallet = findBestMatchingWallet(
    item.merchant,
    validAccounts,
    detectedWalletId
  );

  // Check saved self-transfer keywords / names / UPI IDs
  const matchedRule = (selfIdentifiers || DEFAULT_SELF_TRANSFER_KEYWORDS).find((rule) =>
    matchesIdentifierRule(combinedText, rule)
  );

  if (!matchedRule && !matchedCounterpartyWallet) {
    return {
      isSelfTransfer: false,
      fromWalletId: detectedWalletId,
      toWalletId: '',
      reason: '',
      isAtm: false,
      displayMerchant: item.merchant,
    };
  }

  const isOriginalIncome = item.type === 'income';
  let fromWalletId = '';
  let toWalletId = '';

  if (isOriginalIncome) {
    toWalletId = detectedWalletId;
    fromWalletId =
      matchedCounterpartyWallet?.id ||
      findOtherBankWallet(validAccounts, toWalletId)?.id ||
      '';
  } else {
    fromWalletId = detectedWalletId;
    toWalletId =
      matchedCounterpartyWallet?.id ||
      findOtherBankWallet(validAccounts, fromWalletId)?.id ||
      '';
  }

  if (!fromWalletId || !toWalletId || fromWalletId === toWalletId) {
    return {
      isSelfTransfer: false,
      fromWalletId: detectedWalletId,
      toWalletId: '',
      reason: '',
      isAtm: false,
      displayMerchant: item.merchant,
    };
  }

  return {
    isSelfTransfer: true,
    fromWalletId,
    toWalletId,
    reason: matchedCounterpartyWallet
      ? `Own Wallet (${matchedCounterpartyWallet.name})`
      : `Self Rule (${matchedRule})`,
    isAtm: false,
    displayMerchant: item.merchant,
  };
}

/**
 * Resolves, auto-pairs cross-account debit + credit notifications within 3 minutes (180s),
 * and runs single-notification self-transfer classification on remaining items.
 */
export async function pairAndClassifyPendingPayments(
  pendingRawItems: DetectedPayment[],
  accounts: Account[],
  categories: Category[],
  selfIdentifiers: string[] = DEFAULT_SELF_TRANSFER_KEYWORDS,
  memoryOverride?: MerchantMemory
): Promise<DetectedPayment[]> {
  const validAccounts = getValidUserAccounts(accounts);
  const memory = memoryOverride ?? (await getLearnedMerchantMemory());

  // 1. Pre-resolve initial category and wallet for each native item
  const resolvedList = await Promise.all(
    pendingRawItems.map(async (item) => {
      const match = await autoMatchCategoryAndWallet(
        item.merchant,
        item.bankHint,
        item.type,
        categories,
        validAccounts,
        item.sourcePackage,
        memory
      );
      return {
        item,
        walletId: match.walletId,
        categoryId: match.categoryId,
        explicitWalletMatched: match.explicitWalletMatched,
      };
    })
  );

  // 2. Build cross-account debit + credit candidate pairs (within 180s, exact amount, Wallet A !== Wallet B)
  const candidates: { debitIdx: number; creditIdx: number; timeDiff: number }[] = [];

  for (let i = 0; i < resolvedList.length; i++) {
    const a = resolvedList[i];
    if (a.item.type !== 'expense') continue;

    for (let j = 0; j < resolvedList.length; j++) {
      if (i === j) continue;
      const b = resolvedList[j];
      if (b.item.type !== 'income') continue;

      const amountMatch = Math.abs(a.item.amount - b.item.amount) < 0.01;
      const timeDiff = Math.abs(a.item.timestamp - b.item.timestamp);
      const distinctWallets =
        Boolean(a.walletId) && Boolean(b.walletId) && a.walletId !== b.walletId;

      if (amountMatch && timeDiff <= CROSS_ACCOUNT_PAIR_WINDOW_MS && distinctWallets) {
        candidates.push({ debitIdx: i, creditIdx: j, timeDiff });
      }
    }
  }

  candidates.sort((c1, c2) => c1.timeDiff - c2.timeDiff);

  const usedIndices = new Set<number>();
  const finalPending: DetectedPayment[] = [];
  const accountMap = new Map(validAccounts.map((a) => [a.id, a]));

  for (const cand of candidates) {
    if (usedIndices.has(cand.debitIdx) || usedIndices.has(cand.creditIdx)) continue;
    usedIndices.add(cand.debitIdx);
    usedIndices.add(cand.creditIdx);

    const debitEntry = resolvedList[cand.debitIdx];
    const creditEntry = resolvedList[cand.creditIdx];
    const fromAcc = accountMap.get(debitEntry.walletId);
    const toAcc = accountMap.get(creditEntry.walletId);
    if (!fromAcc || !toAcc) continue;

    finalPending.push({
      id: `pair_${debitEntry.item.id}_${creditEntry.item.id}`,
      amount: debitEntry.item.amount,
      type: 'transfer',
      merchant: `Self Transfer • ${fromAcc.name} → ${toAcc.name}`,
      bankHint: `${fromAcc.name} → ${toAcc.name}`,
      sourcePackage: debitEntry.item.sourcePackage || creditEntry.item.sourcePackage,
      rawTitle: `${debitEntry.item.rawTitle || fromAcc.name} + ${creditEntry.item.rawTitle || toAcc.name}`,
      timestamp: Math.max(debitEntry.item.timestamp, creditEntry.item.timestamp),
      status: 'PENDING',
      utr: debitEntry.item.utr || creditEntry.item.utr,
      suggestedWalletId: fromAcc.id,
      suggestedToWalletId: toAcc.id,
      pairedIds: [debitEntry.item.id, creditEntry.item.id],
      isAutoPaired: true,
      selfTransferReason: 'Auto-Paired (Debit + Credit < 3m)',
    });
  }

  // 3. Single-Notification Self-Transfer Detection on remaining unpaired items
  for (let i = 0; i < resolvedList.length; i++) {
    if (usedIndices.has(i)) continue;
    const { item, walletId, categoryId } = resolvedList[i];

    if (item.type === 'transfer') {
      const otherId = findOtherBankWallet(validAccounts, walletId)?.id || '';
      finalPending.push({
        ...item,
        suggestedWalletId: walletId,
        suggestedToWalletId: item.suggestedToWalletId || otherId,
      });
      continue;
    }

    const selfCheck = classifySelfTransferFromItem(
      item,
      walletId,
      validAccounts,
      selfIdentifiers
    );

    if (selfCheck.isSelfTransfer) {
      finalPending.push({
        ...item,
        type: 'transfer',
        merchant: selfCheck.displayMerchant,
        suggestedWalletId: selfCheck.fromWalletId,
        suggestedToWalletId: selfCheck.toWalletId,
        suggestedCategoryId: undefined,
        selfTransferReason: selfCheck.reason,
      });
    } else {
      finalPending.push({
        ...item,
        suggestedCategoryId: categoryId,
        suggestedWalletId: walletId,
      });
    }
  }

  finalPending.sort((a, b) => b.timestamp - a.timestamp);
  return finalPending;
}

export async function cleanupPendingPaymentAfterSave(
  pendingId: string,
  pairedIds?: string[]
): Promise<void> {
  const idsToRemove = pairedIds && pairedIds.length > 0 ? pairedIds : [pendingId];
  for (const id of idsToRemove) {
    if (id && !id.startsWith('pair_')) {
      await PaymentDetectorNative.removePendingItem(id);
    }
  }
  const store = useStore.getState();
  store.removePendingDetectedPayment(pendingId);
  if (pairedIds) {
    for (const id of pairedIds) {
      store.removePendingDetectedPayment(id);
    }
  }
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

    const validAccounts = getValidUserAccounts(accounts);
    const selfIdentifiers =
      settings.self_transfer_identifiers ?? DEFAULT_SELF_TRANSFER_KEYWORDS;

    let autoApprovedCount = 0;
    const rawPendingItems: DetectedPayment[] = [];

    const todayStr = new Date().toISOString().split('T')[0];
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}:00`;

    for (const item of items) {
      if (item.status === 'AUTO_APPROVED') {
        const amountCents = Math.round(item.amount * 100);
        if (amountCents > 0) {
          const { categoryId, walletId } = await autoMatchCategoryAndWallet(
            item.merchant,
            item.bankHint,
            item.type,
            categories,
            validAccounts,
            item.sourcePackage
          );

          const selfCheck = classifySelfTransferFromItem(
            item,
            walletId,
            validAccounts,
            selfIdentifiers
          );

          if (selfCheck.isSelfTransfer) {
            const fromAcc = validAccounts.find((a) => a.id === selfCheck.fromWalletId);
            const toAcc = validAccounts.find((a) => a.id === selfCheck.toWalletId);
            addTransaction({
              amount: amountCents,
              transaction_type: 'transfer',
              account_id: selfCheck.fromWalletId,
              to_account_id: selfCheck.toWalletId,
              notes:
                selfCheck.isAtm
                  ? 'ATM Cash Withdrawal'
                  : `Self Transfer • ${fromAcc?.name || 'Wallet'} → ${toAcc?.name || 'Wallet'}`,
              transaction_date: todayStr,
              transaction_time: timeStr,
            });
          } else {
            addTransaction({
              amount: amountCents,
              transaction_type: item.type,
              account_id: walletId,
              category_id: categoryId,
              notes: item.merchant,
              transaction_date: todayStr,
              transaction_time: timeStr,
            });
            await learnMerchantMapping(item.merchant, categoryId, walletId);
          }
          autoApprovedCount++;
        }

        await PaymentDetectorNative.removePendingItem(item.id);
        removePendingDetectedPayment(item.id);
      } else if (item.status === 'PENDING') {
        rawPendingItems.push(item);
      } else {
        await PaymentDetectorNative.removePendingItem(item.id);
        removePendingDetectedPayment(item.id);
      }
    }

    const pairedAndClassified = await pairAndClassifyPendingPayments(
      rawPendingItems,
      validAccounts,
      categories,
      selfIdentifiers
    );

    if (autoApprovedCount > 0) {
      syncWidgetsFromStore(useStore.getState());
      triggerHaptic('success');
      showAlert({
        type: 'success',
        title: 'Auto-Saved Payment',
        message: `Successfully logged ${autoApprovedCount} detected payment${autoApprovedCount > 1 ? 's' : ''} to your ledger.`,
      });
    }

    useStore.getState().setPendingDetectedPayments(pairedAndClassified);
    return { autoApprovedCount };
  } catch {
    return { autoApprovedCount: 0 };
  }
}

// 4. Manual Approval, Edit, and Discard actions
export async function approveDetectedPayment(
  payment: DetectedPayment,
  categoryIdOverride?: string,
  walletIdOverride?: string,
  typeOverride?: 'expense' | 'income' | 'transfer',
  toWalletIdOverride?: string
): Promise<void> {
  const { accounts, categories, addTransaction } = useStore.getState();
  const validAccounts = getValidUserAccounts(accounts);
  const finalType = typeOverride || payment.type;

  const amountCents = Math.round(payment.amount * 100);
  if (amountCents > 0) {
    const todayStr = new Date().toISOString().split('T')[0];
    const now = new Date();
    const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}:00`;

    if (finalType === 'transfer') {
      const fromWalletId =
        walletIdOverride ||
        payment.suggestedWalletId ||
        (
          await autoMatchCategoryAndWallet(
            payment.merchant,
            payment.bankHint,
            'expense',
            categories,
            validAccounts,
            payment.sourcePackage
          )
        ).walletId;

      let toWalletId = toWalletIdOverride || payment.suggestedToWalletId || '';
      if (!toWalletId || toWalletId === fromWalletId) {
        toWalletId = findOtherBankWallet(validAccounts, fromWalletId)?.id || '';
      }

      if (!fromWalletId || !toWalletId || fromWalletId === toWalletId) {
        showAlert({
          type: 'warning',
          title: 'Two Distinct Wallets Needed',
          message: 'Please create or select two different wallets to record a self-transfer.',
        });
        return;
      }

      const fromAcc = validAccounts.find((a) => a.id === fromWalletId);
      const toAcc = validAccounts.find((a) => a.id === toWalletId);
      const transferNote =
        payment.isAutoPaired || payment.merchant.startsWith('Self Transfer •')
          ? `Self Transfer • ${fromAcc?.name || 'Wallet'} → ${toAcc?.name || 'Wallet'}`
          : payment.merchant ||
            `Self Transfer • ${fromAcc?.name || 'Wallet'} → ${toAcc?.name || 'Wallet'}`;

      addTransaction({
        amount: amountCents,
        transaction_type: 'transfer',
        account_id: fromWalletId,
        to_account_id: toWalletId,
        notes: transferNote,
        transaction_date: todayStr,
        transaction_time: timeStr,
      });
    } else {
      const autoMatch = await autoMatchCategoryAndWallet(
        payment.merchant,
        payment.bankHint,
        finalType,
        categories,
        validAccounts,
        payment.sourcePackage
      );

      const candidateCat = categoryIdOverride || payment.suggestedCategoryId;
      const isCatValidForType = Boolean(
        candidateCat &&
          categories.some((c) => c.id === candidateCat && c.category_type === finalType)
      );
      const finalCategoryId = isCatValidForType ? candidateCat! : autoMatch.categoryId;
      const finalWalletId =
        walletIdOverride || payment.suggestedWalletId || autoMatch.walletId;

      addTransaction({
        amount: amountCents,
        transaction_type: finalType,
        account_id: finalWalletId,
        category_id: finalCategoryId,
        notes: payment.merchant,
        transaction_date: todayStr,
        transaction_time: timeStr,
      });

      await learnMerchantMapping(payment.merchant, finalCategoryId, finalWalletId);
    }
  }

  await cleanupPendingPaymentAfterSave(payment.id, payment.pairedIds);
  syncWidgetsFromStore(useStore.getState());
  triggerHaptic('success');
}

export async function discardDetectedPayment(
  idOrPayment: string | DetectedPayment
): Promise<void> {
  if (typeof idOrPayment === 'string') {
    await cleanupPendingPaymentAfterSave(idOrPayment);
  } else {
    await cleanupPendingPaymentAfterSave(idOrPayment.id, idOrPayment.pairedIds);
  }
  triggerHaptic('light');
}

export interface PendingApprovalItem {
  payment: DetectedPayment;
  typeOverride?: 'expense' | 'income' | 'transfer';
  categoryIdOverride?: string;
  walletIdOverride?: string;
  toWalletIdOverride?: string;
}

export async function approveAllDetectedPayments(
  items: DetectedPayment[] | PendingApprovalItem[]
): Promise<number> {
  let count = 0;
  for (const entry of items) {
    if ('payment' in entry) {
      await approveDetectedPayment(
        entry.payment,
        entry.categoryIdOverride,
        entry.walletIdOverride,
        entry.typeOverride,
        entry.toWalletIdOverride
      );
    } else {
      await approveDetectedPayment(entry);
    }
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
