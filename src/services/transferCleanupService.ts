import { Account, Transaction } from '../types';
import { DEFAULT_SELF_TRANSFER_KEYWORDS } from '../store/useStore';
import {
  classifySelfTransferFromItem,
  findCashWallet,
  findOtherBankWallet,
  getValidUserAccounts,
} from './paymentDetectorService';

export const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

export interface MatchingTransferPair {
  sourceTx: Transaction;
  counterpartTx: Transaction;
  fromTx: Transaction; // Expense leg
  toTx: Transaction; // Income leg
  fromWallet: Account;
  toWallet: Account;
  timeDiffMs: number;
  suggestedNote: string;
}

export interface CleanTransferCandidate {
  id: string;
  kind: 'pair' | 'single';
  amount: number;
  date: string;
  time?: string;
  fromWalletId: string;
  toWalletId: string;
  fromWalletName: string;
  toWalletName: string;
  note: string;
  reason: string;
  fromTx?: Transaction;
  toTx?: Transaction;
  singleTx?: Transaction;
  defaultUpdateCounterpartBalance: boolean;
}

/**
 * Resolves a comparable epoch timestamp in milliseconds from transaction_date + optional transaction_time / created_at.
 */
export function getTransactionTimestampMs(tx: Transaction): number {
  const datePart = tx.transaction_date || '';
  const matchDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(datePart.trim());

  if (matchDate) {
    const year = parseInt(matchDate[1], 10);
    const month = parseInt(matchDate[2], 10) - 1;
    const day = parseInt(matchDate[3], 10);

    if (tx.transaction_time) {
      const matchTime = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(tx.transaction_time.trim());
      if (matchTime) {
        const hh = parseInt(matchTime[1], 10);
        const mm = parseInt(matchTime[2], 10);
        const ss = matchTime[3] ? parseInt(matchTime[3], 10) : 0;
        return new Date(year, month, day, hh, mm, ss).getTime();
      }
    }

    if (tx.created_at && tx.created_at.startsWith(datePart)) {
      const parsedCreated = Date.parse(tx.created_at);
      if (!Number.isNaN(parsedCreated)) {
        return parsedCreated;
      }
    }

    // Noon fallback when only YYYY-MM-DD is recorded
    return new Date(year, month, day, 12, 0, 0).getTime();
  }

  if (tx.created_at) {
    const parsed = Date.parse(tx.created_at);
    if (!Number.isNaN(parsed)) return parsed;
  }

  return 0;
}

function isEligibleForTransferConversion(tx: Transaction): boolean {
  if (!tx) return false;
  if (tx.transaction_type !== 'expense' && tx.transaction_type !== 'income') return false;
  if (tx.is_settlement || tx.notes?.toLowerCase().startsWith('settled:')) return false;
  return true;
}

/**
 * Finds the best opposite-type matching entry within ±24 hours on a different wallet
 * with exact matching amount (< ₹0.01 / 1 cent difference).
 */
export function findMatchingTransferPair(
  tx: Transaction,
  transactions: Transaction[],
  accounts: Account[]
): MatchingTransferPair | null {
  if (!isEligibleForTransferConversion(tx)) return null;

  const validAccounts = getValidUserAccounts(accounts);
  const accountMap = new Map(validAccounts.map((a) => [a.id, a]));
  const sourceAcc = accountMap.get(tx.account_id);
  if (!sourceAcc) return null;

  const oppositeType = tx.transaction_type === 'expense' ? 'income' : 'expense';
  const sourceTs = getTransactionTimestampMs(tx);

  let bestCandidate: { cand: Transaction; toAcc: Account; timeDiff: number } | null = null;

  for (const cand of transactions) {
    if (cand.id === tx.id) continue;
    if (!isEligibleForTransferConversion(cand)) continue;
    if (cand.transaction_type !== oppositeType) continue;
    if (cand.account_id === tx.account_id) continue;

    // Integer cents: exact match (< 1 cent corresponds to < 0.01 rupee)
    if (Math.abs((cand.amount - tx.amount) / 100) >= 0.01) continue;

    const candAcc = accountMap.get(cand.account_id);
    if (!candAcc) continue;

    const timeDiff = Math.abs(getTransactionTimestampMs(cand) - sourceTs);
    if (timeDiff > TWENTY_FOUR_HOURS_MS) continue;

    if (!bestCandidate || timeDiff < bestCandidate.timeDiff) {
      bestCandidate = { cand, toAcc: candAcc, timeDiff };
    }
  }

  if (!bestCandidate) return null;

  const isSourceExpense = tx.transaction_type === 'expense';
  const fromTx = isSourceExpense ? tx : bestCandidate.cand;
  const toTx = isSourceExpense ? bestCandidate.cand : tx;
  const fromWallet = isSourceExpense ? sourceAcc : bestCandidate.toAcc;
  const toWallet = isSourceExpense ? bestCandidate.toAcc : sourceAcc;

  const preservedNote =
    fromTx.notes?.trim() ||
    toTx.notes?.trim() ||
    `Self Transfer • ${fromWallet.name} → ${toWallet.name}`;

  return {
    sourceTx: tx,
    counterpartTx: bestCandidate.cand,
    fromTx,
    toTx,
    fromWallet,
    toWallet,
    timeDiffMs: bestCandidate.timeDiff,
    suggestedNote: preservedNote,
  };
}

/**
 * Recommends a counterpart wallet when converting a single Expense or Income entry alone.
 */
export function suggestCounterpartWalletForSingleConvert(
  tx: Transaction,
  accounts: Account[],
  selfIdentifiers: string[] = DEFAULT_SELF_TRANSFER_KEYWORDS
): { walletId: string; isAtm: boolean; reason: string } {
  const validAccounts = getValidUserAccounts(accounts);
  if (validAccounts.length < 2) {
    return { walletId: '', isAtm: false, reason: '' };
  }

  const selfCheck = classifySelfTransferFromItem(
    {
      merchant: tx.notes || '',
      rawTitle: tx.notes || '',
      bankHint: '',
      type: tx.transaction_type === 'income' ? 'income' : 'expense',
    },
    tx.account_id,
    validAccounts,
    selfIdentifiers
  );

  if (selfCheck.isSelfTransfer) {
    const chosenId =
      tx.transaction_type === 'expense'
        ? selfCheck.toWalletId
        : selfCheck.fromWalletId;
    if (chosenId && chosenId !== tx.account_id) {
      return {
        walletId: chosenId,
        isAtm: selfCheck.isAtm,
        reason: selfCheck.reason,
      };
    }
  }

  // Fallback for expense/income if notes mentions ATM explicitly
  if (/\b(atm|cash\s*withdrawal|cash\s*wdl)\b/i.test(tx.notes || '')) {
    const cashAcc = findCashWallet(validAccounts);
    if (cashAcc && cashAcc.id !== tx.account_id) {
      return {
        walletId: cashAcc.id,
        isAtm: true,
        reason: 'ATM / Cash Withdrawal',
      };
    }
  }

  const otherBank = findOtherBankWallet(validAccounts, tx.account_id);
  return {
    walletId: otherBank?.id || '',
    isAtm: false,
    reason: '',
  };
}

/**
 * Scans existing Ledger transactions for:
 * 1. Matching Expense + Income pairs with same amount on two different wallets within ±24 hours.
 * 2. Single Expense/Income entries matching ATM, Cash Withdrawal, Self, or user-configured self identifiers/wallet names.
 */
export function scanHistoricalSelfTransfers(
  transactions: Transaction[],
  accounts: Account[],
  selfIdentifiers: string[] = DEFAULT_SELF_TRANSFER_KEYWORDS
): CleanTransferCandidate[] {
  const validAccounts = getValidUserAccounts(accounts);
  if (validAccounts.length < 2) return [];

  const accountMap = new Map(validAccounts.map((a) => [a.id, a]));
  const eligible = transactions.filter(
    (t) => isEligibleForTransferConversion(t) && accountMap.has(t.account_id)
  );

  const expenses = eligible.filter((t) => t.transaction_type === 'expense');
  const incomes = eligible.filter((t) => t.transaction_type === 'income');

  // Pass 1: Cross-account ±24h matching pairs
  const pairCandidates: {
    exp: Transaction;
    inc: Transaction;
    timeDiff: number;
  }[] = [];

  for (const exp of expenses) {
    const expTs = getTransactionTimestampMs(exp);
    for (const inc of incomes) {
      if (exp.account_id === inc.account_id) continue;
      if (Math.abs((exp.amount - inc.amount) / 100) >= 0.01) continue;
      const timeDiff = Math.abs(expTs - getTransactionTimestampMs(inc));
      if (timeDiff <= TWENTY_FOUR_HOURS_MS) {
        pairCandidates.push({ exp, inc, timeDiff });
      }
    }
  }

  pairCandidates.sort((a, b) => a.timeDiff - b.timeDiff);

  const usedTxIds = new Set<string>();
  const results: CleanTransferCandidate[] = [];

  for (const cand of pairCandidates) {
    if (usedTxIds.has(cand.exp.id) || usedTxIds.has(cand.inc.id)) continue;
    usedTxIds.add(cand.exp.id);
    usedTxIds.add(cand.inc.id);

    const fromAcc = accountMap.get(cand.exp.account_id);
    const toAcc = accountMap.get(cand.inc.account_id);
    if (!fromAcc || !toAcc) continue;

    const note =
      cand.exp.notes?.trim() ||
      cand.inc.notes?.trim() ||
      `Self Transfer • ${fromAcc.name} → ${toAcc.name}`;

    const hrs = Math.round(cand.timeDiff / (60 * 60 * 1000));
    const mins = Math.round(cand.timeDiff / (60 * 1000));
    const timeLabel =
      mins < 1
        ? 'Simultaneous'
        : mins < 60
        ? `${mins}m apart`
        : `${hrs}h apart`;

    results.push({
      id: `clean_pair_${cand.exp.id}_${cand.inc.id}`,
      kind: 'pair',
      amount: cand.exp.amount,
      date: cand.exp.transaction_date || cand.inc.transaction_date,
      time: cand.exp.transaction_time || cand.inc.transaction_time,
      fromWalletId: fromAcc.id,
      toWalletId: toAcc.id,
      fromWalletName: fromAcc.name,
      toWalletName: toAcc.name,
      note,
      reason: `Matched Pair (${timeLabel})`,
      fromTx: cand.exp,
      toTx: cand.inc,
      defaultUpdateCounterpartBalance: false,
    });
  }

  // Pass 2: Unpaired single records matching ATM / Self / Custom UPI / Wallet names
  for (const tx of eligible) {
    if (usedTxIds.has(tx.id)) continue;
    if (!tx.notes?.trim()) continue;

    const selfCheck = classifySelfTransferFromItem(
      {
        merchant: tx.notes,
        rawTitle: tx.notes,
        bankHint: '',
        type: tx.transaction_type === 'income' ? 'income' : 'expense',
      },
      tx.account_id,
      validAccounts,
      selfIdentifiers
    );

    if (!selfCheck.isSelfTransfer) continue;
    if (!selfCheck.fromWalletId || !selfCheck.toWalletId) continue;
    if (selfCheck.fromWalletId === selfCheck.toWalletId) continue;

    const fromAcc = accountMap.get(selfCheck.fromWalletId);
    const toAcc = accountMap.get(selfCheck.toWalletId);
    if (!fromAcc || !toAcc) continue;

    results.push({
      id: `clean_single_${tx.id}`,
      kind: 'single',
      amount: tx.amount,
      date: tx.transaction_date,
      time: tx.transaction_time,
      fromWalletId: fromAcc.id,
      toWalletId: toAcc.id,
      fromWalletName: fromAcc.name,
      toWalletName: toAcc.name,
      note: tx.notes,
      reason: selfCheck.reason || 'Self-Transfer Match',
      singleTx: tx,
      defaultUpdateCounterpartBalance: true,
    });
  }

  // Sort newest first
  results.sort((a, b) => {
    const dateDiff = (b.date || '').localeCompare(a.date || '');
    if (dateDiff !== 0) return dateDiff;
    return (b.time || '').localeCompare(a.time || '');
  });

  return results;
}
