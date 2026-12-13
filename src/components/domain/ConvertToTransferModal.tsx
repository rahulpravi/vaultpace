import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  Modal,
  ScrollView,
  TouchableOpacity,
  Switch,
  StyleSheet,
  Platform,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '../../theme/useTheme';
import {
  useStore,
  formatCurrency,
  DEFAULT_SELF_TRANSFER_KEYWORDS,
} from '../../store/useStore';
import { Transaction } from '../../types';
import {
  findMatchingTransferPair,
  suggestCounterpartWalletForSingleConvert,
} from '../../services/transferCleanupService';
import { getValidUserAccounts } from '../../services/paymentDetectorService';
import { showAlert } from '../../store/useAlertStore';
import { triggerHaptic } from '../../utils/haptics';
import {
  X,
  ArrowLeftRight,
  ArrowRight,
  Check,
  Sparkles,
  Wallet,
  ShieldCheck,
} from 'lucide-react-native';

interface ConvertToTransferModalProps {
  visible: boolean;
  transaction: Transaction | null;
  onClose: () => void;
  onComplete?: () => void;
}

export const ConvertToTransferModal: React.FC<ConvertToTransferModalProps> = ({
  visible,
  transaction,
  onClose,
  onComplete,
}) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();
  const accounts = useStore((s) => s.accounts);
  const transactions = useStore((s) => s.transactions);
  const settings = useStore((s) => s.settings);
  const mergeTransactionsToTransfer = useStore((s) => s.mergeTransactionsToTransfer);
  const convertSingleTransactionToTransfer = useStore(
    (s) => s.convertSingleTransactionToTransfer
  );

  const transferColor = isDark ? '#38BDF8' : '#0284C7';
  const transferBg = 'rgba(14, 165, 233, 0.12)';
  const transferBorder = 'rgba(14, 165, 233, 0.35)';

  const userAccounts = useMemo(() => getValidUserAccounts(accounts), [accounts]);
  const otherWallets = useMemo(
    () =>
      transaction
        ? userAccounts.filter((a) => a.id !== transaction.account_id)
        : [],
    [userAccounts, transaction]
  );

  const matchingPair = useMemo(() => {
    if (!visible || !transaction) return null;
    return findMatchingTransferPair(transaction, transactions, userAccounts);
  }, [visible, transaction, transactions, userAccounts]);

  const selfIdentifiers =
    settings.self_transfer_identifiers ?? DEFAULT_SELF_TRANSFER_KEYWORDS;

  const [forceSingleMode, setForceSingleMode] = useState(false);
  const [counterpartWalletId, setCounterpartWalletId] = useState('');
  const [updateCounterpartBalance, setUpdateCounterpartBalance] = useState(true);

  useEffect(() => {
    if (visible && transaction) {
      setForceSingleMode(false);
      setUpdateCounterpartBalance(true);
      const suggestion = suggestCounterpartWalletForSingleConvert(
        transaction,
        userAccounts,
        selfIdentifiers
      );
      if (suggestion.walletId && suggestion.walletId !== transaction.account_id) {
        setCounterpartWalletId(suggestion.walletId);
      } else if (otherWallets[0]) {
        setCounterpartWalletId(otherWallets[0].id);
      } else {
        setCounterpartWalletId('');
      }
    }
  }, [visible, transaction?.id]);

  if (!transaction) return null;

  const isExpense = transaction.transaction_type === 'expense';
  const sourceWallet = userAccounts.find((a) => a.id === transaction.account_id);
  const counterpartWallet =
    otherWallets.find((a) => a.id === counterpartWalletId) || otherWallets[0];
  const currency = sourceWallet?.currency || settings.default_currency || 'INR';
  const formattedAmount = formatCurrency(transaction.amount, currency);

  const showPairMergeUI = Boolean(matchingPair && !forceSingleMode);

  const handleMergePair = () => {
    if (!matchingPair) return;
    triggerHaptic('success');
    const merged = mergeTransactionsToTransfer(
      matchingPair.fromTx.id,
      matchingPair.toTx.id,
      matchingPair.suggestedNote
    );
    if (merged) {
      showAlert({
        type: 'success',
        title: 'Merged into Transfer',
        message: `Combined debit & credit into a single transfer (${matchingPair.fromWallet.name} → ${matchingPair.toWallet.name}). Wallet balances remained untouched while Income & Spent dropped by ${formattedAmount}.`,
      });
      onClose();
      onComplete?.();
    }
  };

  const handleConvertSingle = () => {
    if (!counterpartWallet) return;
    triggerHaptic('success');
    const converted = convertSingleTransactionToTransfer(
      transaction.id,
      counterpartWallet.id,
      updateCounterpartBalance
    );
    if (converted) {
      const fromName = isExpense
        ? sourceWallet?.name || 'Wallet'
        : counterpartWallet.name;
      const toName = isExpense
        ? counterpartWallet.name
        : sourceWallet?.name || 'Wallet';
      showAlert({
        type: 'success',
        title: 'Converted to Transfer',
        message: updateCounterpartBalance
          ? `Recorded as ${fromName} → ${toName} and updated ${counterpartWallet.name}'s balance.`
          : `Recorded as ${fromName} → ${toName} without altering either wallet's live balance.`,
      });
      onClose();
      onComplete?.();
    }
  };

  const projectedFromBalance = (() => {
    if (!sourceWallet || !counterpartWallet) return 0;
    if (isExpense) return sourceWallet.current_balance;
    return updateCounterpartBalance
      ? counterpartWallet.current_balance - transaction.amount
      : counterpartWallet.current_balance;
  })();

  const projectedToBalance = (() => {
    if (!sourceWallet || !counterpartWallet) return 0;
    if (!isExpense) return sourceWallet.current_balance;
    return updateCounterpartBalance
      ? counterpartWallet.current_balance + transaction.amount
      : counterpartWallet.current_balance;
  })();

  const formatTimeGap = (ms: number) => {
    const mins = Math.round(ms / 60000);
    if (mins < 1) return 'Within 1 minute';
    if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} apart`;
    const hrs = Math.round(ms / 3600000);
    return `${hrs} hour${hrs === 1 ? '' : 's'} apart`;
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
            styles.sheet,
            {
              backgroundColor: colors.background,
              borderColor: colors.border,
              paddingBottom: Math.max(insets.bottom, 18),
            },
          ]}
        >
          {/* Sheet Handle */}
          <View style={styles.handleWrap}>
            <View style={[styles.handle, { backgroundColor: colors.border }]} />
          </View>

          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.headerLeft}>
              <View style={[styles.headerIconBox, { backgroundColor: transferBg }]}>
                <ArrowLeftRight size={18} color={transferColor} strokeWidth={2.3} />
              </View>
              <View>
                <Text style={[styles.title, { color: colors.text }]}>
                  Convert to Transfer
                </Text>
                <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                  Exclude self-transfers from Income & Spent
                </Text>
              </View>
            </View>

            <TouchableOpacity
              onPress={onClose}
              style={[
                styles.closeBtn,
                { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
              ]}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <X size={18} color={colors.textMuted} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {/* Original Record Summary */}
            <View
              style={[
                styles.sourceSummaryCard,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.sourceTop}>
                <Text style={[styles.sourceLabel, { color: colors.textMuted }]}>
                  SELECTED {isExpense ? 'EXPENSE' : 'INCOME'}
                </Text>
                <Text style={[styles.sourceDate, { color: colors.textSubtle }]}>
                  {transaction.transaction_date}
                </Text>
              </View>
              <View style={styles.sourceMain}>
                <View style={{ flex: 1, marginRight: 10 }}>
                  <Text
                    style={[styles.sourceNotes, { color: colors.text }]}
                    numberOfLines={1}
                  >
                    {transaction.notes || (isExpense ? 'Expense Record' : 'Income Record')}
                  </Text>
                  <Text style={[styles.sourceWalletText, { color: colors.textMuted }]}>
                    {sourceWallet?.name || 'Wallet'}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.sourceAmount,
                    { color: isExpense ? colors.danger : colors.success },
                  ]}
                >
                  {isExpense ? `-${formattedAmount}` : `+${formattedAmount}`}
                </Text>
              </View>
            </View>

            {userAccounts.length < 2 ? (
              <View
                style={[
                  styles.emptyWarningCard,
                  { backgroundColor: colors.surface, borderColor: colors.border },
                ]}
              >
                <Text style={[styles.emptyTitle, { color: colors.text }]}>
                  Second Wallet Needed
                </Text>
                <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>
                  Create at least two wallets (e.g. Slice Bank & Fedral Bank) in the Wallets tab to record transfers between them.
                </Text>
              </View>
            ) : showPairMergeUI && matchingPair ? (
              /* ===========================================================
                 MODE 1: AUTO-MATCHED PAIR MERGER (±24 Hours)
                 =========================================================== */
              <View style={styles.sectionWrap}>
                <View
                  style={[
                    styles.matchBanner,
                    { backgroundColor: transferBg, borderColor: transferBorder },
                  ]}
                >
                  <View style={styles.matchBannerHeader}>
                    <Sparkles size={15} color={transferColor} />
                    <Text style={[styles.matchBannerTitle, { color: transferColor }]}>
                      Matching Entry Found
                    </Text>
                    <View
                      style={[
                        styles.matchTimeBadge,
                        { backgroundColor: transferColor + '22' },
                      ]}
                    >
                      <Text style={[styles.matchTimeText, { color: transferColor }]}>
                        {formatTimeGap(matchingPair.timeDiffMs)}
                      </Text>
                    </View>
                  </View>

                  <Text style={[styles.matchBannerDesc, { color: colors.text }]}>
                    Found opposite{' '}
                    <Text style={{ fontWeight: '800' }}>
                      {matchingPair.counterpartTx.transaction_type}
                    </Text>{' '}
                    of <Text style={{ fontWeight: '800' }}>{formattedAmount}</Text> on{' '}
                    <Text style={{ fontWeight: '800' }}>
                      {matchingPair.sourceTx.id === matchingPair.fromTx.id
                        ? matchingPair.toWallet.name
                        : matchingPair.fromWallet.name}
                    </Text>
                    . Merge both into a single clean transfer.
                  </Text>

                  {/* Route Pill */}
                  <View
                    style={[
                      styles.routeCard,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <View style={styles.routeEnd}>
                      <Text style={[styles.routeRole, { color: colors.textSubtle }]}>FROM</Text>
                      <Text style={[styles.routeWalletName, { color: colors.text }]} numberOfLines={1}>
                        {matchingPair.fromWallet.name}
                      </Text>
                    </View>
                    <ArrowRight size={16} color={transferColor} strokeWidth={2.5} />
                    <View style={[styles.routeEnd, { alignItems: 'flex-end' }]}>
                      <Text style={[styles.routeRole, { color: colors.textSubtle }]}>TO</Text>
                      <Text style={[styles.routeWalletName, { color: colors.text }]} numberOfLines={1}>
                        {matchingPair.toWallet.name}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.assuranceRow}>
                    <ShieldCheck size={14} color="#10B981" />
                    <Text style={[styles.assuranceText, { color: colors.textMuted }]}>
                      Both wallets stay at their exact live balances.{' '}
                      <Text style={{ color: '#10B981', fontWeight: '700' }}>
                        Income & Spent drop by {formattedAmount}.
                      </Text>
                    </Text>
                  </View>
                </View>

                <TouchableOpacity
                  activeOpacity={0.8}
                  onPress={handleMergePair}
                  style={[styles.primaryBtn, { backgroundColor: transferColor }]}
                >
                  <ArrowLeftRight size={17} color="#FFFFFF" strokeWidth={2.4} />
                  <Text style={styles.primaryBtnText}>
                    Merge Both into Single Transfer
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => {
                    triggerHaptic('selection');
                    setForceSingleMode(true);
                  }}
                  style={styles.secondaryLinkBtn}
                >
                  <Text style={[styles.secondaryLinkText, { color: colors.textMuted }]}>
                    Convert this entry alone instead
                  </Text>
                </TouchableOpacity>
              </View>
            ) : (
              /* ===========================================================
                 MODE 2: SINGLE-ENTRY CONVERSION + COUNTERPART BALANCE TOGGLE
                 =========================================================== */
              <View style={styles.sectionWrap}>
                {matchingPair && (
                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => {
                      triggerHaptic('selection');
                      setForceSingleMode(false);
                    }}
                    style={[
                      styles.backToMatchPill,
                      { backgroundColor: transferBg, borderColor: transferBorder },
                    ]}
                  >
                    <Sparkles size={13} color={transferColor} />
                    <Text style={[styles.backToMatchText, { color: transferColor }]}>
                      Switch back to Matching Pair ({matchingPair.fromWallet.name} →{' '}
                      {matchingPair.toWallet.name})
                    </Text>
                  </TouchableOpacity>
                )}

                <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>
                  {isExpense
                    ? 'SELECT DESTINATION WALLET (TO ACCOUNT)'
                    : 'SELECT SOURCE WALLET (FROM ACCOUNT)'}
                </Text>

                <View style={styles.walletList}>
                  {otherWallets.map((acc) => {
                    const isSelected = counterpartWallet?.id === acc.id;
                    return (
                      <TouchableOpacity
                        key={acc.id}
                        activeOpacity={0.75}
                        onPress={() => {
                          triggerHaptic('selection');
                          setCounterpartWalletId(acc.id);
                        }}
                        style={[
                          styles.walletOptionRow,
                          {
                            backgroundColor: isSelected ? transferBg : colors.surface,
                            borderColor: isSelected ? transferColor : colors.border,
                          },
                        ]}
                      >
                        <View style={styles.walletOptionLeft}>
                          <View
                            style={[
                              styles.walletIconCircle,
                              {
                                backgroundColor: isSelected
                                  ? transferColor
                                  : colors.surfaceSubtle,
                              },
                            ]}
                          >
                            <Wallet
                              size={15}
                              color={isSelected ? '#FFFFFF' : colors.textMuted}
                            />
                          </View>
                          <View>
                            <Text style={[styles.walletName, { color: colors.text }]}>
                              {acc.name}
                            </Text>
                            <Text style={[styles.walletMeta, { color: colors.textMuted }]}>
                              Current: {formatCurrency(acc.current_balance, acc.currency)}
                            </Text>
                          </View>
                        </View>
                        {isSelected && (
                          <View style={[styles.checkCircle, { backgroundColor: transferColor }]}>
                            <Check size={12} color="#FFFFFF" strokeWidth={2.6} />
                          </View>
                        )}
                      </TouchableOpacity>
                    );
                  })}
                </View>

                {/* Counterpart Balance Update Switch */}
                {counterpartWallet && (
                  <View
                    style={[
                      styles.switchCard,
                      { backgroundColor: colors.surface, borderColor: colors.border },
                    ]}
                  >
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <Text style={[styles.switchTitle, { color: colors.text }]}>
                        Also update {counterpartWallet.name} balance (
                        {isExpense ? `+${formattedAmount}` : `-${formattedAmount}`})
                      </Text>
                      <Text style={[styles.switchDesc, { color: colors.textMuted }]}>
                        {updateCounterpartBalance
                          ? isExpense
                            ? `${counterpartWallet.name} will be credited +${formattedAmount}.`
                            : `${counterpartWallet.name} will be debited -${formattedAmount}.`
                          : `Leave OFF if you already adjusted ${counterpartWallet.name}'s balance manually.`}
                      </Text>
                    </View>
                    <Switch
                      value={updateCounterpartBalance}
                      onValueChange={(val) => {
                        triggerHaptic('selection');
                        setUpdateCounterpartBalance(val);
                      }}
                      trackColor={{
                        false: isDark ? '#334155' : '#CBD5E1',
                        true: transferColor,
                      }}
                      thumbColor={
                        Platform.OS === 'android'
                          ? updateCounterpartBalance
                            ? '#FFFFFF'
                            : isDark
                            ? '#64748B'
                            : '#FFFFFF'
                          : undefined
                      }
                    />
                  </View>
                )}

                {/* Projected Outcome Preview */}
                {counterpartWallet && sourceWallet && (
                  <View
                    style={[
                      styles.previewCard,
                      { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                    ]}
                  >
                    <Text style={[styles.previewTitle, { color: colors.textMuted }]}>
                      PREVIEW AFTER CONVERSION
                    </Text>
                    <View style={styles.previewRow}>
                      <Text style={[styles.previewLabel, { color: colors.textMuted }]}>
                        {isExpense ? sourceWallet.name : counterpartWallet.name} (From)
                      </Text>
                      <Text style={[styles.previewVal, { color: colors.text }]}>
                        {formatCurrency(projectedFromBalance, currency)}
                      </Text>
                    </View>
                    <View style={styles.previewRow}>
                      <Text style={[styles.previewLabel, { color: colors.textMuted }]}>
                        {isExpense ? counterpartWallet.name : sourceWallet.name} (To)
                      </Text>
                      <Text style={[styles.previewVal, { color: colors.text }]}>
                        {formatCurrency(projectedToBalance, currency)}
                      </Text>
                    </View>
                    <View style={styles.previewRow}>
                      <Text style={[styles.previewLabel, { color: colors.textMuted }]}>
                        {isExpense ? 'Spent Total Impact' : 'Income Total Impact'}
                      </Text>
                      <Text style={[styles.previewVal, { color: '#10B981' }]}>
                        -{formattedAmount}
                      </Text>
                    </View>
                  </View>
                )}

                <TouchableOpacity
                  activeOpacity={0.8}
                  disabled={!counterpartWallet}
                  onPress={handleConvertSingle}
                  style={[
                    styles.primaryBtn,
                    { backgroundColor: counterpartWallet ? transferColor : colors.border },
                  ]}
                >
                  <Check size={17} color="#FFFFFF" strokeWidth={2.5} />
                  <Text style={styles.primaryBtnText}>Convert to Transfer</Text>
                </TouchableOpacity>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  sheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    borderBottomWidth: 0,
    maxHeight: '88%',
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
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
  },
  headerIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  subtitle: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scrollContent: {
    padding: 20,
    gap: 16,
  },
  sourceSummaryCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 14,
    gap: 6,
  },
  sourceTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sourceLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  sourceDate: {
    fontSize: 11,
    fontWeight: '600',
  },
  sourceMain: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sourceNotes: {
    fontSize: 15,
    fontWeight: '700',
  },
  sourceWalletText: {
    fontSize: 12,
    fontWeight: '500',
    marginTop: 2,
  },
  sourceAmount: {
    fontSize: 17,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  sectionWrap: {
    gap: 14,
  },
  matchBanner: {
    borderRadius: 18,
    borderWidth: 1.5,
    padding: 14,
    gap: 12,
  },
  matchBannerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  matchBannerTitle: {
    fontSize: 14,
    fontWeight: '800',
    flex: 1,
  },
  matchTimeBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  matchTimeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  matchBannerDesc: {
    fontSize: 13,
    lineHeight: 19,
  },
  routeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  routeEnd: {
    flex: 1,
  },
  routeRole: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  routeWalletName: {
    fontSize: 13,
    fontWeight: '800',
    marginTop: 2,
  },
  assuranceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  assuranceText: {
    flex: 1,
    fontSize: 11,
    lineHeight: 16,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 50,
    borderRadius: 16,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  secondaryLinkBtn: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  secondaryLinkText: {
    fontSize: 12,
    fontWeight: '700',
    textDecorationLine: 'underline',
  },
  backToMatchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
  },
  backToMatchText: {
    fontSize: 11,
    fontWeight: '700',
    flex: 1,
  },
  sectionLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  walletList: {
    gap: 8,
  },
  walletOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  walletOptionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  walletIconCircle: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  walletName: {
    fontSize: 14,
    fontWeight: '700',
  },
  walletMeta: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  switchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
  },
  switchTitle: {
    fontSize: 13,
    fontWeight: '700',
    lineHeight: 18,
  },
  switchDesc: {
    fontSize: 11,
    lineHeight: 15,
    marginTop: 3,
  },
  previewCard: {
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 6,
  },
  previewTitle: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginBottom: 2,
  },
  previewRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  previewLabel: {
    fontSize: 12,
    fontWeight: '500',
  },
  previewVal: {
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  emptyWarningCard: {
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 6,
  },
  emptySubtitle: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
});
