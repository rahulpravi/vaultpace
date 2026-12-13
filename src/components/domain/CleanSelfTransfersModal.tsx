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
import {
  scanHistoricalSelfTransfers,
  CleanTransferCandidate,
} from '../../services/transferCleanupService';
import { getValidUserAccounts } from '../../services/paymentDetectorService';
import { showAlert } from '../../store/useAlertStore';
import { triggerHaptic } from '../../utils/haptics';
import {
  X,
  ArrowLeftRight,
  ArrowRight,
  Check,
  CheckCheck,
  Sparkles,
  ShieldCheck,
  Wallet,
  ChevronDown,
} from 'lucide-react-native';

interface CleanSelfTransfersModalProps {
  visible: boolean;
  onClose: () => void;
}

export const CleanSelfTransfersModal: React.FC<CleanSelfTransfersModalProps> = ({
  visible,
  onClose,
}) => {
  const insets = useSafeAreaInsets();
  const { colors, isDark } = useAppTheme();
  const transactions = useStore((s) => s.transactions);
  const accounts = useStore((s) => s.accounts);
  const settings = useStore((s) => s.settings);
  const mergeTransactionsToTransfer = useStore((s) => s.mergeTransactionsToTransfer);
  const convertSingleTransactionToTransfer = useStore(
    (s) => s.convertSingleTransactionToTransfer
  );
  const cleanSelfTransfersBatch = useStore((s) => s.cleanSelfTransfersBatch);

  const transferColor = isDark ? '#38BDF8' : '#0284C7';
  const transferBg = 'rgba(14, 165, 233, 0.12)';
  const transferBorder = 'rgba(14, 165, 233, 0.35)';

  const selfIdentifiers =
    settings.self_transfer_identifiers ?? DEFAULT_SELF_TRANSFER_KEYWORDS;

  const userAccounts = useMemo(() => getValidUserAccounts(accounts), [accounts]);

  const candidates = useMemo(() => {
    if (!visible) return [];
    return scanHistoricalSelfTransfers(transactions, userAccounts, selfIdentifiers);
  }, [visible, transactions, userAccounts, selfIdentifiers]);

  const [excludedIds, setExcludedIds] = useState<Record<string, boolean>>({});
  const [singleBalanceToggleMap, setSingleBalanceToggleMap] = useState<
    Record<string, boolean>
  >({});
  const [counterpartOverrideMap, setCounterpartOverrideMap] = useState<
    Record<string, string>
  >({});
  const [activeWalletPicker, setActiveWalletPicker] =
    useState<CleanTransferCandidate | null>(null);

  useEffect(() => {
    if (visible) {
      setExcludedIds({});
      setSingleBalanceToggleMap({});
      setCounterpartOverrideMap({});
      setActiveWalletPicker(null);
    }
  }, [visible]);

  const selectedCandidates = useMemo(
    () => candidates.filter((c) => !excludedIds[c.id]),
    [candidates, excludedIds]
  );

  const getSingleCounterpartId = (cand: CleanTransferCandidate): string => {
    if (!cand.singleTx) return cand.toWalletId;
    const isExp = cand.singleTx.transaction_type === 'expense';
    return (
      counterpartOverrideMap[cand.id] ||
      (isExp ? cand.toWalletId : cand.fromWalletId)
    );
  };

  const getSingleBalanceUpdateFlag = (cand: CleanTransferCandidate): boolean => {
    if (singleBalanceToggleMap[cand.id] !== undefined) {
      return singleBalanceToggleMap[cand.id];
    }
    return cand.defaultUpdateCounterpartBalance;
  };

  // Calculate total inflated Income / Spent that will be cleaned across selected candidates
  const savingsSummary = useMemo(() => {
    let spentRemoved = 0;
    let incomeRemoved = 0;
    for (const c of selectedCandidates) {
      if (c.kind === 'pair') {
        spentRemoved += c.amount;
        incomeRemoved += c.amount;
      } else if (c.singleTx) {
        if (c.singleTx.transaction_type === 'expense') {
          spentRemoved += c.amount;
        } else {
          incomeRemoved += c.amount;
        }
      }
    }
    return { spentRemoved, incomeRemoved };
  }, [selectedCandidates]);

  const handleToggleSelect = (id: string) => {
    triggerHaptic('selection');
    setExcludedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleSingleClean = (cand: CleanTransferCandidate) => {
    triggerHaptic('success');
    if (cand.kind === 'pair' && cand.fromTx && cand.toTx) {
      mergeTransactionsToTransfer(cand.fromTx.id, cand.toTx.id, cand.note);
    } else if (cand.kind === 'single' && cand.singleTx) {
      const cpId = getSingleCounterpartId(cand);
      const updateBal = getSingleBalanceUpdateFlag(cand);
      convertSingleTransactionToTransfer(cand.singleTx.id, cpId, updateBal, cand.note);
    }
  };

  const handleCleanAllSelected = () => {
    if (selectedCandidates.length === 0) return;
    triggerHaptic('success');

    const batchActions = selectedCandidates
      .map((cand) => {
        if (cand.kind === 'pair' && cand.fromTx && cand.toTx) {
          return {
            kind: 'pair' as const,
            fromTxId: cand.fromTx.id,
            toTxId: cand.toTx.id,
            customNotes: cand.note,
          };
        }
        if (cand.kind === 'single' && cand.singleTx) {
          return {
            kind: 'single' as const,
            txId: cand.singleTx.id,
            counterpartAccountId: getSingleCounterpartId(cand),
            updateCounterpartBalance: getSingleBalanceUpdateFlag(cand),
            customNotes: cand.note,
          };
        }
        return null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const cleanedCount = cleanSelfTransfersBatch(batchActions);
    if (cleanedCount > 0) {
      showAlert({
        type: 'success',
        title: 'Ledger Cleaned',
        message: `Cleaned ${cleanedCount} historical self-transfer ${
          cleanedCount === 1 ? 'record' : 'records'
        }. Income, Spent, and Home Screen Widgets are now up to date.`,
      });
      onClose();
    }
  };

  const currency = settings.default_currency || 'INR';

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

          {/* Header */}
          <View style={[styles.header, { borderBottomColor: colors.border }]}>
            <View style={styles.headerLeft}>
              <View style={[styles.headerIconBox, { backgroundColor: transferBg }]}>
                <ArrowLeftRight size={18} color={transferColor} strokeWidth={2.3} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.titleRow}>
                  <Text style={[styles.title, { color: colors.text }]}>
                    Clean Self-Transfers
                  </Text>
                  {candidates.length > 0 && (
                    <View style={[styles.countBadge, { backgroundColor: transferBg }]}>
                      <Text style={[styles.countBadgeText, { color: transferColor }]}>
                        {candidates.length}
                      </Text>
                    </View>
                  )}
                </View>
                <Text style={[styles.subtitle, { color: colors.textMuted }]}>
                  Scan ±24h pairs, ATM withdrawals & own-name records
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

          {/* Inflated Totals Reduction Banner */}
          {candidates.length > 0 && (
            <View
              style={[
                styles.impactBar,
                { backgroundColor: colors.surface, borderBottomColor: colors.border },
              ]}
            >
              <View style={styles.impactCol}>
                <Text style={[styles.impactLabel, { color: colors.textSubtle }]}>
                  INFLATED SPENT
                </Text>
                <Text style={[styles.impactValue, { color: '#10B981' }]}>
                  -{formatCurrency(savingsSummary.spentRemoved, currency)}
                </Text>
              </View>
              <View style={[styles.impactDivider, { backgroundColor: colors.border }]} />
              <View style={styles.impactCol}>
                <Text style={[styles.impactLabel, { color: colors.textSubtle }]}>
                  INFLATED INCOME
                </Text>
                <Text style={[styles.impactValue, { color: '#10B981' }]}>
                  -{formatCurrency(savingsSummary.incomeRemoved, currency)}
                </Text>
              </View>
            </View>
          )}

          {/* Candidates List */}
          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollContent}
          >
            {candidates.length === 0 ? (
              <View style={styles.emptyWrap}>
                <View style={[styles.emptyIconBox, { backgroundColor: colors.accentLight }]}>
                  <ShieldCheck size={34} color={colors.accent} />
                </View>
                <Text style={[styles.emptyTitle, { color: colors.text }]}>
                  Ledger is Clean!
                </Text>
                <Text style={[styles.emptySubtitle, { color: colors.textMuted }]}>
                  No unmerged self-transfer pairs (±24h) or self-named records were found in your transaction history.
                </Text>
              </View>
            ) : (
              candidates.map((cand) => {
                const isSelected = !excludedIds[cand.id];
                const isPair = cand.kind === 'pair';
                const singleExp = cand.singleTx?.transaction_type === 'expense';
                const cpId = !isPair ? getSingleCounterpartId(cand) : '';
                const cpAcc = !isPair
                  ? userAccounts.find((a) => a.id === cpId)
                  : undefined;

                const effectiveFromName = isPair
                  ? cand.fromWalletName
                  : singleExp
                  ? cand.fromWalletName
                  : cpAcc?.name || cand.fromWalletName;
                const effectiveToName = isPair
                  ? cand.toWalletName
                  : singleExp
                  ? cpAcc?.name || cand.toWalletName
                  : cand.toWalletName;

                const updateBal = !isPair && getSingleBalanceUpdateFlag(cand);

                return (
                  <View
                    key={cand.id}
                    style={[
                      styles.card,
                      {
                        backgroundColor: colors.surface,
                        borderColor: isSelected ? transferBorder : colors.border,
                        opacity: isSelected ? 1 : 0.65,
                      },
                    ]}
                  >
                    {/* Card Header */}
                    <View style={styles.cardHeader}>
                      <TouchableOpacity
                        activeOpacity={0.7}
                        onPress={() => handleToggleSelect(cand.id)}
                        style={styles.checkboxAndTag}
                      >
                        <View
                          style={[
                            styles.checkbox,
                            {
                              backgroundColor: isSelected ? transferColor : 'transparent',
                              borderColor: isSelected ? transferColor : colors.textSubtle,
                            },
                          ]}
                        >
                          {isSelected && <Check size={11} color="#FFFFFF" strokeWidth={3} />}
                        </View>

                        <View
                          style={[
                            styles.kindBadge,
                            {
                              backgroundColor: isPair
                                ? transferBg
                                : 'rgba(245, 158, 11, 0.14)',
                            },
                          ]}
                        >
                          {isPair && <Sparkles size={10} color={transferColor} />}
                          <Text
                            style={[
                              styles.kindBadgeText,
                              { color: isPair ? transferColor : '#D97706' },
                            ]}
                          >
                            {cand.reason}
                          </Text>
                        </View>
                      </TouchableOpacity>

                      <Text style={[styles.dateText, { color: colors.textSubtle }]}>
                        {cand.date}
                      </Text>
                    </View>

                    {/* Route & Amount */}
                    <View style={styles.mainRow}>
                      <View style={{ flex: 1, marginRight: 10 }}>
                        <Text
                          style={[styles.noteTitle, { color: colors.text }]}
                          numberOfLines={1}
                        >
                          {cand.note}
                        </Text>
                        <View style={styles.routeLine}>
                          <Text
                            style={[styles.routeWallet, { color: colors.textMuted }]}
                            numberOfLines={1}
                          >
                            {effectiveFromName}
                          </Text>
                          <ArrowRight size={12} color={transferColor} strokeWidth={2.5} />
                          <Text
                            style={[styles.routeWallet, { color: colors.textMuted }]}
                            numberOfLines={1}
                          >
                            {effectiveToName}
                          </Text>
                        </View>
                      </View>

                      <Text style={[styles.amountText, { color: colors.text }]}>
                        {formatCurrency(cand.amount, currency)}
                      </Text>
                    </View>

                    {/* Single Entry Controls OR Pair Assurance */}
                    {isPair ? (
                      <View
                        style={[
                          styles.pairInfoStrip,
                          { backgroundColor: colors.surfaceSubtle },
                        ]}
                      >
                        <ShieldCheck size={13} color="#10B981" />
                        <Text style={[styles.pairInfoText, { color: colors.textMuted }]}>
                          Merges Expense + Income • Wallet balances stay untouched
                        </Text>
                      </View>
                    ) : (
                      <View style={styles.singleControlsWrap}>
                        <TouchableOpacity
                          activeOpacity={0.7}
                          onPress={() => {
                            triggerHaptic('selection');
                            setActiveWalletPicker(cand);
                          }}
                          style={[
                            styles.singleWalletBtn,
                            {
                              backgroundColor: colors.surfaceSubtle,
                              borderColor: colors.border,
                            },
                          ]}
                        >
                          <Wallet size={12} color={transferColor} />
                          <Text
                            style={[styles.singleWalletBtnText, { color: colors.text }]}
                            numberOfLines={1}
                          >
                            {singleExp
                              ? `To: ${cpAcc?.name || 'Select Wallet'}`
                              : `From: ${cpAcc?.name || 'Select Wallet'}`}
                          </Text>
                          <ChevronDown size={12} color={colors.textMuted} />
                        </TouchableOpacity>

                        <View style={styles.singleSwitchRow}>
                          <Text
                            style={[styles.singleSwitchLabel, { color: colors.textMuted }]}
                            numberOfLines={1}
                          >
                            Update {cpAcc?.name || 'wallet'} (
                            {singleExp ? '+' : '-'}
                            {formatCurrency(cand.amount, currency)})
                          </Text>
                          <Switch
                            value={updateBal}
                            onValueChange={(val) => {
                              triggerHaptic('selection');
                              setSingleBalanceToggleMap((prev) => ({
                                ...prev,
                                [cand.id]: val,
                              }));
                            }}
                            trackColor={{
                              false: isDark ? '#334155' : '#CBD5E1',
                              true: transferColor,
                            }}
                            thumbColor={
                              Platform.OS === 'android'
                                ? updateBal
                                  ? '#FFFFFF'
                                  : isDark
                                  ? '#64748B'
                                  : '#FFFFFF'
                                : undefined
                            }
                          />
                        </View>
                      </View>
                    )}

                    {/* Card Footer Action */}
                    <View style={[styles.cardFooter, { borderTopColor: colors.border }]}>
                      <TouchableOpacity
                        activeOpacity={0.75}
                        onPress={() => handleSingleClean(cand)}
                        style={[
                          styles.cleanSingleBtn,
                          { backgroundColor: transferBg, borderColor: transferBorder },
                        ]}
                      >
                        <ArrowLeftRight size={13} color={transferColor} strokeWidth={2.3} />
                        <Text style={[styles.cleanSingleBtnText, { color: transferColor }]}>
                          {isPair ? 'Merge & Clean' : 'Convert'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                );
              })
            )}
          </ScrollView>

          {/* Bottom Clean All Selected Bar */}
          {candidates.length > 0 && (
            <View style={[styles.footerBar, { borderTopColor: colors.border }]}>
              <TouchableOpacity
                activeOpacity={0.8}
                disabled={selectedCandidates.length === 0}
                onPress={handleCleanAllSelected}
                style={[
                  styles.cleanAllBtn,
                  {
                    backgroundColor:
                      selectedCandidates.length > 0 ? transferColor : colors.border,
                  },
                ]}
              >
                <CheckCheck size={17} color="#FFFFFF" strokeWidth={2.5} />
                <Text style={styles.cleanAllBtnText}>
                  Clean All Selected ({selectedCandidates.length})
                </Text>
              </TouchableOpacity>
            </View>
          )}

          {/* Counterpart Wallet Picker Sheet for Single Candidates */}
          {activeWalletPicker && activeWalletPicker.singleTx && (
            <View
              style={[
                styles.pickerOverlay,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <View style={styles.pickerHeader}>
                <Text style={[styles.pickerTitle, { color: colors.text }]}>
                  {activeWalletPicker.singleTx.transaction_type === 'expense'
                    ? 'Select Receiving Wallet (To)'
                    : 'Select Sending Wallet (From)'}
                </Text>
                <TouchableOpacity
                  onPress={() => setActiveWalletPicker(null)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <X size={16} color={colors.textMuted} />
                </TouchableOpacity>
              </View>
              <ScrollView style={styles.pickerScroll} showsVerticalScrollIndicator={false}>
                {userAccounts
                  .filter((a) => a.id !== activeWalletPicker.singleTx!.account_id)
                  .map((acc) => (
                    <TouchableOpacity
                      key={acc.id}
                      onPress={() => {
                        triggerHaptic('selection');
                        setCounterpartOverrideMap((prev) => ({
                          ...prev,
                          [activeWalletPicker.id]: acc.id,
                        }));
                        setActiveWalletPicker(null);
                      }}
                      style={[styles.pickerOption, { borderBottomColor: colors.border }]}
                    >
                      <Wallet size={15} color={transferColor} />
                      <Text style={[styles.pickerOptionText, { color: colors.text }]}>
                        {acc.name}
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
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  container: {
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
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    marginRight: 8,
  },
  headerIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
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
    fontSize: 11,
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
  impactBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  impactCol: {
    flex: 1,
    alignItems: 'center',
  },
  impactDivider: {
    width: 1,
    height: 24,
  },
  impactLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginBottom: 2,
  },
  impactValue: {
    fontSize: 14,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  scrollContent: {
    padding: 16,
    gap: 12,
  },
  emptyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 48,
    paddingHorizontal: 24,
  },
  emptyIconBox: {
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
    lineHeight: 19,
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
  checkboxAndTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 6,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kindBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  kindBadgeText: {
    fontSize: 10,
    fontWeight: '800',
  },
  dateText: {
    fontSize: 11,
    fontWeight: '600',
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  noteTitle: {
    fontSize: 15,
    fontWeight: '700',
  },
  routeLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  routeWallet: {
    fontSize: 12,
    fontWeight: '600',
    flexShrink: 1,
  },
  amountText: {
    fontSize: 16,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  pairInfoStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
  },
  pairInfoText: {
    fontSize: 11,
    fontWeight: '500',
    flex: 1,
  },
  singleControlsWrap: {
    gap: 8,
  },
  singleWalletBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
  },
  singleWalletBtnText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
  },
  singleSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  singleSwitchLabel: {
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
  },
  cardFooter: {
    paddingTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  cleanSingleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  cleanSingleBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  footerBar: {
    paddingHorizontal: 16,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cleanAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    borderRadius: 14,
  },
  cleanAllBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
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
