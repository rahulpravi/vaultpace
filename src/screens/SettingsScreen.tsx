import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  Image,
  ScrollView,
  TouchableOpacity,
  Switch,
  StyleSheet,
  Share,
  StatusBar,
  Platform,
  AppState,
  Modal,
} from 'react-native';
import { showAlert } from '../store/useAlertStore';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../theme/useTheme';
import { ACCENT_PALETTES } from '../theme/colors';
import {
  useStore,
  DEFAULT_ALLOWED_PACKAGES,
  DEFAULT_SELF_TRANSFER_KEYWORDS,
} from '../store/useStore';
import { ThemeMode, AccentColor, AutoLockInterval } from '../types';
import { BottomTabProps } from '../navigation/types';
import { triggerHaptic } from '../utils/haptics';
import * as LocalAuthentication from 'expo-local-authentication';
import { SetPinModal } from '../components/security/SetPinModal';
import { PinVerificationModal } from '../components/security/PinVerificationModal';
import { exportTransactionsToPdf } from '../utils/exportPdf';
import { exportBackup, pickAndRestoreBackup } from '../utils/backupRestore';
import {
  Sun,
  Moon,
  Smartphone,
  Download,
  RotateCcw,
  HelpCircle,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Lock,
  Vibrate,
  Globe,
  FileText,
  KeyRound,
  Fingerprint,
  Coins,
  CloudUpload,
  CloudDownload,
  Tag,
  Plus,
  Clock,
  LayoutGrid,
  RefreshCw,
  EyeOff,
  Bell,
  CheckCircle2,
  AlertCircle,
  ExternalLink,
  ShieldAlert,
  Sparkles,
  BatteryCharging,
  Info,
  X,
  ArrowLeftRight,
} from 'lucide-react-native';
import { AddCategoryModal } from '../components/domain/AddCategoryModal';
import { syncWidgetsFromStore } from '../widgets/widgetSync';
import {
  PaymentDetectorNative,
  syncPaymentDetectorConfig,
  drainPaymentQueue,
} from '../services/paymentDetectorService';

const WHITELIST_APPS = [
  { id: 'gpay', label: 'Google Pay', pkg: 'com.google.android.apps.nbu.paisa.user', iconColor: '#4285F4' },
  { id: 'phonepe', label: 'PhonePe', pkg: 'com.phonepe.app', iconColor: '#5F259F' },
  { id: 'paytm', label: 'Paytm', pkg: 'net.one97.paytm', iconColor: '#00BAF2' },
  { id: 'bhim', label: 'BHIM UPI', pkg: 'in.org.npci.upiapp', iconColor: '#00843D' },
  { id: 'cred', label: 'CRED', pkg: 'com.dreamplug.androidapp', iconColor: '#1A1A1A' },
  { id: 'slice', label: 'Slice', pkg: 'org.onebanc.slice', iconColor: '#673AB7' },
  { id: 'amazon', label: 'Amazon Pay', pkg: 'in.amazon.mShop.android.shopping', iconColor: '#FF9900' },
  {
    id: 'sms',
    label: 'SMS Bank Alerts',
    pkg: 'com.google.android.apps.messaging',
    additionalPkgs: ['com.samsung.android.messaging', 'com.android.mms'],
    iconColor: '#0284C7',
  },
];

const SIMULATOR_PRESETS: {
  title: string;
  merchant: string;
  text: string;
  pkg: string;
  rawTitle?: string;
  isNegativeTest?: boolean;
}[] = [
  {
    title: 'BHIM (Promo Ad - Negative Test)',
    merchant: 'Ignored Promo Ad',
    text: 'Pay electricity, postpaid, DTH, insurance or any bill of ₹100+',
    rawTitle: "It's Hype Hour! Flat ₹5 cashback is LIVE 🔥",
    pkg: 'in.org.npci.upiapp',
    isNegativeTest: true,
  },
  {
    title: 'Google Pay',
    merchant: 'Starbucks Coffee',
    text: 'Paid ₹350 to Starbucks Coffee via UPI',
    rawTitle: 'Google Pay',
    pkg: 'com.google.android.apps.nbu.paisa.user',
  },
  {
    title: 'PhonePe',
    merchant: 'Rahul Sharma (Received)',
    text: 'Received ₹2,500 from Rahul Sharma via UPI. Ref UTR 412345678901',
    rawTitle: 'PhonePe',
    pkg: 'com.phonepe.app',
  },
  {
    title: 'HDFC Bank SMS',
    merchant: 'Swiggy',
    text: 'Dear Customer, INR 1299.00 debited from a/c **4321 on 28-Nov-26 at Swiggy. UPI Ref 987654321012',
    rawTitle: 'HDFC Bank Alert',
    pkg: 'com.google.android.apps.messaging',
  },
  {
    title: 'Paytm',
    merchant: 'Sharma General Store',
    text: 'Paid ₹180 to Sharma General Store',
    rawTitle: 'Paytm',
    pkg: 'net.one97.paytm',
  },
  {
    title: 'Slice',
    merchant: 'Uber Ride',
    text: 'Spent ₹550 at Uber with Slice Card',
    rawTitle: 'Slice Card',
    pkg: 'org.onebanc.slice',
  },
  {
    title: 'Slice Bank (Self Debit Leg)',
    merchant: 'Self Transfer Leg 1 (₹500)',
    text: 'Dear Customer, Rs.500.00 debited from Slice Bank on 13-Dec-26. Ref UTR 555666777888',
    rawTitle: 'Slice Bank Alert',
    pkg: 'org.onebanc.slice',
  },
  {
    title: 'Fedral Bank (Self Credit Leg)',
    merchant: 'Self Transfer Leg 2 (₹500)',
    text: 'Your Fedral Bank A/c is credited by Rs.500.00 via IMPS. Ref UTR 555666777888',
    rawTitle: 'Fedral Bank SMS',
    pkg: 'com.google.android.apps.messaging',
  },
  {
    title: 'HDFC ATM (Cash Withdrawal)',
    merchant: 'ATM Cash Withdrawal (₹2,000)',
    text: 'Rs.2,000.00 withdrawn at ATM XX4321 from HDFC Bank A/c',
    rawTitle: 'HDFC Bank SMS',
    pkg: 'com.google.android.apps.messaging',
  },
];

const AUTO_LOCK_OPTIONS: { key: AutoLockInterval; label: string }[] = [
  { key: 'immediate', label: 'Instant' },
  { key: '1m', label: '1 Min' },
  { key: '5m', label: '5 Min' },
  { key: 'off', label: 'Off' },
];

export const SettingsScreen: React.FC<BottomTabProps<'SettingsTab'>> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const cleanSlateFinancialRecords = useStore((s) => s.cleanSlateFinancialRecords);
  const restoreBackupData = useStore((s) => s.restoreBackupData);
  const accounts = useStore((s) => s.accounts);
  const categories = useStore((s) => s.categories);
  const budgets = useStore((s) => s.budgets);
  const transactions = useStore((s) => s.transactions);
  const categoryLimits = useStore((s) => s.categoryLimits);
  const getTotalNetWorthCents = useStore((s) => s.getTotalNetWorthCents);
  const setIsAppLocked = useStore((s) => s.setIsAppLocked);
  const resetSecurityPin = useStore((s) => s.resetSecurityPin);

  const [isSetPinModalOpen, setIsSetPinModalOpen] = useState(false);
  const [isAddCategoryModalOpen, setIsAddCategoryModalOpen] = useState(false);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [isExportingBackup, setIsExportingBackup] = useState(false);
  const [isRestoringBackup, setIsRestoringBackup] = useState(false);
  const [pinModalConfig, setPinModalConfig] = useState<{
    visible: boolean;
    title: string;
    subtitle: string;
    actionType: 'destructive' | 'primary';
    onSuccess: () => void;
  }>({
    visible: false,
    title: '',
    subtitle: '',
    actionType: 'primary',
    onSuccess: () => { },
  });

  const handleToggleBiometrics = async (val: boolean) => {
    triggerHaptic('selection');

    if (!val) {
      updateSettings({ biometrics_enabled: false });
      return;
    }

    try {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      if (!hasHardware) {
        showAlert({
          type: 'warning',
          title: 'Biometrics Not Supported',
          message: 'Your device hardware does not support biometric authentication.',
        });
        return;
      }

      const isEnrolled = await LocalAuthentication.isEnrolledAsync();
      if (!isEnrolled) {
        showAlert({
          type: 'warning',
          title: 'Biometrics Not Enrolled',
          message:
            'No Face ID or Fingerprint was detected on this device. Please enroll biometrics in your Android/iOS settings first.',
        });
        return;
      }

      const authResult = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Confirm Biometric Protection for VaultPace',
        fallbackLabel: 'Use PIN',
      });

      if (authResult.success) {
        updateSettings({ biometrics_enabled: true });
        triggerHaptic('success');
        showAlert({
          type: 'success',
          title: 'Biometrics Enabled',
          message:
            'Biometric authentication is now active. Face ID / Fingerprint will be required upon app launch.',
        });
      }
    } catch (e: any) {
      showAlert({
        type: 'error',
        title: 'Authentication Error',
        message: e?.message || 'Could not verify biometrics.',
      });
    }
  };

  const handlePinAction = () => {
    triggerHaptic('light');
    if (settings.pin_lock_enabled) {
      showAlert({
        type: 'security',
        title: 'PIN Security Lock',
        message: 'Your custom 4-digit PIN is currently active. What would you like to do?',
        buttons: [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Change PIN',
            onPress: () => setIsSetPinModalOpen(true),
          },
          {
            text: 'Disable PIN',
            style: 'destructive',
            onPress: () => {
              resetSecurityPin();
              triggerHaptic('success');
              showAlert({
                type: 'success',
                title: 'PIN Removed',
                message: 'PIN protection has been disabled.',
              });
            },
          },
        ],
      });
    } else {
      setIsSetPinModalOpen(true);
    }
  };

  const handleLockNow = () => {
    if (!settings.biometrics_enabled && !settings.pin_lock_enabled) {
      showAlert({
        type: 'security',
        title: 'No Lock Configured',
        message: 'Please enable Biometric Lock or configure a 4-Digit PIN first.',
        buttons: [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Setup PIN',
            onPress: () => setIsSetPinModalOpen(true),
          },
        ],
      });
      return;
    }
    triggerHaptic('warning');
    setIsAppLocked(true);
  };

  const handleExportBackup = async () => {
    triggerHaptic('light');

    const hasSecurityLock =
      Boolean(settings.security_pin) || settings.pin_lock_enabled || settings.biometrics_enabled;

    const performExport = async () => {
      try {
        setIsExportingBackup(true);
        await exportBackup({
          accounts,
          transactions,
          categories,
          budgets,
          categoryLimits,
          settings,
        });
        updateSettings({ last_backup_date: new Date().toISOString() });
        triggerHaptic('success');
      } catch (err: any) {
        showAlert({
          type: 'error',
          title: 'Backup Failed',
          message: err?.message || 'Could not export backup file.',
        });
      } finally {
        setIsExportingBackup(false);
      }
    };

    if (hasSecurityLock && settings.security_pin) {
      setPinModalConfig({
        visible: true,
        title: 'Authorize Backup Export',
        subtitle:
          'Enter your 4-digit PIN to export your complete financial vault (Wallets, Transactions, Debts, Limits).',
        actionType: 'primary',
        onSuccess: performExport,
      });
    } else {
      await performExport();
    }
  };

  const handleRestoreBackup = async () => {
    triggerHaptic('light');

    const hasSecurityLock =
      Boolean(settings.security_pin) || settings.pin_lock_enabled || settings.biometrics_enabled;

    const performRestore = async () => {
      try {
        setIsRestoringBackup(true);
        const result = await pickAndRestoreBackup();
        if (result.canceled) {
          return;
        }
        if (!result.success || !result.data) {
          showAlert({
            type: 'error',
            title: 'Restore Failed',
            message: result.error || 'Invalid or corrupted backup file.',
          });
          return;
        }

        const { data, meta } = result;
        const backupDate = meta?.exported_at
          ? new Date(meta.exported_at).toLocaleDateString()
          : 'Unknown date';

        showAlert({
          type: 'danger',
          title: 'Confirm Restore',
          message:
            `Backup Date: ${backupDate}\n` +
            `Wallets: ${meta?.accountsCount || 0}\n` +
            `Transactions: ${meta?.transactionsCount || 0} (${meta?.debtsCount || 0} loan records)\n\n` +
            `Do you want to restore these records into your VaultPace vault?`,
          buttons: [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Restore Now',
              style: 'destructive',
              onPress: () => {
                restoreBackupData(data);
                triggerHaptic('success');
                showAlert({
                  type: 'success',
                  title: 'Vault Restored',
                  message:
                    'All wallets, transactions, debts/IOUs, and category limits have been restored successfully!',
                });
              },
            },
          ],
        });
      } catch (err: any) {
        showAlert({
          type: 'error',
          title: 'Restore Error',
          message: err?.message || 'Failed to restore backup file.',
        });
      } finally {
        setIsRestoringBackup(false);
      }
    };

    if (hasSecurityLock && settings.security_pin) {
      setPinModalConfig({
        visible: true,
        title: 'Authorize Vault Restore',
        subtitle:
          'Enter your 4-digit PIN to restore data from backup. Restoring will safely replace current records with the backup file.',
        actionType: 'destructive',
        onSuccess: performRestore,
      });
    } else {
      await performRestore();
    }
  };

  const handleExportPdf = async () => {
    triggerHaptic('light');

    const hasSecurityLock =
      Boolean(settings.security_pin) || settings.pin_lock_enabled || settings.biometrics_enabled;

    const performExportPdf = async () => {
      try {
        setIsExportingPdf(true);
        await exportTransactionsToPdf({
          accounts,
          categories,
          budgets,
          transactions,
          settings,
          totalNetWorth: getTotalNetWorthCents(),
        });
        triggerHaptic('success');
      } catch {
        showAlert({
          type: 'error',
          title: 'Export Error',
          message: 'Unable to generate PDF statement.',
        });
      } finally {
        setIsExportingPdf(false);
      }
    };

    if (hasSecurityLock && settings.security_pin) {
      setPinModalConfig({
        visible: true,
        title: 'Authorize PDF Export',
        subtitle:
          'Enter your 4-digit PIN to generate and download your confidential financial PDF statement.',
        actionType: 'primary',
        onSuccess: performExportPdf,
      });
    } else {
      await performExportPdf();
    }
  };

  const handleExportCSV = async () => {
    try {
      triggerHaptic('medium');
      let csv = 'ID,Date,Time,Type,Amount_Cents,Account,Category,Notes\n';
      for (const t of transactions) {
        const acc = accounts.find((a) => a.id === t.account_id)?.name || '';
        const toAcc = t.to_account_id
          ? accounts.find((a) => a.id === t.to_account_id)?.name || ''
          : '';
        const accountLabel =
          t.transaction_type === 'transfer' && toAcc ? `${acc} -> ${toAcc}` : acc;
        const cat =
          t.transaction_type === 'transfer'
            ? 'Self Transfer'
            : categories.find((c) => c.id === t.category_id)?.name || '';
        csv += `"${t.id}","${t.transaction_date}","${t.transaction_time || ''}","${t.transaction_type
          }",${t.amount},"${accountLabel}","${cat}","${t.notes || ''}"\n`;
      }

      await Share.share({
        title: 'VaultPace Ledger CSV',
        message: csv,
      });
    } catch {
      showAlert({
        type: 'error',
        title: 'Export Error',
        message: 'Unable to share CSV ledger.',
      });
    }
  };

  const handleResetData = () => {
    triggerHaptic('warning');

    const hasSecurityLock =
      Boolean(settings.security_pin) || settings.pin_lock_enabled || settings.biometrics_enabled;

    const executeCleanSlate = () => {
      cleanSlateFinancialRecords();
      triggerHaptic('success');
      showAlert({
        type: 'success',
        title: 'Clean Slate Ready',
        message:
          'All financial transactions, wallet balances, and custom limits have been wiped. Your preferences and settings are preserved.',
      });
    };

    const confirmCleanSlate = () => {
      showAlert({
        type: 'danger',
        title: 'Reset All Financial Records?',
        message:
          'Are you sure you want to erase all transactions and reset wallet balances to zero? This action cannot be undone.',
        buttons: [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Wipe Records',
            style: 'destructive',
            onPress: executeCleanSlate,
          },
        ],
      });
    };

    if (hasSecurityLock && settings.security_pin) {
      setPinModalConfig({
        visible: true,
        title: 'Authorize Clean Slate',
        subtitle:
          'Enter your 4-digit PIN to wipe all transactions, wallet balances, and limits. Your security PIN, biometrics, and preferences will NOT be affected.',
        actionType: 'destructive',
        onSuccess: confirmCleanSlate,
      });
    } else {
      confirmCleanSlate();
    }
  };

  const currencyOptions = [
    { code: 'INR', label: 'INR (₹) - Indian Rupee' },
    { code: 'USD', label: 'USD ($) - US Dollar' },
    { code: 'EUR', label: 'EUR (€) - Euro' },
    { code: 'GBP', label: 'GBP (£) - British Pound' },
    { code: 'CAD', label: 'CAD (CA$) - Canadian Dollar' },
    { code: 'AUD', label: 'AUD (A$) - Australian Dollar' },
    { code: 'JPY', label: 'JPY (¥) - Japanese Yen' },
  ];

  const handleToggleWidgetPrivacy = useCallback(
    (val: boolean) => {
      triggerHaptic('selection');
      updateSettings({ mask_widget_balances: val });
    },
    [updateSettings]
  );

  const handleRefreshWidgets = useCallback(async () => {
    triggerHaptic('medium');
    try {
      await syncWidgetsFromStore(useStore.getState());
      showAlert({
        type: 'success',
        title: 'Widgets Synchronized',
        message: 'VaultPace home screen widgets updated successfully.',
      });
    } catch {
      showAlert({
        type: 'error',
        title: 'Sync Failed',
        message: 'Could not refresh home screen widgets.',
      });
    }
  }, []);

  // Smart Payment Detector State & Handlers (Android Only)
  const [hasNotificationAccess, setHasNotificationAccess] = useState(false);
  const [isSideloadGuideExpanded, setIsSideloadGuideExpanded] = useState(false);
  const [isSimulatorModalOpen, setIsSimulatorModalOpen] = useState(false);
  const [newSelfIdentifier, setNewSelfIdentifier] = useState('');

  const selfIdentifiers =
    settings.self_transfer_identifiers ?? DEFAULT_SELF_TRANSFER_KEYWORDS;

  const userAccountsForRules = accounts.filter(
    (a) =>
      a &&
      a.name?.toLowerCase() !== 'consolidated' &&
      a.name?.toLowerCase() !== 'all' &&
      a.id !== 'consolidated' &&
      a.id !== 'all'
  );

  const handleAddSelfIdentifier = useCallback(() => {
    const cleaned = newSelfIdentifier.trim();
    if (!cleaned) return;
    const current = settings.self_transfer_identifiers ?? DEFAULT_SELF_TRANSFER_KEYWORDS;
    const exists = current.some((k) => k.toLowerCase() === cleaned.toLowerCase());
    if (exists) {
      setNewSelfIdentifier('');
      return;
    }
    triggerHaptic('success');
    updateSettings({ self_transfer_identifiers: [...current, cleaned] });
    setNewSelfIdentifier('');
    drainPaymentQueue().catch(() => {});
  }, [newSelfIdentifier, settings.self_transfer_identifiers, updateSettings]);

  const handleRemoveSelfIdentifier = useCallback(
    (keyword: string) => {
      triggerHaptic('light');
      const current = settings.self_transfer_identifiers ?? DEFAULT_SELF_TRANSFER_KEYWORDS;
      const updated = current.filter((k) => k.toLowerCase() !== keyword.toLowerCase());
      updateSettings({ self_transfer_identifiers: updated });
      drainPaymentQueue().catch(() => {});
    },
    [settings.self_transfer_identifiers, updateSettings]
  );

  const checkAccessPermission = useCallback(async () => {
    if (Platform.OS === 'android') {
      const granted = await PaymentDetectorNative.isNotificationAccessGranted();
      setHasNotificationAccess(granted);
    }
  }, []);

  useEffect(() => {
    checkAccessPermission();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        checkAccessPermission();
      }
    });
    return () => sub.remove();
  }, [checkAccessPermission]);

  const handleTogglePaymentDetector = useCallback(async (val: boolean) => {
    triggerHaptic('selection');
    if (val) {
      const granted = await PaymentDetectorNative.isNotificationAccessGranted();
      setHasNotificationAccess(granted);
      if (!granted) {
        showAlert({
          type: 'warning',
          title: 'Notification Access Required',
          message:
            'VaultPace requires Notification Listener access to detect payments from your banking apps. It runs 100% on-device with zero network access.',
          buttons: [
            { text: 'Later', style: 'cancel' },
            {
              text: 'Open Settings',
              style: 'default',
              onPress: () => {
                PaymentDetectorNative.openNotificationAccessSettings();
              },
            },
          ],
        });
      }
      updateSettings({ payment_detector_enabled: true });
    } else {
      updateSettings({ payment_detector_enabled: false });
    }
    syncPaymentDetectorConfig().catch(() => {});
  }, [updateSettings]);

  const handleToggleLockscreenMask = useCallback((val: boolean) => {
    triggerHaptic('selection');
    updateSettings({ payment_detector_mask_lockscreen: val });
    syncPaymentDetectorConfig().catch(() => {});
  }, [updateSettings]);

  const handleToggleAllowedPackage = useCallback((appItem: typeof WHITELIST_APPS[0]) => {
    triggerHaptic('selection');
    const current = settings.payment_detector_allowed_packages || DEFAULT_ALLOWED_PACKAGES;
    const pkgsToToggle = [appItem.pkg, ...(appItem.additionalPkgs || [])];
    const isCurrentlyAllowed = current.includes(appItem.pkg);

    let updated: string[];
    if (isCurrentlyAllowed) {
      updated = current.filter((p) => !pkgsToToggle.includes(p));
    } else {
      updated = Array.from(new Set([...current, ...pkgsToToggle]));
    }

    updateSettings({ payment_detector_allowed_packages: updated });
    syncPaymentDetectorConfig().catch(() => {});
  }, [settings.payment_detector_allowed_packages, updateSettings]);

  const handleSimulateAlert = useCallback(async (preset: typeof SIMULATOR_PRESETS[0]) => {
    setIsSimulatorModalOpen(false);
    triggerHaptic('medium');
    try {
      const titleToPass = preset.rawTitle || preset.title;
      const ok = await PaymentDetectorNative.simulateTestNotification(
        titleToPass,
        preset.text,
        preset.pkg
      );
      if (preset.isNegativeTest) {
        if (!ok) {
          showAlert({
            type: 'success',
            title: 'Negative Test Passed! 🎉',
            message: 'Promotional notification was safely rejected by the filter. No bogus transaction was created!',
          });
        } else {
          showAlert({
            type: 'error',
            title: 'Filter Bypass Warning',
            message: 'The promotional notification passed the filter. Check filter rules.',
          });
        }
      } else {
        if (ok) {
          showAlert({
            type: 'success',
            title: 'Simulated Payment Alert',
            message: `Dispatched test notification from ${preset.title}. Check your device notifications or the Home review banner.`,
          });
        } else {
          showAlert({
            type: 'warning',
            title: 'Simulation Dispatched',
            message: 'Simulated alert was triggered. Ensure the detector is enabled and notifications are allowed.',
          });
        }
      }
    } catch {
      showAlert({
        type: 'error',
        title: 'Simulation Failed',
        message: 'Could not send test notification.',
      });
    }
  }, []);

  return (
    <View style={[styles.root, { backgroundColor: colors.background }]}>
      <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} />

      {/* Screen Header */}
      <View
        style={[
          styles.header,
          {
            paddingTop: Math.max(insets.top, 16),
            backgroundColor: colors.background,
            borderBottomColor: colors.border,
          },
        ]}
      >
        <Text style={[styles.headerTitle, { color: colors.text }]}>Settings & Security</Text>
        <Text style={[styles.headerSubtitle, { color: colors.textMuted }]}>
          Biometrics, randomized PIN pad, data exports & currency
        </Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 120 }]}
      >
        {/* Help & Support Banner */}
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() => {
            triggerHaptic('light');
            (navigation as any).navigate('HelpContact');
          }}
          style={[
            styles.helpCard,
            { backgroundColor: colors.surface, borderColor: colors.border },
          ]}
        >
          <View style={styles.helpIconWrap}>
            <HelpCircle size={22} color={colors.accent} />
          </View>
          <View style={styles.rowCenter}>
            <Text style={[styles.helpTitle, { color: colors.text }]}>
              Help, Support & Contact
            </Text>
            <Text style={[styles.helpDesc, { color: colors.textMuted }]}>
              Interactive FAQ, guides & developer contact
            </Text>
          </View>
          <View style={styles.rowRight}>
            <ChevronRight size={18} color={colors.textMuted} />
          </View>
        </TouchableOpacity>

        {/* =========================================================================
            Visual Appearance & Themes
            ========================================================================= */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>APPEARANCE & THEME</Text>

          <View
            style={[
              styles.cardBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {/* Theme Selector */}
            <View style={styles.settingsRow}>
              <View style={styles.rowCenter}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Display Mode</Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                  {settings.theme_mode.toUpperCase()} MODE
                </Text>
              </View>

              <View style={[styles.themePills, { backgroundColor: colors.surfaceSubtle, flexShrink: 0 }]}>
                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic('selection');
                    updateSettings({ theme_mode: 'light' });
                    syncWidgetsFromStore(useStore.getState()).catch(() => {});
                  }}
                  style={[
                    styles.themePillBtn,
                    settings.theme_mode === 'light' && [
                      styles.themePillActive,
                      { backgroundColor: colors.surface },
                    ],
                  ]}
                >
                  <Sun
                    size={14}
                    color={settings.theme_mode === 'light' ? colors.accent : colors.textMuted}
                  />
                  <Text
                    style={[
                      styles.themePillText,
                      { color: settings.theme_mode === 'light' ? colors.text : colors.textMuted },
                    ]}
                  >
                    Light
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic('selection');
                    updateSettings({ theme_mode: 'dark' });
                    syncWidgetsFromStore(useStore.getState()).catch(() => {});
                  }}
                  style={[
                    styles.themePillBtn,
                    settings.theme_mode === 'dark' && [
                      styles.themePillActive,
                      { backgroundColor: colors.surface },
                    ],
                  ]}
                >
                  <Moon
                    size={14}
                    color={settings.theme_mode === 'dark' ? colors.accent : colors.textMuted}
                  />
                  <Text
                    style={[
                      styles.themePillText,
                      { color: settings.theme_mode === 'dark' ? colors.text : colors.textMuted },
                    ]}
                  >
                    Dark
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => {
                    triggerHaptic('selection');
                    updateSettings({ theme_mode: 'system' });
                    syncWidgetsFromStore(useStore.getState()).catch(() => {});
                  }}
                  style={[
                    styles.themePillBtn,
                    settings.theme_mode === 'system' && [
                      styles.themePillActive,
                      { backgroundColor: colors.surface },
                    ],
                  ]}
                >
                  <Smartphone
                    size={14}
                    color={settings.theme_mode === 'system' ? colors.accent : colors.textMuted}
                  />
                  <Text
                    style={[
                      styles.themePillText,
                      { color: settings.theme_mode === 'system' ? colors.text : colors.textMuted },
                    ]}
                  >
                    Auto
                  </Text>
                </TouchableOpacity>
              </View>
            </View>

            {/* Accent Swatches */}
            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            <View>
              <Text style={[styles.rowTitle, { color: colors.text, marginBottom: 8 }]}>
                Accent Hue ({ACCENT_PALETTES[settings.accent_color]?.label})
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.swatchScroll}
              >
                {(Object.keys(ACCENT_PALETTES) as AccentColor[]).map((key) => {
                  const item = ACCENT_PALETTES[key];
                  const isSelected = settings.accent_color === key;
                  return (
                    <TouchableOpacity
                      key={key}
                      onPress={() => {
                        triggerHaptic('selection');
                        updateSettings({ accent_color: key });
                      }}
                      style={[
                        styles.swatchCircle,
                        {
                          backgroundColor: item.primary,
                          borderColor: isSelected ? colors.text : 'transparent',
                          borderWidth: isSelected ? 3 : 0,
                        },
                      ]}
                    />
                  );
                })}
              </ScrollView>
            </View>
          </View>
        </View>

        {/* =========================================================================
            Regional Defaults (Base Currency)
            ========================================================================= */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>REGIONAL DEFAULTS</Text>

          <View
            style={[
              styles.cardBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.cardRow}>
              <View style={styles.iconWithLabel}>
                <Globe size={18} color={colors.accent} />
                <View>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>Base Currency</Text>
                  <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                    Default across accounts, analytics & PDF statements
                  </Text>
                </View>
              </View>
            </View>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={[styles.swatchScroll, { marginTop: 10 }]}
            >
              {currencyOptions.map((c) => {
                const isSelected = settings.default_currency === c.code;
                return (
                  <TouchableOpacity
                    key={c.code}
                    onPress={() => {
                      triggerHaptic('selection');
                      updateSettings({ default_currency: c.code });
                    }}
                    style={[
                      styles.currencyPill,
                      {
                        backgroundColor: isSelected ? colors.accent : colors.surfaceSubtle,
                        borderColor: isSelected ? colors.accent : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.currencyPillText,
                        { color: isSelected ? colors.onAccent : colors.text },
                      ]}
                    >
                      {c.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>

        {/* =========================================================================
            Categories Management
            ========================================================================= */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
            CATEGORIES & GROUPS
          </Text>

          <View
            style={[
              styles.cardBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.settingsRow}>
              <View style={styles.rowIconWrap}>
                <Tag size={20} color={colors.accent} />
              </View>
              <View style={styles.rowCenter}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Custom Categories</Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                  {categories.length} total categories ({categories.filter((c) => !c.is_default).length} custom)
                </Text>
              </View>

              <View style={styles.rowRight}>
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => {
                    triggerHaptic('light');
                    setIsAddCategoryModalOpen(true);
                  }}
                  style={[
                    styles.categoryActionBtn,
                    { backgroundColor: colors.accentLight, borderColor: colors.accent + '30' },
                  ]}
                >
                  <Plus size={13} color={colors.accent} strokeWidth={2.5} />
                  <Text style={[styles.categoryActionBtnText, { color: colors.accent }]}>
                    Add Category
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </View>

        {/* =========================================================================
            Authentication & Security
            ========================================================================= */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
            SECURITY & AUTHENTICATION
          </Text>

          <View
            style={[
              styles.cardBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {/* Biometric Lock Toggle */}
            <View style={styles.settingsRow}>
              <View style={styles.rowIconWrap}>
                <Fingerprint size={20} color={colors.accent} />
              </View>
              <View style={styles.rowCenter}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Biometric Lock</Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                  Unlock with Face ID / Fingerprint on launch
                </Text>
              </View>
              <View style={styles.rowRight}>
                <Switch
                  value={settings.biometrics_enabled}
                  onValueChange={handleToggleBiometrics}
                  trackColor={{
                    false: isDark ? '#334155' : '#CBD5E1',
                    true: colors.accent,
                  }}
                  thumbColor={
                    Platform.OS === 'android'
                      ? settings.biometrics_enabled
                        ? colors.onAccent || '#FFFFFF'
                        : isDark
                          ? '#64748B'
                          : '#FFFFFF'
                      : undefined
                  }
                  ios_backgroundColor={isDark ? '#334155' : '#CBD5E1'}
                />
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            {/* Custom PIN Lock */}
            <TouchableOpacity onPress={handlePinAction} style={styles.settingsRow}>
              <View style={styles.rowIconWrap}>
                <KeyRound size={20} color={colors.accent} />
              </View>
              <View style={styles.rowCenter}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Custom PIN Lock</Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                  {settings.pin_lock_enabled
                    ? '4-Digit PIN is active • Tap to change or remove'
                    : 'Set up scrambled numeric PIN keypad lock'}
                </Text>
              </View>
              <View style={styles.rowRight}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '700',
                    color: settings.pin_lock_enabled ? colors.accent : colors.textMuted,
                  }}
                >
                  {settings.pin_lock_enabled ? 'Configured' : 'Setup'}
                </Text>
                <ChevronRight size={16} color={colors.textMuted} />
              </View>
            </TouchableOpacity>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            {/* Immediate Lock Vault Button */}
            <TouchableOpacity onPress={handleLockNow} style={styles.settingsRow}>
              <View style={styles.rowIconWrap}>
                <Lock size={18} color={colors.accent} />
              </View>
              <View style={styles.rowCenter}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Lock Vault Now</Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                  Instantly activate lock screen to test security
                </Text>
              </View>
              <View style={styles.rowRight}>
                <ChevronRight size={16} color={colors.textMuted} />
              </View>
            </TouchableOpacity>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            {/* Auto-Lock Vault */}
            <View>
              <View style={styles.settingsRow}>
                <View style={styles.rowIconWrap}>
                  <Clock size={18} color={colors.accent} />
                </View>
                <View style={styles.rowCenter}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>Auto-Lock Vault</Text>
                  <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                    Lock app when minimized or sent to background
                  </Text>
                </View>
              </View>

              <View
                style={[
                  styles.themePills,
                  { backgroundColor: colors.surfaceSubtle, marginTop: 12 },
                ]}
              >
                {AUTO_LOCK_OPTIONS.map((opt) => {
                  const isSelected = (settings.auto_lock_interval || 'immediate') === opt.key;
                  return (
                    <TouchableOpacity
                      key={opt.key}
                      onPress={() => {
                        triggerHaptic('selection');
                        updateSettings({ auto_lock_interval: opt.key });
                      }}
                      style={[
                        styles.themePillBtn,
                        { flex: 1, justifyContent: 'center', paddingHorizontal: 4 },
                        isSelected && [
                          styles.themePillActive,
                          { backgroundColor: colors.surface },
                        ],
                      ]}
                    >
                      <Text
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.8}
                        style={[
                          styles.themePillText,
                          { color: isSelected ? colors.text : colors.textMuted },
                        ]}
                      >
                        {opt.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            {/* Haptic tactile feedback */}
            <View style={styles.settingsRow}>
              <View style={styles.rowIconWrap}>
                <Vibrate size={18} color={colors.accent} />
              </View>
              <View style={styles.rowCenter}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>Haptic Feedback</Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                  Tactile vibration on keypad presses and navigation
                </Text>
              </View>
              <View style={styles.rowRight}>
                <Switch
                  value={settings.haptics_enabled}
                  onValueChange={(val) => {
                    triggerHaptic('selection');
                    updateSettings({ haptics_enabled: val });
                  }}
                  trackColor={{
                    false: isDark ? '#334155' : '#CBD5E1',
                    true: colors.accent,
                  }}
                  thumbColor={
                    Platform.OS === 'android'
                      ? settings.haptics_enabled
                        ? colors.onAccent || '#FFFFFF'
                        : isDark
                          ? '#64748B'
                          : '#FFFFFF'
                      : undefined
                  }
                  ios_backgroundColor={isDark ? '#334155' : '#CBD5E1'}
                />
              </View>
            </View>
          </View>
        </View>

        {/* =========================================================================
            Android Home Screen Widgets
            ========================================================================= */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
            HOME SCREEN WIDGETS
          </Text>

          <View
            style={[
              styles.cardBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {/* Mask Widget Balances by Default Toggle */}
            <View style={styles.settingsRow}>
              <View style={styles.rowIconWrap}>
                <EyeOff size={20} color={colors.accent} />
              </View>
              <View style={styles.rowCenter}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  Mask Widget Balances by Default
                </Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                  Hide net worth & amounts on Android home screen until tapped
                </Text>
              </View>
              <View style={styles.rowRight}>
                <Switch
                  value={settings.mask_widget_balances !== false}
                  onValueChange={handleToggleWidgetPrivacy}
                  trackColor={{
                    false: isDark ? '#334155' : '#CBD5E1',
                    true: colors.accent,
                  }}
                  thumbColor={
                    Platform.OS === 'android'
                      ? settings.mask_widget_balances !== false
                        ? colors.onAccent || '#FFFFFF'
                        : isDark
                          ? '#64748B'
                          : '#FFFFFF'
                      : undefined
                  }
                  ios_backgroundColor={isDark ? '#334155' : '#CBD5E1'}
                />
              </View>
            </View>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            {/* Refresh Home Widgets Manual Sync Button */}
            <TouchableOpacity onPress={handleRefreshWidgets} style={styles.settingsRow}>
              <View style={styles.rowIconWrap}>
                <RefreshCw size={18} color={colors.accent} />
              </View>
              <View style={styles.rowCenter}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  Refresh Home Widgets
                </Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                  Instantly push latest balances & monthly caps to home screen
                </Text>
              </View>
              <View style={styles.rowRight}>
                <ChevronRight size={16} color={colors.textMuted} />
              </View>
            </TouchableOpacity>
          </View>
        </View>

        {/* =========================================================================
            Smart Payment Detector (100% Offline-First) — Android Only
            ========================================================================= */}
        {Platform.OS === 'android' && (
          <View style={styles.section}>
            <View style={styles.sectionTitleRow}>
              <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
                SMART PAYMENT DETECTOR
              </Text>
              <View
                style={[
                  styles.detectorStatusBadge,
                  {
                    backgroundColor: !settings.payment_detector_enabled
                      ? isDark
                        ? '#1E293B'
                        : '#F1F5F9'
                      : hasNotificationAccess
                      ? isDark
                        ? 'rgba(16, 185, 129, 0.15)'
                        : '#ECFDF5'
                      : isDark
                      ? 'rgba(245, 158, 11, 0.15)'
                      : '#FFFBEB',
                  },
                ]}
              >
                <View
                  style={[
                    styles.statusDot,
                    {
                      backgroundColor: !settings.payment_detector_enabled
                        ? '#94A3B8'
                        : hasNotificationAccess
                        ? '#10B981'
                        : '#F59E0B',
                    },
                  ]}
                />
                <Text
                  style={[
                    styles.detectorStatusText,
                    {
                      color: !settings.payment_detector_enabled
                        ? colors.textMuted
                        : hasNotificationAccess
                        ? '#10B981'
                        : '#F59E0B',
                    },
                  ]}
                >
                  {!settings.payment_detector_enabled
                    ? 'Disabled'
                    : hasNotificationAccess
                    ? 'Active & Listening'
                    : 'Permission Needed'}
                </Text>
              </View>
            </View>

            <View
              style={[
                styles.cardBox,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              {/* Master Switch */}
              <View style={styles.settingsRow}>
                <View style={styles.rowIconWrap}>
                  <Bell size={20} color={colors.accent} />
                </View>
                <View style={styles.rowCenter}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    Automatic Payment Detector
                  </Text>
                  <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                    100% offline-first • Detects UPI & SMS payments in background
                  </Text>
                </View>
                <View style={styles.rowRight}>
                  <Switch
                    value={Boolean(settings.payment_detector_enabled)}
                    onValueChange={handleTogglePaymentDetector}
                    trackColor={{
                      false: isDark ? '#334155' : '#CBD5E1',
                      true: colors.accent,
                    }}
                    thumbColor={
                      Platform.OS === 'android'
                        ? settings.payment_detector_enabled
                          ? colors.onAccent || '#FFFFFF'
                          : isDark
                          ? '#64748B'
                          : '#FFFFFF'
                        : undefined
                    }
                    ios_backgroundColor={isDark ? '#334155' : '#CBD5E1'}
                  />
                </View>
              </View>

              {/* Permission Banner if enabled but not granted */}
              {settings.payment_detector_enabled && !hasNotificationAccess && (
                <>
                  <View style={[styles.divider, { backgroundColor: colors.border }]} />
                  <View
                    style={[
                      styles.permissionAlertCard,
                      {
                        backgroundColor: isDark ? 'rgba(245, 158, 11, 0.1)' : '#FFFBEB',
                        borderColor: isDark ? 'rgba(245, 158, 11, 0.3)' : '#FDE68A',
                      },
                    ]}
                  >
                    <View style={styles.permissionAlertLeft}>
                      <AlertCircle size={18} color="#F59E0B" />
                      <View style={{ flex: 1 }}>
                        <Text style={[styles.permissionAlertTitle, { color: isDark ? '#FDE68A' : '#92400E' }]}>
                          Notification Access Required
                        </Text>
                        <Text style={[styles.permissionAlertDesc, { color: isDark ? '#CBD5E1' : '#B45309' }]}>
                          Android requires permission to read incoming payment alerts from banking apps.
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => PaymentDetectorNative.openNotificationAccessSettings()}
                      style={[styles.grantPermissionBtn, { backgroundColor: '#F59E0B' }]}
                    >
                      <Text style={styles.grantPermissionBtnText}>Grant Access</Text>
                    </TouchableOpacity>
                  </View>
                </>
              )}

              <View style={[styles.divider, { backgroundColor: colors.border }]} />

              {/* Lockscreen Privacy Mask Toggle */}
              <View style={styles.settingsRow}>
                <View style={styles.rowIconWrap}>
                  <EyeOff size={19} color={colors.accent} />
                </View>
                <View style={styles.rowCenter}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    Mask Amounts on Lock Screen
                  </Text>
                  <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                    Hide transaction values from lockscreen heads-up cards
                  </Text>
                </View>
                <View style={styles.rowRight}>
                  <Switch
                    value={Boolean(settings.payment_detector_mask_lockscreen)}
                    onValueChange={handleToggleLockscreenMask}
                    trackColor={{
                      false: isDark ? '#334155' : '#CBD5E1',
                      true: colors.accent,
                    }}
                    thumbColor={
                      Platform.OS === 'android'
                        ? settings.payment_detector_mask_lockscreen
                          ? colors.onAccent || '#FFFFFF'
                          : isDark
                          ? '#64748B'
                          : '#FFFFFF'
                        : undefined
                    }
                    ios_backgroundColor={isDark ? '#334155' : '#CBD5E1'}
                  />
                </View>
              </View>

              <View style={[styles.divider, { backgroundColor: colors.border }]} />

              {/* Sideloaded APK Helper Accordion */}
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => {
                  triggerHaptic('light');
                  setIsSideloadGuideExpanded(!isSideloadGuideExpanded);
                }}
                style={styles.settingsRow}
              >
                <View style={styles.rowIconWrap}>
                  <ShieldAlert size={19} color={colors.accent} />
                </View>
                <View style={styles.rowCenter}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    Sideloaded APK Setup Guide
                  </Text>
                  <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                    Fix "Restricted setting" on Android 13/14+
                  </Text>
                </View>
                <View style={styles.rowRight}>
                  {isSideloadGuideExpanded ? (
                    <ChevronUp size={18} color={colors.textMuted} />
                  ) : (
                    <ChevronDown size={18} color={colors.textMuted} />
                  )}
                </View>
              </TouchableOpacity>

              {isSideloadGuideExpanded && (
                <View
                  style={[
                    styles.sideloadGuideContainer,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <Text style={[styles.sideloadGuideHeader, { color: colors.text }]}>
                    How to enable on Android 13 & 14+:
                  </Text>
                  <Text style={[styles.sideloadStep, { color: colors.textMuted }]}>
                    1. Tap <Text style={{ fontWeight: '700', color: colors.text }}>"Open App Info"</Text> below.
                  </Text>
                  <Text style={[styles.sideloadStep, { color: colors.textMuted }]}>
                    2. In system App Info, tap the <Text style={{ fontWeight: '700', color: colors.text }}>3 dots (⋮)</Text> in the top-right corner.
                  </Text>
                  <Text style={[styles.sideloadStep, { color: colors.textMuted }]}>
                    3. Select <Text style={{ fontWeight: '700', color: colors.text }}>"Allow restricted settings"</Text> and verify with your PIN/Fingerprint.
                  </Text>
                  <Text style={[styles.sideloadStep, { color: colors.textMuted }]}>
                    4. Return here and tap <Text style={{ fontWeight: '700', color: colors.text }}>"Notification Access"</Text> to toggle VaultPace on.
                  </Text>

                  <View style={styles.sideloadActionBtnsRow}>
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => {
                        triggerHaptic('light');
                        PaymentDetectorNative.openAppDetailsSettings();
                      }}
                      style={[styles.sideloadActionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                    >
                      <Info size={14} color={colors.text} />
                      <Text style={[styles.sideloadActionBtnText, { color: colors.text }]}>
                        Open App Info
                      </Text>
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => {
                        triggerHaptic('light');
                        PaymentDetectorNative.openBatteryOptimizationSettings();
                      }}
                      style={[styles.sideloadActionBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
                    >
                      <BatteryCharging size={14} color={colors.text} />
                      <Text style={[styles.sideloadActionBtnText, { color: colors.text }]}>
                        Disable Battery Limits
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              <View style={[styles.divider, { backgroundColor: colors.border }]} />

              {/* Supported Banking & Payment Apps Whitelist */}
              <View style={{ paddingVertical: 6 }}>
                <Text style={[styles.whitelistTitle, { color: colors.text }]}>
                  Monitored Financial Apps
                </Text>
                <Text style={[styles.whitelistSubtitle, { color: colors.textMuted }]}>
                  Only notifications from toggled apps are processed. All others are ignored.
                </Text>

                <View style={styles.whitelistGrid}>
                  {WHITELIST_APPS.map((item) => {
                    const allowedPkgs = settings.payment_detector_allowed_packages || DEFAULT_ALLOWED_PACKAGES;
                    const isChecked = allowedPkgs.includes(item.pkg);
                    return (
                      <TouchableOpacity
                        key={item.id}
                        activeOpacity={0.8}
                        onPress={() => handleToggleAllowedPackage(item)}
                        style={[
                          styles.whitelistAppRow,
                          {
                            backgroundColor: colors.surfaceSubtle,
                            borderColor: isChecked ? colors.accent + '40' : colors.border,
                          },
                        ]}
                      >
                        <View style={styles.whitelistAppLeft}>
                          <View
                            style={[
                              styles.whitelistAppDot,
                              { backgroundColor: item.iconColor },
                            ]}
                          />
                          <Text style={[styles.whitelistAppName, { color: colors.text }]}>
                            {item.label}
                          </Text>
                        </View>
                        <Switch
                          value={isChecked}
                          onValueChange={() => handleToggleAllowedPackage(item)}
                          trackColor={{
                            false: isDark ? '#334155' : '#CBD5E1',
                            true: colors.accent,
                          }}
                          thumbColor={
                            Platform.OS === 'android'
                              ? isChecked
                                ? colors.onAccent || '#FFFFFF'
                                : isDark
                                ? '#64748B'
                                : '#FFFFFF'
                              : undefined
                          }
                          ios_backgroundColor={isDark ? '#334155' : '#CBD5E1'}
                        />
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={[styles.divider, { backgroundColor: colors.border }]} />

              {/* Self-Transfer Rules Card */}
              <View style={{ paddingVertical: 6 }}>
                <View style={styles.selfRulesHeaderRow}>
                  <View style={styles.selfRulesTitleWrap}>
                    <ArrowLeftRight size={17} color={isDark ? '#38BDF8' : '#0284C7'} />
                    <Text style={[styles.whitelistTitle, { color: colors.text, marginBottom: 0 }]}>
                      Self-Transfer Rules
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.selfPairBadge,
                      {
                        backgroundColor: 'rgba(14, 165, 233, 0.14)',
                        borderColor: 'rgba(14, 165, 233, 0.35)',
                      },
                    ]}
                  >
                    <Text style={[styles.selfPairBadgeText, { color: isDark ? '#38BDF8' : '#0284C7' }]}>
                      Auto-Pairs in 3m
                    </Text>
                  </View>
                </View>

                <Text style={[styles.whitelistSubtitle, { color: colors.textMuted, marginTop: 4 }]}>
                  Payments matching your own names, UPI IDs, wallets, or ATM withdrawals auto-classify as ↔ Transfers.
                </Text>

                {/* Auto-Inferred Wallet Names */}
                {userAccountsForRules.length > 0 && (
                  <View style={styles.selfSubGroup}>
                    <Text style={[styles.selfSubLabel, { color: colors.textSubtle }]}>
                      LINKED WALLETS (AUTO-MATCHED)
                    </Text>
                    <View style={styles.chipsWrap}>
                      {userAccountsForRules.map((acc) => (
                        <View
                          key={acc.id}
                          style={[
                            styles.autoWalletChip,
                            {
                              backgroundColor: colors.surfaceSubtle,
                              borderColor: colors.border,
                            },
                          ]}
                        >
                          <Text style={[styles.autoWalletChipText, { color: colors.textMuted }]}>
                            {acc.name}
                          </Text>
                        </View>
                      ))}
                    </View>
                  </View>
                )}

                {/* User Custom Names / UPI VPAs / Keywords */}
                <View style={styles.selfSubGroup}>
                  <Text style={[styles.selfSubLabel, { color: colors.textSubtle }]}>
                    OWN NAMES, UPI IDs & KEYWORDS
                  </Text>
                  <View style={styles.chipsWrap}>
                    {selfIdentifiers.map((kw) => (
                      <View
                        key={kw}
                        style={[
                          styles.selfRuleChip,
                          {
                            backgroundColor: 'rgba(14, 165, 233, 0.12)',
                            borderColor: 'rgba(14, 165, 233, 0.35)',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.selfRuleChipText,
                            { color: isDark ? '#38BDF8' : '#0284C7' },
                          ]}
                        >
                          {kw}
                        </Text>
                        <TouchableOpacity
                          onPress={() => handleRemoveSelfIdentifier(kw)}
                          hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                          accessibilityLabel={`Remove ${kw}`}
                        >
                          <X size={12} color={isDark ? '#38BDF8' : '#0284C7'} />
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                </View>

                {/* Add New Name / UPI VPA Input */}
                <View style={styles.selfAddInputRow}>
                  <TextInput
                    value={newSelfIdentifier}
                    onChangeText={setNewSelfIdentifier}
                    onSubmitEditing={handleAddSelfIdentifier}
                    placeholder="Add name or UPI ID (e.g. rahul, rahulpr@okaxis)"
                    placeholderTextColor={colors.textMuted + '80'}
                    returnKeyType="done"
                    autoCapitalize="none"
                    autoCorrect={false}
                    style={[
                      styles.selfRuleInput,
                      {
                        backgroundColor: colors.surfaceSubtle,
                        borderColor: colors.border,
                        color: colors.text,
                      },
                    ]}
                  />
                  <TouchableOpacity
                    activeOpacity={0.75}
                    onPress={handleAddSelfIdentifier}
                    style={[
                      styles.selfAddBtn,
                      {
                        backgroundColor: newSelfIdentifier.trim()
                          ? isDark
                            ? '#0284C7'
                            : '#0284C7'
                          : colors.surfaceSubtle,
                        borderColor: newSelfIdentifier.trim() ? '#0284C7' : colors.border,
                      },
                    ]}
                  >
                    <Plus
                      size={15}
                      color={newSelfIdentifier.trim() ? '#FFFFFF' : colors.textMuted}
                      strokeWidth={2.5}
                    />
                    <Text
                      style={[
                        styles.selfAddBtnText,
                        { color: newSelfIdentifier.trim() ? '#FFFFFF' : colors.textMuted },
                      ]}
                    >
                      Add
                    </Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={[styles.divider, { backgroundColor: colors.border }]} />

              {/* Test Simulator Trigger Button */}
              <TouchableOpacity
                activeOpacity={0.7}
                onPress={() => {
                  triggerHaptic('light');
                  setIsSimulatorModalOpen(true);
                }}
                style={styles.settingsRow}
              >
                <View style={styles.rowIconWrap}>
                  <Sparkles size={19} color={colors.accent} />
                </View>
                <View style={styles.rowCenter}>
                  <Text style={[styles.rowTitle, { color: colors.text }]}>
                    Test Detector (Simulate UPI Alert)
                  </Text>
                  <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                    Test background parsing with sample GPay, PhonePe, or SMS alerts
                  </Text>
                </View>
                <View style={styles.rowRight}>
                  <ChevronRight size={16} color={colors.textMuted} />
                </View>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* =========================================================================
            Offline-First Zero-Config Backup & Restore
            ========================================================================= */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
            BACKUP & RESTORE (OFFLINE-FIRST)
          </Text>

          <View
            style={[
              styles.cardBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {/* Export Backup */}
            <TouchableOpacity
              onPress={handleExportBackup}
              disabled={isExportingBackup}
              style={styles.settingsRow}
            >
              <View style={styles.rowIconWrap}>
                <CloudUpload size={20} color={colors.accent} />
              </View>
              <View style={styles.rowCenter}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  {isExportingBackup ? 'Preparing Backup...' : 'Export Backup'}
                </Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                  Save offline JSON vault snapshot to Google Drive or local storage
                </Text>
              </View>
              <View style={styles.rowRight}>
                {settings.last_backup_date ? (
                  <Text style={{ fontSize: 11, fontWeight: '700', color: colors.accent }}>
                    {new Date(settings.last_backup_date).toLocaleDateString()}
                  </Text>
                ) : null}
                <ChevronRight size={16} color={colors.textMuted} />
              </View>
            </TouchableOpacity>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            {/* Restore Backup */}
            <TouchableOpacity
              onPress={handleRestoreBackup}
              disabled={isRestoringBackup}
              style={styles.settingsRow}
            >
              <View style={styles.rowIconWrap}>
                <CloudDownload size={20} color={colors.accent} />
              </View>
              <View style={styles.rowCenter}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  {isRestoringBackup ? 'Reading File...' : 'Restore Backup'}
                </Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                  Select & restore backup file directly from Google Drive or device
                </Text>
              </View>
              <View style={styles.rowRight}>
                <ChevronRight size={16} color={colors.textMuted} />
              </View>
            </TouchableOpacity>
          </View>
        </View>

        {/* =========================================================================
            Data Portability & PDF Export
            ========================================================================= */}
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.textMuted }]}>
            DATA PORTABILITY & EXPORTS
          </Text>

          <View
            style={[
              styles.cardBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            {/* Debts & IOUs Tracker */}
            <TouchableOpacity
              onPress={() => {
                triggerHaptic('light');
                navigation.navigate('Debts' as any);
              }}
              style={styles.settingsRow}
            >
              <View style={styles.rowIconWrap}>
                <Coins size={20} color={colors.accent} />
              </View>
              <View style={styles.rowCenter}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  Debts & IOUs (Loan Tracker)
                </Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                  Track borrowed & lent money with contacts and settlements
                </Text>
              </View>
              <View style={styles.rowRight}>
                <ChevronRight size={16} color={colors.textMuted} />
              </View>
            </TouchableOpacity>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            {/* Export PDF */}
            <TouchableOpacity
              onPress={handleExportPdf}
              disabled={isExportingPdf}
              style={styles.settingsRow}
            >
              <View style={styles.rowIconWrap}>
                <FileText size={20} color={colors.accent} />
              </View>
              <View style={styles.rowCenter}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  {isExportingPdf ? 'Generating PDF...' : 'Export PDF Statement'}
                </Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                  Formatted document with balances & transaction history
                </Text>
              </View>
              <View style={styles.rowRight}>
                <ChevronRight size={16} color={colors.textMuted} />
              </View>
            </TouchableOpacity>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            {/* Export CSV */}
            <TouchableOpacity onPress={handleExportCSV} style={styles.settingsRow}>
              <View style={styles.rowIconWrap}>
                <Download size={18} color={colors.accent} />
              </View>
              <View style={styles.rowCenter}>
                <Text style={[styles.rowTitle, { color: colors.text }]}>
                  Export CSV Spreadsheet
                </Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                  Table formatted for Excel, Google Sheets, Numbers
                </Text>
              </View>
              <View style={styles.rowRight}>
                <ChevronRight size={16} color={colors.textMuted} />
              </View>
            </TouchableOpacity>

            <View style={[styles.divider, { backgroundColor: colors.border }]} />

            {/* Reset Database */}
            <TouchableOpacity onPress={handleResetData} style={styles.settingsRow}>
              <View style={styles.rowIconWrap}>
                <RotateCcw size={18} color={colors.danger} />
              </View>
              <View style={styles.rowCenter}>
                <Text style={[styles.rowTitle, { color: colors.danger }]}>
                  Reset Records (Clean Slate)
                </Text>
                <Text style={[styles.rowSubtitle, { color: colors.textMuted }]}>
                  Reset database to zero transactions & default INR wallets
                </Text>
              </View>
              <View style={styles.rowRight}>
                <ChevronRight size={16} color={colors.textMuted} />
              </View>
            </TouchableOpacity>
          </View>
        </View>

        {/* System Verification Badge */}
        <View
          style={[
            styles.privacyFooter,
            { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
          ]}
        >
          <Image
            source={require('../../assets/logo.png')}
            style={styles.badgeLogo}
            resizeMode="contain"
          />
          <View style={{ flex: 1 }}>
            <Text style={[styles.privacyTitle, { color: colors.text }]}>
              VaultPace Mobile v2.0.0
            </Text>
            <Text style={[styles.privacyDesc, { color: colors.textMuted }]}>
              Zero tracking • 100% on-device SQLite/AsyncStorage • Biometric & scrambled PIN protected
            </Text>
          </View>
        </View>
      </ScrollView>

      {/* Set PIN Modal */}
      <SetPinModal
        visible={isSetPinModalOpen}
        onClose={() => setIsSetPinModalOpen(false)}
      />

      {/* Reusable Security PIN Verification Modal */}
      <PinVerificationModal
        visible={pinModalConfig.visible}
        title={pinModalConfig.title}
        subtitle={pinModalConfig.subtitle}
        actionType={pinModalConfig.actionType}
        onSuccess={pinModalConfig.onSuccess}
        onClose={() => setPinModalConfig((prev) => ({ ...prev, visible: false }))}
      />

      {/* Add Custom Category Modal */}
      <AddCategoryModal
        visible={isAddCategoryModalOpen}
        onClose={() => setIsAddCategoryModalOpen(false)}
      />

      {/* Test Detector Preset Simulator Modal */}
      <Modal
        visible={isSimulatorModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIsSimulatorModalOpen(false)}
      >
        <View style={styles.simulatorModalOverlay}>
          <View
            style={[
              styles.simulatorModalContent,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <View style={styles.simulatorHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.simulatorTitle, { color: colors.text }]}>
                  Test Payment Detector
                </Text>
                <Text style={[styles.simulatorSubtitle, { color: colors.textMuted }]}>
                  Select a sample notification to dispatch into the detector engine
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setIsSimulatorModalOpen(false)}
                style={[styles.simulatorCloseBtn, { backgroundColor: colors.surfaceSubtle }]}
              >
                <X size={18} color={colors.text} />
              </TouchableOpacity>
            </View>

            <ScrollView style={{ maxHeight: 380 }} showsVerticalScrollIndicator={false}>
              {SIMULATOR_PRESETS.map((preset, index) => (
                <TouchableOpacity
                  key={index}
                  activeOpacity={0.75}
                  onPress={() => handleSimulateAlert(preset)}
                  style={[
                    styles.presetCard,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <View style={styles.presetTopRow}>
                    <Text
                      style={[
                        styles.presetAppTag,
                        { color: preset.isNegativeTest ? colors.danger : colors.accent },
                      ]}
                    >
                      {preset.title}
                    </Text>
                    <Text style={[styles.presetMerchant, { color: colors.text }]}>
                      {preset.merchant}
                    </Text>
                  </View>
                  <Text style={[styles.presetBody, { color: colors.textMuted }]} numberOfLines={2}>
                    "{preset.text}"
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  header: {
    paddingHorizontal: 20,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.5,
  },
  headerSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  content: {
    padding: 20,
  },
  helpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    marginBottom: 20,
  },
  helpLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  helpIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  helpDesc: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 8,
    marginLeft: 4,
  },
  cardBox: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 16,
  },
  settingsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 4,
  },
  rowIconWrap: {
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowCenter: {
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  rowRight: {
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  cardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  iconWithLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  rowTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  rowSubtitle: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
    lineHeight: 16,
  },
  divider: {
    height: 1,
    marginVertical: 14,
  },
  themePills: {
    flexDirection: 'row',
    borderRadius: 12,
    padding: 3,
  },
  themePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
  },
  themePillActive: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 2,
    elevation: 2,
  },
  themePillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  swatchScroll: {
    flexDirection: 'row',
  },
  swatchCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    marginRight: 10,
  },
  currencyPill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    marginRight: 8,
  },
  currencyPillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 4,
  },
  actionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    flexShrink: 1,
    minWidth: 0,
  },
  actionTitle: {
    fontSize: 14,
    fontWeight: '700',
  },
  actionSubtitle: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
    lineHeight: 16,
  },
  privacyFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderRadius: 20,
    borderWidth: 1,
    marginTop: 4,
    marginBottom: 20,
  },
  badgeLogo: {
    width: 44,
    height: 44,
    borderRadius: 12,
  },
  privacyTitle: {
    fontSize: 13,
    fontWeight: '800',
  },
  privacyDesc: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 2,
  },
  categoryActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
    borderWidth: 1,
  },
  categoryActionBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  detectorStatusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  detectorStatusText: {
    fontSize: 11,
    fontWeight: '700',
  },
  permissionAlertCard: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginVertical: 4,
    gap: 10,
  },
  permissionAlertLeft: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  permissionAlertTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  permissionAlertDesc: {
    fontSize: 11,
    lineHeight: 15,
    marginTop: 2,
  },
  grantPermissionBtn: {
    alignSelf: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  grantPermissionBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  sideloadGuideContainer: {
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    marginVertical: 6,
  },
  sideloadGuideHeader: {
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 8,
  },
  sideloadStep: {
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 4,
  },
  sideloadActionBtnsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 10,
  },
  sideloadActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  sideloadActionBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  whitelistTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 2,
  },
  whitelistSubtitle: {
    fontSize: 11,
    lineHeight: 15,
    marginBottom: 10,
  },
  whitelistGrid: {
    gap: 8,
  },
  whitelistAppRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  whitelistAppLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  whitelistAppDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  whitelistAppName: {
    fontSize: 13,
    fontWeight: '600',
  },
  simulatorModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  simulatorModalContent: {
    width: '100%',
    maxHeight: '80%',
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 10,
  },
  simulatorHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: 16,
    gap: 10,
  },
  simulatorTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  simulatorSubtitle: {
    fontSize: 12,
    marginTop: 2,
    lineHeight: 16,
  },
  simulatorCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetCard: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 10,
  },
  presetTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  presetAppTag: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  presetMerchant: {
    fontSize: 13,
    fontWeight: '700',
  },
  presetBody: {
    fontSize: 11,
    lineHeight: 15,
  },
  selfRulesHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  selfRulesTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  selfPairBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  selfPairBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  selfSubGroup: {
    marginTop: 8,
    marginBottom: 4,
  },
  selfSubLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginBottom: 6,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  autoWalletChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  autoWalletChipText: {
    fontSize: 11,
    fontWeight: '600',
  },
  selfRuleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
    borderWidth: 1,
  },
  selfRuleChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  selfAddInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
  },
  selfRuleInput: {
    flex: 1,
    height: 40,
    borderRadius: 11,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 12,
    fontWeight: '500',
  },
  selfAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 11,
    borderWidth: 1,
  },
  selfAddBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
