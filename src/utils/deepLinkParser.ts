import * as Linking from 'expo-linking';

export type DeepLinkIntent =
  | {
      type: 'add';
      mode: 'expense' | 'income' | 'transfer';
      amount?: string;
      note?: string;
      bankHint?: string;
      fromWalletId?: string;
      toWalletId?: string;
      pendingId?: string;
    }
  | { type: 'pending' }
  | { type: 'debts' }
  | { type: 'ledger' }
  | { type: 'home' }
  | { type: 'unknown'; rawUrl: string };

function extractQueryParam(param: unknown): string | undefined {
  if (typeof param === 'string') return param.trim();
  if (Array.isArray(param) && typeof param[0] === 'string') return param[0].trim();
  return undefined;
}

/**
 * Dedicated parser for VaultPace deep link URLs.
 * Inspects BOTH parsed.hostname and parsed.path because Android custom schemes
 * (e.g. vaultpace://add?mode=expense&amount=250) frequently resolve `hostname: "add"` and `path: ""`.
 */
export function parseDeepLink(url: string | null | undefined): DeepLinkIntent | null {
  if (!url || typeof url !== 'string') return null;

  try {
    const parsed = Linking.parse(url);

    // Normalize target host / path token
    const hostToken = (parsed.hostname || '').toLowerCase().trim();
    const pathToken = (parsed.path || '').toLowerCase().trim().replace(/^\//, '');
    const combinedToken = hostToken || pathToken;

    // Extract mode parameter safely
    const rawMode = extractQueryParam(parsed.queryParams?.mode)?.toLowerCase();
    const modeParam: 'expense' | 'income' | 'transfer' =
      rawMode === 'income' ? 'income' : rawMode === 'transfer' ? 'transfer' : 'expense';

    if (
      combinedToken === 'add' ||
      combinedToken.startsWith('add') ||
      pathToken === 'add' ||
      pathToken.startsWith('add')
    ) {
      return {
        type: 'add',
        mode: modeParam,
        amount: extractQueryParam(parsed.queryParams?.amount),
        note: extractQueryParam(parsed.queryParams?.note),
        bankHint: extractQueryParam(parsed.queryParams?.bankHint),
        fromWalletId: extractQueryParam(parsed.queryParams?.fromWalletId),
        toWalletId: extractQueryParam(parsed.queryParams?.toWalletId),
        pendingId: extractQueryParam(parsed.queryParams?.pendingId),
      };
    }

    if (
      combinedToken === 'pending' ||
      combinedToken.startsWith('pending') ||
      pathToken === 'pending' ||
      pathToken.startsWith('pending')
    ) {
      return { type: 'pending' };
    }

    if (
      combinedToken === 'debts' ||
      combinedToken.startsWith('debts') ||
      pathToken === 'debts' ||
      pathToken.startsWith('debts')
    ) {
      return { type: 'debts' };
    }

    if (
      combinedToken === 'ledger' ||
      combinedToken.startsWith('ledger') ||
      combinedToken === 'transactions' ||
      pathToken === 'ledger' ||
      pathToken.startsWith('ledger') ||
      pathToken === 'transactions'
    ) {
      return { type: 'ledger' };
    }

    if (
      combinedToken === 'home' ||
      combinedToken.startsWith('home') ||
      pathToken === 'home' ||
      pathToken.startsWith('home')
    ) {
      return { type: 'home' };
    }

    return { type: 'unknown', rawUrl: url };
  } catch {
    return { type: 'unknown', rawUrl: url };
  }
}
