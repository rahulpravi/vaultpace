import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../theme/useTheme';
import { useStore, formatCurrency } from '../../store/useStore';
import { DetectedPayment, Category, Account } from '../../types';
import {
  approveDetectedPayment,
  discardDetectedPayment,
  approveAllDetectedPayments,
  clearAllDetectedPayments,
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
  ChevronDown,
  ShieldCheck,
  Bell,
  ArrowRight,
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

  // Per-item category and wallet overrides selected in the card
  const [selectedCategories, setSelectedCategories] = useState<Record<string, string>>({});
  const [selectedWallets, setSelectedWallets] = useState<Record<string, string>>({});

  // Active Picker Bottom Sheet inside the modal
  const [activePicker, setActivePicker] = useState<{
    itemId: string;
    type: 'wallet' | 'category';
    paymentType: 'expense' | 'income';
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

  const getSourceBadge = (pkg: string, bankHint: string) => {
    const lowerPkg = pkg.toLowerCase();
    if (lowerPkg.includes('paisa') || lowerPkg.includes('gpay')) return 'Google Pay';
    if (lowerPkg.includes('phonepe')) return 'PhonePe';
    if (lowerPkg.includes('paytm')) return 'Paytm';
    if (lowerPkg.includes('bhim')) return 'BHIM';
    if (lowerPkg.includes('cred')) return 'CRED';
    if (lowerPkg.includes('slice')) return 'Slice';
    if (lowerPkg.includes('amazon')) return 'Amazon Pay';
    if (lowerPkg.includes('message') || lowerPkg.includes('mms') || lowerPkg.includes('sms')) {
      return bankHint ? `${bankHint} SMS` : 'Bank SMS';
    }
    return bankHint || 'UPI Alert';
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

  const handleApprove = async (item: DetectedPayment) => {
    triggerHaptic('success');
    const catId = selectedCategories[item.id] || item.suggestedCategoryId;
    const walletId = selectedWallets[item.id] || item.suggestedWalletId;
    await approveDetectedPayment(item, catId, walletId);
  };

  const handleDiscard = async (id: string) => {
    triggerHaptic('light');
    await discardDetectedPayment(id);
  };

  const handleApproveAll = async () => {
    triggerHaptic('success');
    await approveAllDetectedPayments(pendingPayments);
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
                const currentCatId = selectedCategories[payment.id] || payment.suggestedCategoryId;
                const currentWalletId = selectedWallets[payment.id] || payment.suggestedWalletId;

                const matchedCategory = categories.find((c) => c.id === currentCatId);
                const matchedWallet = userAccounts.find((a) => a.id === currentWalletId) || userAccounts[0];

                const isIncome = payment.type === 'income';
                const formattedAmount = `${isIncome ? '+' : '-'}${formatCurrency(
                  Math.round(payment.amount * 100),
                  settings.default_currency
                )}`;

                return (
                  <View
                    key={payment.id}
                    style={[
                      styles.card,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    {/* Top Row: App Source + Time */}
                    <View style={styles.cardHeader}>
                      <View style={styles.badgeWrap}>
                        <Smartphone size={11} color={colors.accent} />
                        <Text style={[styles.badgeText, { color: colors.accent }]}>
                          {getSourceBadge(payment.sourcePackage, payment.bankHint)}
                        </Text>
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
                        {Boolean(payment.utr) && (
                          <Text style={[styles.utrText, { color: colors.textSubtle }]}>
                            Ref: {payment.utr}
                          </Text>
                        )}
                      </View>

                      <Text
                        style={[
                          styles.amountText,
                          { color: isIncome ? '#10B981' : '#EF4444' },
                        ]}
                      >
                        {formattedAmount}
                      </Text>
                    </View>

                    {/* Quick Category & Wallet Pill Selectors */}
                    <View style={styles.pillRow}>
                      {/* Wallet Selector Pill */}
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => {
                          triggerHaptic('selection');
                          setActivePicker({
                            itemId: payment.id,
                            type: 'wallet',
                            paymentType: payment.type,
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
                            paymentType: payment.type,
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

                    {/* 3 Action Buttons */}
                    <View style={[styles.actionsRow, { borderTopColor: colors.border }]}>
                      {/* Approve */}
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleApprove(payment)}
                        style={[styles.actionBtn, styles.approveBtn, { backgroundColor: colors.accent }]}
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
                          onOpenEditModal(payment);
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
                        onPress={() => handleDiscard(payment.id)}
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
                  {activePicker.type === 'wallet' ? 'Select Wallet' : 'Select Category'}
                </Text>
                <TouchableOpacity
                  onPress={() => setActivePicker(null)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <X size={16} color={colors.textMuted} />
                </TouchableOpacity>
              </View>

              <ScrollView style={styles.pickerScroll} showsVerticalScrollIndicator={false}>
                {activePicker.type === 'wallet'
                  ? userAccounts.map((acc) => (
                      <TouchableOpacity
                        key={acc.id}
                        onPress={() => {
                          triggerHaptic('selection');
                          setSelectedWallets((prev) => ({
                            ...prev,
                            [activePicker.itemId]: acc.id,
                          }));
                          setActivePicker(null);
                        }}
                        style={[
                          styles.pickerOption,
                          { borderBottomColor: colors.border },
                        ]}
                      >
                        <Wallet size={15} color={colors.accent} />
                        <Text style={[styles.pickerOptionText, { color: colors.text }]}>
                          {acc.name}
                        </Text>
                      </TouchableOpacity>
                    ))
                  : categories
                      .filter((c) => c.category_type === activePicker.paymentType)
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
