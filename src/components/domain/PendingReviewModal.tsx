import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../theme/useTheme';
import { useStore, formatCurrency } from '../../store/useStore';
import { DetectedPayment } from '../../types';
import {
  approveDetectedPayment,
  discardDetectedPayment,
  approveAllDetectedPayments,
  clearAllDetectedPayments,
  findOtherBankWallet,
} from '../../services/paymentDetectorService';
import { triggerHaptic } from '../../utils/haptics';
import {
  X,
  Check,
  Edit2,
  Trash2,
  CheckCheck,
  Smartphone,
  Wallet,
  Tag,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowLeftRight,
  ChevronDown,
  Bell,
  ArrowRight,
  Sparkles,
} from 'lucide-react-native';

interface PendingReviewModalProps {
  visible: boolean;
  onClose: () => void;
  onOpenEditModal: (payment: DetectedPayment) => void;
  onNavigateSettings?: () => void;
}

export const PendingReviewModal: React.FC<PendingReviewModalProps> = ({
  visible,
  onClose,
  onOpenEditModal,
  onNavigateSettings,
}) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();
  const pendingPayments = useStore((s) => s.pendingDetectedPayments);
  const categories = useStore((s) => s.categories);
  const accounts = useStore((s) => s.accounts);
  const settings = useStore((s) => s.settings);

  const transferColor = isDark ? '#38BDF8' : '#0284C7';

  // Per-item overrides selected directly on the card
  const [selectedTypes, setSelectedTypes] = useState<
    Record<string, 'expense' | 'income' | 'transfer'>
  >({});
  const [selectedCategories, setSelectedCategories] = useState<Record<string, string>>({});
  const [selectedWallets, setSelectedWallets] = useState<Record<string, string>>({});
  const [selectedToWallets, setSelectedToWallets] = useState<Record<string, string>>({});

  // Active Picker Bottom Sheet inside the modal
  const [activePicker, setActivePicker] = useState<{
    itemId: string;
    type: 'wallet' | 'fromWallet' | 'toWallet' | 'category';
    paymentType: 'expense' | 'income' | 'transfer';
  } | null>(null);

  const userAccounts = useMemo(
    () =>
      accounts.filter(
        (a) =>
          a &&
          a.name?.toLowerCase() !== 'consolidated' &&
          a.name?.toLowerCase() !== 'all' &&
          a.id !== 'consolidated' &&
          a.id !== 'all'
      ),
    [accounts]
  );

  const getSourceBadge = (payment: DetectedPayment) => {
    if (payment.isAutoPaired) return 'Paired Transfer';
    const lowerPkg = (payment.sourcePackage || '').toLowerCase();
    if (lowerPkg.includes('paisa') || lowerPkg.includes('gpay')) return 'Google Pay';
    if (lowerPkg.includes('phonepe')) return 'PhonePe';
    if (lowerPkg.includes('paytm')) return 'Paytm';
    if (lowerPkg.includes('bhim')) return 'BHIM';
    if (lowerPkg.includes('cred')) return 'CRED';
    if (lowerPkg.includes('slice')) return 'Slice';
    if (lowerPkg.includes('amazon')) return 'Amazon Pay';
    if (
      lowerPkg.includes('message') ||
      lowerPkg.includes('mms') ||
      lowerPkg.includes('sms')
    ) {
      return payment.bankHint ? `${payment.bankHint} SMS` : 'Bank SMS';
    }
    return payment.bankHint || 'UPI Alert';
  };

  const formatRelativeTime = (timestamp: number) => {
    const elapsedSec = Math.floor((Date.now() - timestamp) / 1000);
    if (elapsedSec < 60) return 'Just now';
    const elapsedMin = Math.floor(elapsedSec / 60);
    if (elapsedMin < 60) return `${elapsedMin}m ago`;
    const elapsedHrs = Math.floor(elapsedMin / 60);
    if (elapsedHrs < 24) return `${elapsedHrs}h ago`;
    return `${Math.floor(elapsedHrs / 24)}d ago`;
  };

  const resolveCardFields = (item: DetectedPayment) => {
    const currentType = selectedTypes[item.id] || item.type;
    const baseWallet = selectedWallets[item.id] || item.suggestedWalletId || userAccounts[0]?.id || '';
    let fromWalletId = baseWallet;
    let toWalletId = selectedToWallets[item.id] || item.suggestedToWalletId || '';

    if (currentType === 'transfer') {
      if (!toWalletId || toWalletId === fromWalletId) {
        toWalletId = findOtherBankWallet(userAccounts, fromWalletId)?.id || '';
      }
    }

    const catType = currentType === 'income' ? 'income' : 'expense';
    const chosenCatId = selectedCategories[item.id] || item.suggestedCategoryId;
    const matchedCatForType =
      categories.find((c) => c.id === chosenCatId && c.category_type === catType) ||
      categories.find((c) => c.category_type === catType && c.name.toLowerCase() === 'other') ||
      categories.find((c) => c.category_type === catType);

    return {
      currentType,
      fromWalletId,
      toWalletId,
      catId: matchedCatForType?.id || chosenCatId || '',
      matchedCategory: matchedCatForType,
      matchedWallet: userAccounts.find((a) => a.id === fromWalletId) || userAccounts[0],
      matchedToWallet: userAccounts.find((a) => a.id === toWalletId),
    };
  };

  const handleToggleType = (item: DetectedPayment) => {
    triggerHaptic('selection');
    const current = selectedTypes[item.id] || item.type;
    const next: 'expense' | 'income' | 'transfer' =
      current === 'expense' ? 'income' : current === 'income' ? 'transfer' : 'expense';

    setSelectedTypes((prev) => ({ ...prev, [item.id]: next }));

    if (next === 'transfer' && userAccounts.length >= 2) {
      const hasCustomTo = Boolean(selectedToWallets[item.id] || item.suggestedToWalletId);
      if (!hasCustomTo && item.type === 'income') {
        const destId = selectedWallets[item.id] || item.suggestedWalletId || userAccounts[0].id;
        const srcId = findOtherBankWallet(userAccounts, destId)?.id || userAccounts[0].id;
        setSelectedToWallets((prev) => ({ ...prev, [item.id]: destId }));
        setSelectedWallets((prev) => ({ ...prev, [item.id]: srcId }));
      } else {
        const srcId = selectedWallets[item.id] || item.suggestedWalletId || userAccounts[0].id;
        const curTo = selectedToWallets[item.id] || item.suggestedToWalletId;
        if (!curTo || curTo === srcId) {
          const destId = findOtherBankWallet(userAccounts, srcId)?.id;
          if (destId) {
            setSelectedToWallets((prev) => ({ ...prev, [item.id]: destId }));
          }
        }
      }
    }
  };

  const handleApprove = async (item: DetectedPayment) => {
    triggerHaptic('success');
    const resolved = resolveCardFields(item);
    await approveDetectedPayment(
      item,
      resolved.catId,
      resolved.fromWalletId,
      resolved.currentType,
      resolved.toWalletId
    );
  };

  const handleDiscard = async (item: DetectedPayment) => {
    triggerHaptic('light');
    await discardDetectedPayment(item);
  };

  const handleApproveAll = async () => {
    triggerHaptic('success');
    const resolvedItems = pendingPayments.map((payment) => {
      const resolved = resolveCardFields(payment);
      return {
        payment,
        typeOverride: resolved.currentType,
        categoryIdOverride: resolved.catId,
        walletIdOverride: resolved.fromWalletId,
        toWalletIdOverride: resolved.toWalletId,
      };
    });
    await approveAllDetectedPayments(resolvedItems);
    onClose();
  };

  const handleClearAll = async () => {
    triggerHaptic('medium');
    await clearAllDetectedPayments();
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <TouchableOpacity
          style={styles.backdrop}
          activeOpacity={1}
          onPress={onClose}
        />

        <View
          style={[
            styles.container,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          {/* Sheet Handle */}
          <View style={styles.handleWrap}>
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
          </View>

          {/* Modal Header */}
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View>
              <View style={styles.titleRow}>
                <Text style={[styles.title, { color: colors.text }]}>Detected Payments</Text>
                {pendingPayments.length > 0 && (
                  <View style={[styles.countBadge, { backgroundColor: colors.accentLight }]}>
                    <Text style={[styles.countBadgeText, { color: colors.accent }]}>
                      {pendingPayments.length}
                    </Text>
                  </View>
                )}
              </View>
              <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                100% On-Device Payment Detector
              </Text>
            </View>

            <TouchableOpacity
              onPress={onClose}
              style={[styles.closeBtn, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Header Action Bar */}
          {pendingPayments.length > 0 && (
            <View style={[styles.batchActionBar, { borderBottomColor: colors.border }]}>
              <TouchableOpacity
                onPress={handleApproveAll}
                activeOpacity={0.7}
                style={[styles.batchBtn, { backgroundColor: colors.accentLight, borderColor: colors.accent + '35' }]}
              >
                <CheckCheck size={14} color={colors.accent} strokeWidth={2.5} />
                <Text style={[styles.batchBtnText, { color: colors.accent }]}>Approve All</Text>
              </TouchableOpacity>

              <TouchableOpacity
                onPress={handleClearAll}
                activeOpacity={0.7}
                style={[styles.batchBtn, { backgroundColor: colors.surfaceSubtle, borderColor: colors.border }]}
              >
                <Trash2 size={13} color={colors.textMuted} />
                <Text style={[styles.batchBtnText, { color: colors.textMuted }]}>Clear All</Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Content List */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {pendingPayments.length === 0 ? (
              <View style={styles.emptyWrap}>
                <View
                  style={[
                    styles.emptyIconWrap,
                    {
                      backgroundColor: isDark
                        ? 'rgba(16, 185, 129, 0.12)'
                        : 'rgba(5, 150, 105, 0.10)',
                      borderColor: 'rgba(16, 185, 129, 0.25)',
                      borderWidth: 1,
                    },
                  ]}
                >
                  <Bell size={32} color={isDark ? '#10B981' : '#059669'} strokeWidth={2.2} />
                </View>
                <Text style={[styles.emptyTitle, { color: colors.text }]}>All Caught Up</Text>
                <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>
                  No unreviewed payment notifications right now.
                </Text>

                {/* Status indicator: Active vs Disabled */}
                <View
                  style={[
                    styles.detectorStatusCard,
                    {
                      backgroundColor: colors.surfaceSubtle,
                      borderColor: colors.border,
                    },
                  ]}
                >
                  <View style={styles.detectorStatusLeft}>
                    <View
                      style={[
                        styles.detectorStatusDot,
                        {
                          backgroundColor: settings.payment_detector_enabled
                            ? '#10B981'
                            : colors.textSubtle,
                        },
                      ]}
                    />
                    <Text style={[styles.detectorStatusText, { color: colors.text }]}>
                      Detector:{' '}
                      <Text
                        style={{
                          fontWeight: '700',
                          color: settings.payment_detector_enabled
                            ? isDark
                              ? '#34D399'
                              : '#059669'
                            : colors.textMuted,
                        }}
                      >
                        {settings.payment_detector_enabled ? 'Active (Listening)' : 'Disabled'}
                      </Text>
                    </Text>
                  </View>

                  {!settings.payment_detector_enabled && onNavigateSettings && (
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={onNavigateSettings}
                      style={[styles.enableDetectorBtn, { backgroundColor: colors.accentLight }]}
                    >
                      <Text style={[styles.enableDetectorBtnText, { color: colors.accent }]}>
                        Settings
                      </Text>
                      <ArrowRight size={12} color={colors.accent} strokeWidth={2.5} />
                    </TouchableOpacity>
                  )}
                </View>
              </View>
            ) : (
              pendingPayments.map((payment) => {
                const {
                  currentType,
                  matchedCategory,
                  matchedWallet,
                  matchedToWallet,
                  fromWalletId,
                  toWalletId,
                  catId,
                } = resolveCardFields(payment);

                const isIncome = currentType === 'income';
                const isTransfer = currentType === 'transfer';

                const formattedAmount = isTransfer
                  ? formatCurrency(
                      Math.round(payment.amount * 100),
                      settings.default_currency
                    )
                  : `${isIncome ? '+' : '-'}${formatCurrency(
                      Math.round(payment.amount * 100),
                      settings.default_currency
                    )}`;

                const modeColor = isTransfer
                  ? transferColor
                  : isIncome
                  ? '#10B981'
                  : '#EF4444';
                const modeBg = isTransfer
                  ? 'rgba(14, 165, 233, 0.14)'
                  : isIncome
                  ? 'rgba(16, 185, 129, 0.14)'
                  : 'rgba(239, 68, 68, 0.14)';
                const modeLabel = isTransfer
                  ? '↔ Transfer'
                  : isIncome
                  ? 'Income'
                  : 'Expense';
                const ModeIcon = isTransfer
                  ? ArrowLeftRight
                  : isIncome
                  ? ArrowUpRight
                  : ArrowDownLeft;

                return (
                  <View
                    key={payment.id}
                    style={[
                      styles.card,
                      {
                        backgroundColor: colors.surface,
                        borderColor: isTransfer ? transferColor + '45' : colors.border,
                      },
                    ]}
                  >
                    {/* Top Row: App Source + Quick Type Toggle Badge + Time */}
                    <View style={styles.cardHeader}>
                      <View style={styles.badgeGroup}>
                        <View style={styles.badgeWrap}>
                          {payment.isAutoPaired ? (
                            <Sparkles size={11} color={transferColor} />
                          ) : (
                            <Smartphone size={11} color={colors.accent} />
                          )}
                          <Text
                            style={[
                              styles.badgeText,
                              { color: payment.isAutoPaired ? transferColor : colors.accent },
                            ]}
                          >
                            {getSourceBadge(payment)}
                          </Text>
                        </View>

                        {/* Interactive Type Toggle Badge: Tap to switch Expense / Income / ↔ Transfer */}
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => handleToggleType(payment)}
                          accessibilityRole="button"
                          accessibilityLabel={`Transaction mode ${modeLabel}, tap to switch`}
                          style={[
                            styles.typeToggleBadge,
                            {
                              backgroundColor: modeBg,
                              borderColor: modeColor + '50',
                            },
                          ]}
                        >
                          <ModeIcon size={11} color={modeColor} strokeWidth={2.5} />
                          <Text style={[styles.typeToggleText, { color: modeColor }]}>
                            {modeLabel}
                          </Text>
                        </TouchableOpacity>
                      </View>

                      <View style={styles.timeWrap}>
                        <Clock size={11} color={colors.textSubtle} />
                        <Text style={[styles.timeText, { color: colors.textSubtle }]}>
                          {formatRelativeTime(payment.timestamp)}
                        </Text>
                      </View>
                    </View>

                    {/* Main Amount & Merchant Row */}
                    <View style={styles.cardMain}>
                      <View style={styles.cardMainLeft}>
                        <Text
                          style={[styles.merchantText, { color: colors.text }]}
                          numberOfLines={1}
                        >
                          {payment.merchant}
                        </Text>
                        {Boolean(payment.utr || payment.selfTransferReason) && (
                          <Text style={[styles.utrText, { color: colors.textSubtle }]} numberOfLines={1}>
                            {payment.selfTransferReason
                              ? payment.utr
                                ? `${payment.selfTransferReason} • Ref ${payment.utr}`
                                : payment.selfTransferReason
                              : `Ref: ${payment.utr}`}
                          </Text>
                        )}
                      </View>

                      <Text
                        style={[
                          styles.amountText,
                          {
                            color: isTransfer
                              ? colors.text
                              : isIncome
                              ? '#10B981'
                              : '#EF4444',
                          },
                        ]}
                      >
                        {formattedAmount}
                      </Text>
                    </View>

                    {/* Selectors Row: From Wallet -> To Wallet (Transfer) OR Wallet + Category (Expense/Income) */}
                    {isTransfer ? (
                      <View style={styles.pillRow}>
                        {/* From Wallet Selector Pill */}
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => {
                            triggerHaptic('selection');
                            setActivePicker({
                              itemId: payment.id,
                              type: 'fromWallet',
                              paymentType: 'transfer',
                            });
                          }}
                          style={[
                            styles.selectorPill,
                            {
                              backgroundColor: colors.surfaceSubtle,
                              borderColor: transferColor + '40',
                            },
                          ]}
                        >
                          <Wallet size={12} color={transferColor} />
                          <Text
                            style={[styles.selectorPillText, { color: colors.text }]}
                            numberOfLines={1}
                          >
                            {matchedWallet?.name || 'From Wallet'}
                          </Text>
                          <ChevronDown size={12} color={colors.textMuted} />
                        </TouchableOpacity>

                        <ArrowRight size={14} color={transferColor} strokeWidth={2.5} />

                        {/* To Wallet Selector Pill */}
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => {
                            triggerHaptic('selection');
                            setActivePicker({
                              itemId: payment.id,
                              type: 'toWallet',
                              paymentType: 'transfer',
                            });
                          }}
                          style={[
                            styles.selectorPill,
                            {
                              backgroundColor: colors.surfaceSubtle,
                              borderColor: transferColor + '40',
                            },
                          ]}
                        >
                          <Wallet size={12} color={transferColor} />
                          <Text
                            style={[styles.selectorPillText, { color: colors.text }]}
                            numberOfLines={1}
                          >
                            {matchedToWallet?.name || 'To Wallet'}
                          </Text>
                          <ChevronDown size={12} color={colors.textMuted} />
                        </TouchableOpacity>
                      </View>
                    ) : (
                      <View style={styles.pillRow}>
                        {/* Wallet Selector Pill */}
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => {
                            triggerHaptic('selection');
                            setActivePicker({
                              itemId: payment.id,
                              type: 'wallet',
                              paymentType: currentType,
                            });
                          }}
                          style={[
                            styles.selectorPill,
                            { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                          ]}
                        >
                          <Wallet size={12} color={colors.textMuted} />
                          <Text
                            style={[styles.selectorPillText, { color: colors.text }]}
                            numberOfLines={1}
                          >
                            {matchedWallet?.name || 'Wallet'}
                          </Text>
                          <ChevronDown size={12} color={colors.textMuted} />
                        </TouchableOpacity>

                        {/* Category Selector Pill */}
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => {
                            triggerHaptic('selection');
                            setActivePicker({
                              itemId: payment.id,
                              type: 'category',
                              paymentType: currentType,
                            });
                          }}
                          style={[
                            styles.selectorPill,
                            { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                          ]}
                        >
                          <Tag size={12} color={colors.textMuted} />
                          <Text
                            style={[styles.selectorPillText, { color: colors.text }]}
                            numberOfLines={1}
                          >
                            {matchedCategory?.name || 'Category'}
                          </Text>
                          <ChevronDown size={12} color={colors.textMuted} />
                        </TouchableOpacity>
                      </View>
                    )}

                    {/* 3 Action Buttons */}
                    <View style={[styles.actionsRow, { borderTopColor: colors.border }]}>
                      {/* Approve */}
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleApprove(payment)}
                        style={[
                          styles.actionBtn,
                          styles.approveBtn,
                          { backgroundColor: isTransfer ? transferColor : colors.accent },
                        ]}
                      >
                        <Check size={15} color={colors.onAccent} strokeWidth={2.5} />
                        <Text style={[styles.actionBtnText, { color: colors.onAccent }]}>
                          Approve
                        </Text>
                      </TouchableOpacity>

                      {/* Edit */}
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => {
                          triggerHaptic('light');
                          onOpenEditModal({
                            ...payment,
                            type: currentType,
                            suggestedWalletId: fromWalletId,
                            suggestedToWalletId: toWalletId,
                            suggestedCategoryId: catId,
                          });
                        }}
                        style={[
                          styles.actionBtn,
                          styles.secondaryBtn,
                          { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                        ]}
                      >
                        <Edit2 size={14} color={colors.text} />
                        <Text style={[styles.actionBtnText, { color: colors.text }]}>Edit</Text>
                      </TouchableOpacity>

                      {/* Discard */}
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleDiscard(payment)}
                        style={[
                          styles.actionBtn,
                          styles.iconOnlyBtn,
                          { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                        ]}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Trash2 size={15} color={colors.textMuted} />
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>

          {/* Quick Item Picker Bottom Sheet */}
          {activePicker && (
            <View style={[styles.pickerOverlay, { backgroundColor: colors.surface, borderColor: colors.border }]}>
              <View style={styles.pickerHeader}>
                <Text style={[styles.pickerTitle, { color: colors.text }]}>
                  {activePicker.type === 'fromWallet'
                    ? 'Select From Wallet'
                    : activePicker.type === 'toWallet'
                    ? 'Select To Wallet'
                    : activePicker.type === 'wallet'
                    ? 'Select Wallet'
                    : 'Select Category'}
                </Text>
                <TouchableOpacity
                  onPress={() => setActivePicker(null)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <X size={16} color={colors.textMuted} />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.pickerScroll} showsVerticalScrollIndicator={false}>
                {activePicker.type !== 'category'
                  ? userAccounts.map((acc) => {
                      const targetPayment = pendingPayments.find((p) => p.id === activePicker.itemId);
                      const resolved = targetPayment ? resolveCardFields(targetPayment) : null;
                      const isCurrentSelected =
                        activePicker.type === 'toWallet'
                          ? resolved?.toWalletId === acc.id
                          : resolved?.fromWalletId === acc.id;

                      return (
                        <TouchableOpacity
                          key={acc.id}
                          onPress={() => {
                            triggerHaptic('selection');
                            if (activePicker.type === 'fromWallet') {
                              if (resolved && acc.id === resolved.toWalletId && userAccounts.length > 1) {
                                const fallbackTo =
                                  resolved.fromWalletId && resolved.fromWalletId !== acc.id
                                    ? resolved.fromWalletId
                                    : userAccounts.find((a) => a.id !== acc.id)?.id || '';
                                if (fallbackTo) {
                                  setSelectedToWallets((prev) => ({
                                    ...prev,
                                    [activePicker.itemId]: fallbackTo,
                                  }));
                                }
                              }
                              setSelectedWallets((prev) => ({
                                ...prev,
                                [activePicker.itemId]: acc.id,
                              }));
                            } else if (activePicker.type === 'toWallet') {
                              if (resolved && acc.id === resolved.fromWalletId && userAccounts.length > 1) {
                                const fallbackFrom =
                                  resolved.toWalletId && resolved.toWalletId !== acc.id
                                    ? resolved.toWalletId
                                    : userAccounts.find((a) => a.id !== acc.id)?.id || '';
                                if (fallbackFrom) {
                                  setSelectedWallets((prev) => ({
                                    ...prev,
                                    [activePicker.itemId]: fallbackFrom,
                                  }));
                                }
                              }
                              setSelectedToWallets((prev) => ({
                                ...prev,
                                [activePicker.itemId]: acc.id,
                              }));
                            } else {
                              setSelectedWallets((prev) => ({
                                ...prev,
                                [activePicker.itemId]: acc.id,
                              }));
                            }
                            setActivePicker(null);
                          }}
                          style={[
                            styles.pickerOption,
                            { borderBottomColor: colors.border },
                          ]}
                        >
                          <Wallet
                            size={15}
                            color={
                              activePicker.paymentType === 'transfer'
                                ? transferColor
                                : colors.accent
                            }
                          />
                          <Text
                            style={[
                              styles.pickerOptionText,
                              {
                                color: isCurrentSelected
                                  ? activePicker.paymentType === 'transfer'
                                    ? transferColor
                                    : colors.accent
                                  : colors.text,
                                flex: 1,
                              },
                            ]}
                          >
                            {acc.name}
                          </Text>
                          {isCurrentSelected && (
                            <Check
                              size={14}
                              color={
                                activePicker.paymentType === 'transfer'
                                  ? transferColor
                                  : colors.accent
                              }
                            />
                          )}
                        </TouchableOpacity>
                      );
                    })
                  : categories
                      .filter(
                        (c) =>
                          c.category_type ===
                          (activePicker.paymentType === 'income' ? 'income' : 'expense')
                      )
                      .map((cat) => (
                        <TouchableOpacity
                          key={cat.id}
                          onPress={() => {
                            triggerHaptic('selection');
                            setSelectedCategories((prev) => ({
                              ...prev,
                              [activePicker.itemId]: cat.id,
                            }));
                            setActivePicker(null);
                          }}
                          style={[
                            styles.pickerOption,
                            { borderBottomColor: colors.border },
                          ]}
                        >
                          <Tag size={15} color={colors.accent} />
                          <Text style={[styles.pickerOptionText, { color: colors.text }]}>
                            {cat.name}
                          </Text>
                        </TouchableOpacity>
                      ))}
              </ScrollView>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  container: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    maxHeight: '85%',
  },
  handleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 6,
  },
  handle: {
    width: 38,
    height: 4,
    borderRadius: 2,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  countBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  countBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  batchActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  batchBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 36,
    borderRadius: 10,
    borderWidth: 1,
  },
  batchBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 50,
    paddingHorizontal: 24,
  },
  emptyIconWrap: {
    width: 72,
    height: 72,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  detectorStatusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    marginTop: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 14,
    borderWidth: 1,
    width: '100%',
    maxWidth: 320,
  },
  detectorStatusLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detectorStatusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  detectorStatusText: {
    fontSize: 12,
    fontWeight: '500',
  },
  enableDetectorBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  enableDetectorBtnText: {
    fontSize: 11,
    fontWeight: '700',
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 14,
    gap: 10,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  badgeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
    flexWrap: 'wrap',
  },
  badgeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '700',
  },
  typeToggleBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
  },
  typeToggleText: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  timeWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timeText: {
    fontSize: 11,
    fontWeight: '500',
  },
  cardMain: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cardMainLeft: {
    flex: 1,
    marginRight: 10,
  },
  merchantText: {
    fontSize: 16,
    fontWeight: '800',
  },
  utrText: {
    fontSize: 10,
    fontWeight: '500',
    marginTop: 2,
  },
  amountText: {
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: -0.2,
    fontVariant: ['tabular-nums'],
  },
  pillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  selectorPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    gap: 4,
  },
  selectorPillText: {
    fontSize: 11,
    fontWeight: '700',
    flex: 1,
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 38,
    borderRadius: 12,
  },
  approveBtn: {
    flex: 1.5,
  },
  secondaryBtn: {
    flex: 1,
    borderWidth: 1,
  },
  iconOnlyBtn: {
    width: 38,
    borderWidth: 1,
  },
  actionBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  pickerOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    padding: 16,
    maxHeight: 250,
  },
  pickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 10,
  },
  pickerTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  pickerScroll: {
    maxHeight: 180,
  },
  pickerOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  pickerOptionText: {
    fontSize: 13,
    fontWeight: '700',
  },
});
