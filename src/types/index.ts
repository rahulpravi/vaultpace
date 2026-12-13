export type AccountType = 'cash' | 'bank' | 'credit' | 'savings' | 'investment';

export interface Account {
  id: string;
  name: string;
  account_type: AccountType;
  currency: string;
  initial_balance: number; // Stored in integer cents
  current_balance: number; // Stored in integer cents (computed)
  color: string;
  icon: string;
  is_archived?: boolean;
  sort_order?: number;
  transaction_count?: number;
}

export type CategoryType = 'expense' | 'income';

export interface Category {
  id: string;
  name: string;
  category_type: CategoryType;
  color: string;
  icon: string;
  is_default?: boolean;
  sort_order?: number;
}

export type TransactionType = 'expense' | 'income' | 'transfer' | 'borrow' | 'lend';

export interface Transaction {
  id: string;
  account_id: string;
  category_id?: string;
  amount: number; // Integer cents (strictly positive)
  transaction_type: TransactionType;
  transaction_date: string; // YYYY-MM-DD
  transaction_time?: string; // HH:MM:SS
  notes?: string;
  to_account_id?: string; // For transfers
  contact_name?: string; // For borrow/lend transactions
  contact_phone?: string; // Phone number for borrow/lend and messaging
  due_date?: string; // For borrow/lend transactions (YYYY-MM-DD)
  is_settled?: boolean; // Settlement status for borrow/lend
  settled_at?: string; // Settlement date
  settled_account_id?: string; // Wallet used to return or collect debt
  is_settlement?: boolean; // True if this record is a debt settlement offset
  settlement_for_id?: string; // Reference to original debt transaction ID if partial/full settlement
  skip_from_balance?: boolean; // When converting historical single income -> transfer without changing source wallet balance
  skip_to_balance?: boolean; // When converting historical single expense -> transfer without changing destination wallet balance
  is_recurring?: boolean; // True if repeats monthly
  recurring_frequency?: 'monthly';
  created_at?: string;
}

export interface ContactDebtSummary {
  contactKey: string;
  contactName: string;
  contactPhone?: string;
  totalLentCents: number;
  totalBorrowedCents: number;
  netBalanceCents: number;
  transactions: Transaction[];
  activeDebtsCount: number;
  settledDebtsCount: number;
  hasOverdue: boolean;
  hasDueSoon: boolean;
  nearestDueDate?: string;
}

export type PeriodType = 'weekly' | 'monthly' | 'yearly' | 'custom';

export interface Budget {
  id: string;
  name: string;
  amount_limit: number; // Integer cents
  period_type: PeriodType;
  start_date: string; // YYYY-MM-DD
  end_date?: string; // YYYY-MM-DD
  notify_threshold: number; // 0.0 - 1.0 (default 0.80)
  category_ids?: string[]; // Empty means all categories
  account_ids?: string[]; // Empty means all accounts
}

export type ThemeMode = 'system' | 'light' | 'dark';

export type AccentColor =
  | 'emerald'
  | 'teal'
  | 'cyan'
  | 'blue'
  | 'indigo'
  | 'violet'
  | 'fuchsia'
  | 'rose'
  | 'amber'
  | 'yellow';

export type AutoLockInterval = 'immediate' | '1m' | '5m' | 'off';

export interface UserSettings {
  theme_mode: ThemeMode;
  accent_color: AccentColor;
  default_currency: string;
  first_day_of_week: number; // 0=Sunday, 1=Monday
  biometrics_enabled: boolean;
  pin_lock_enabled: boolean;
  security_pin?: string;
  last_backup_date?: string;
  notifications_enabled: boolean;
  haptics_enabled: boolean;
  is_balance_hidden?: boolean;
  mask_widget_balances?: boolean;
  has_completed_onboarding?: boolean;
  auto_lock_interval?: AutoLockInterval;
  payment_detector_enabled?: boolean;
  payment_detector_mask_lockscreen?: boolean;
  payment_detector_allowed_packages?: string[];
  self_transfer_identifiers?: string[];
}

export interface DetectedPayment {
  id: string;
  amount: number; // In rupees, e.g. 250.00
  type: 'expense' | 'income' | 'transfer';
  merchant: string;
  bankHint: string;
  sourcePackage: string;
  rawTitle: string;
  timestamp: number;
  status: 'PENDING' | 'AUTO_APPROVED' | 'DISMISSED';
  utr?: string;
  suggestedCategoryId?: string;
  suggestedWalletId?: string;
  suggestedToWalletId?: string;
  pairedIds?: string[]; // Native queue IDs merged into a paired cross-account transfer
  isAutoPaired?: boolean;
  selfTransferReason?: string;
}

// React Navigation Types
export type BottomTabParamList = {
  HomeTab: undefined;
  TransactionsTab: undefined;
  BudgetsTab: undefined;
  AccountsTab: undefined;
  SettingsTab: undefined;
};

export type RootStackParamList = {
  MainTabs: undefined;
  HelpContact: undefined;
  Debts: undefined;
  AddTransaction: undefined;
  AddAccount: undefined;
  AddBudget: undefined;
  Categories: undefined;
};
