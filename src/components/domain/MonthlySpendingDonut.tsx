import React, { useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import { useAppTheme } from '../../theme/useTheme';
import { Budget, Transaction, Category } from '../../types';
import { sortCategoriesWithOtherLast } from '../../store/useStore';
import { getCategoryIconComponent } from '../../utils/categoryIcons';
import { triggerHaptic } from '../../utils/haptics';
import { showAlert } from '../../store/useAlertStore';
import {
  Pencil,
  Info,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react-native';

/**
 * Format currency amount in standard Indian numbering format (en-IN).
 * e.g. 241000 cents -> ₹2,410 | 2500000 cents -> ₹25,000
 */
export function formatINR(cents: number): string {
  const rupees = Math.round(cents / 100);
  return `₹${rupees.toLocaleString('en-IN')}`;
}

/**
 * Format a YYYY-MM string to Month Year (e.g. '2026-10' -> 'October 2026')
 */
export function formatMonthYear(monthStr: string): string {
  try {
    const [y, m] = monthStr.split('-').map(Number);
    const date = new Date(y, m - 1, 1);
    return date.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  } catch {
    return monthStr;
  }
}

/**
 * Solid color blending helper to calculate an opaque dimmed color for inactive slices.
 * Blends colorHex (weight) with bgHex (1 - weight) to eliminate alpha bleeding.
 */
function blendColors(colorHex: string, bgHex: string, weight: number): string {
  const parseHex = (hex: string) => {
    let clean = (hex || '#000000').replace('#', '');
    if (clean.length === 3) {
      clean = clean.split('').map((c) => c + c).join('');
    }
    const num = parseInt(clean, 16);
    if (isNaN(num)) return { r: 100, g: 116, b: 139 };
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255,
    };
  };

  try {
    const c1 = parseHex(colorHex);
    const c2 = parseHex(bgHex);
    const r = Math.round(c1.r * weight + c2.r * (1 - weight));
    const g = Math.round(c1.g * weight + c2.g * (1 - weight));
    const b = Math.round(c1.b * weight + c2.b * (1 - weight));
    return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
  } catch {
    return colorHex;
  }
}

/**
 * Iteratively relaxes badge angles around the circle so no two adjacent badges
 * are closer than minSeparation degrees, preserving cyclic order with damping.
 */
function relaxBadgeAngles(
  rawAngles: number[],
  minSeparation = 28,
  maxIterations = 50,
  damping = 0.35
): number[] {
  const n = rawAngles.length;
  if (n <= 1) return [...rawAngles];

  // If total required angular span exceeds 360, clamp minSeparation
  const effectiveMinSeparation = Math.min(minSeparation, 360 / n);

  const angles = [...rawAngles];

  for (let iter = 0; iter < maxIterations; iter++) {
    let maxOverlap = 0;
    const deltas = new Array(n).fill(0);

    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      let diff = angles[j] - angles[i];
      if (diff < 0) diff += 360;

      if (diff < effectiveMinSeparation) {
        const overlap = effectiveMinSeparation - diff;
        if (overlap > maxOverlap) maxOverlap = overlap;
        const shift = overlap * 0.5 * damping;
        deltas[i] -= shift;
        deltas[j] += shift;
      }
    }

    if (maxOverlap < 0.05) break;

    for (let i = 0; i < n; i++) {
      angles[i] = (angles[i] + deltas[i] + 360) % 360;
    }
  }

  return angles;
}

export interface DonutSliceItem {
  category: Category;
  spent: number;
  count: number;
  ratio: number; // 0 to 1
  percentageOfTotal: number; // 0 to 100
  startAngle: number;
  endAngle: number;
  midAngle: number;
  pathData: string;
  isFullCircle?: boolean;
}

export interface BadgeItem {
  category: Category;
  angle: number;
  x: number;
  y: number;
}

export interface MonthlySpendingDonutProps {
  budget?: Budget;
  transactions: Transaction[];
  categories: Category[];
  selectedMonth: string; // e.g. '2026-10'
  onMonthChange?: (nextMonth: string) => void;
  onPressEditBudget?: () => void;
  currencySymbol?: string;
  isPrivacyMode?: boolean;
}

// Geometry constants tuned for clearance and zero clipping
const CHART_SIZE = 300;
const CENTER_X = CHART_SIZE / 2; // 150
const CENTER_Y = CHART_SIZE / 2; // 150
const RING_RADIUS = 80;
const STROKE_WIDTH = 22;
// Outer edge of donut stroke = 80 + 11 = 91px
// BADGE_ORBIT_RADIUS = 91 + 29 = 120px
// Inner edge of badge = 120 - 16 = 104px (13px clearance to donut stroke, >= 10-12px even when scaled)
// Farthest edge of badge = 120 + 18 = 138px (12px padding to 150px SVG edge, zero clipping)
const BADGE_ORBIT_RADIUS = 120;
const BADGE_SIZE = 32;
const GAP_DEGREES = 2.5; // Uniform angular gap between slices with butt caps
const MIN_BADGE_SEPARATION_DEG = 28; // Minimum angular separation between floating icon badges

export const MonthlySpendingDonut: React.FC<MonthlySpendingDonutProps> = ({
  budget,
  transactions,
  categories,
  selectedMonth,
  onMonthChange,
  onPressEditBudget,
  currencySymbol = '₹',
  isPrivacyMode = false,
}) => {
  const { colors, isDark } = useAppTheme();
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(null);

  // Month navigation handlers
  const handlePrevMonth = useCallback(() => {
    triggerHaptic('selection');
    setSelectedCategoryId(null);
    if (!onMonthChange) return;
    const [y, m] = selectedMonth.split('-').map(Number);
    const prevDate = new Date(y, m - 2, 1);
    const nextY = prevDate.getFullYear();
    const nextM = String(prevDate.getMonth() + 1).padStart(2, '0');
    onMonthChange(`${nextY}-${nextM}`);
  }, [selectedMonth, onMonthChange]);

  const handleNextMonth = useCallback(() => {
    triggerHaptic('selection');
    setSelectedCategoryId(null);
    if (!onMonthChange) return;
    const [y, m] = selectedMonth.split('-').map(Number);
    const nextDate = new Date(y, m, 1);
    const nextY = nextDate.getFullYear();
    const nextM = String(nextDate.getMonth() + 1).padStart(2, '0');
    onMonthChange(`${nextY}-${nextM}`);
  }, [selectedMonth, onMonthChange]);

  // Filter expenses strictly for the selected month
  const monthExpenses = useMemo(() => {
    return transactions.filter((t) => {
      if (t.transaction_type !== 'expense') return false;
      if (t.is_settlement || t.notes?.toLowerCase().startsWith('settled:')) return false;
      return Boolean(t.transaction_date && t.transaction_date.startsWith(selectedMonth));
    });
  }, [transactions, selectedMonth]);

  // Total spent in cents for this month
  const totalSpentCents = useMemo(() => {
    return monthExpenses.reduce((sum, t) => sum + t.amount, 0);
  }, [monthExpenses]);

  // Budget limit in cents
  const budgetLimitCents = budget?.amount_limit || 0;
  const hasBudgetSet = budgetLimitCents > 0;

  // Percentage of total monthly budget spent
  const budgetSpentPercent = useMemo(() => {
    if (!hasBudgetSet) return 100;
    if (totalSpentCents <= 0) return 0;
    return Math.round((totalSpentCents / budgetLimitCents) * 100);
  }, [totalSpentCents, budgetLimitCents, hasBudgetSet]);

  const isOverBudget = hasBudgetSet && totalSpentCents > budgetLimitCents;
  const remainingCents = hasBudgetSet ? budgetLimitCents - totalSpentCents : 0;

  // Polar-to-Cartesian coordinate helper (0 degrees is at 12 o'clock, clockwise)
  const polarToCartesian = useCallback((deg: number, radius: number) => {
    const rad = ((deg - 90) * Math.PI) / 180;
    return {
      x: CENTER_X + radius * Math.cos(rad),
      y: CENTER_Y + radius * Math.sin(rad),
    };
  }, []);

  // Category breakdown calculation sorted with "Other" strictly last
  const { slices, badges } = useMemo(() => {
    if (totalSpentCents <= 0) {
      return { slices: [], badges: [] };
    }

    const spentMap: Record<string, number> = {};
    const countMap: Record<string, number> = {};

    for (const t of monthExpenses) {
      if (t.category_id) {
        spentMap[t.category_id] = (spentMap[t.category_id] || 0) + t.amount;
        countMap[t.category_id] = (countMap[t.category_id] || 0) + 1;
      }
    }

    // Filter active categories that have positive spending in this month
    const activeCategories = categories.filter((c) => (spentMap[c.id] || 0) > 0);
    // Pin "Other" last across active categories
    const sortedCategories = sortCategoriesWithOtherLast(activeCategories);

    if (sortedCategories.length === 0) {
      return { slices: [], badges: [] };
    }

    // Edge case: Exactly 1 category has spending (takes entire 360 degrees)
    if (sortedCategories.length === 1) {
      const cat = sortedCategories[0];
      const spent = spentMap[cat.id] || 0;
      const count = countMap[cat.id] || 0;
      const badgePos = polarToCartesian(180, BADGE_ORBIT_RADIUS);

      const singleSlice: DonutSliceItem = {
        category: cat,
        spent,
        count,
        ratio: 1,
        percentageOfTotal: 100,
        startAngle: 0,
        endAngle: 360,
        midAngle: 180,
        pathData: '',
        isFullCircle: true,
      };

      const singleBadge: BadgeItem = {
        category: cat,
        angle: 180,
        x: badgePos.x,
        y: badgePos.y,
      };

      return { slices: [singleSlice], badges: [singleBadge] };
    }

    // Multiple categories: distribute 360 degrees
    let currentAngle = 0;
    const rawSlices: Array<{
      category: Category;
      spent: number;
      count: number;
      ratio: number;
      percentageOfTotal: number;
      startAngle: number;
      endAngle: number;
      midAngle: number;
    }> = [];

    for (let i = 0; i < sortedCategories.length; i++) {
      const cat = sortedCategories[i];
      const spent = spentMap[cat.id] || 0;
      const count = countMap[cat.id] || 0;
      const ratio = spent / totalSpentCents;
      const percentageOfTotal = Math.round(ratio * 100);

      // Allocate angle proportional to ratio
      let sliceAngle = ratio * 360;
      // Guarantee last category covers through exactly 360 to prevent rounding gaps
      if (i === sortedCategories.length - 1) {
        sliceAngle = 360 - currentAngle;
      }

      const startAngle = currentAngle;
      const endAngle = currentAngle + sliceAngle;
      const midAngle = (startAngle + endAngle) / 2;

      rawSlices.push({
        category: cat,
        spent,
        count,
        ratio,
        percentageOfTotal,
        startAngle,
        endAngle,
        midAngle,
      });

      currentAngle = endAngle;
    }

    // 1. Build non-overlapping slice paths with strokeLinecap="butt" and uniform angular gap
    const computedSlices: DonutSliceItem[] = rawSlices.map((item) => {
      const span = item.endAngle - item.startAngle;
      // Angular gap between adjacent slices
      const gap = Math.min(GAP_DEGREES, span * 0.4);
      const startAdj = item.startAngle + gap / 2;
      const endAdj = item.endAngle - gap / 2;

      let pathData = '';
      if (endAdj > startAdj) {
        const p1 = polarToCartesian(startAdj, RING_RADIUS);
        const p2 = polarToCartesian(endAdj, RING_RADIUS);
        const largeArcFlag = endAdj - startAdj > 180 ? 1 : 0;
        pathData = `M ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} A ${RING_RADIUS} ${RING_RADIUS} 0 ${largeArcFlag} 1 ${p2.x.toFixed(2)} ${p2.y.toFixed(2)}`;
      }

      return {
        ...item,
        pathData,
        isFullCircle: false,
      };
    });

    // 2. Filter badges: show badges for categories that represent at least 3% (or all if <= 6 categories)
    const eligibleBadges = rawSlices.filter((s) => {
      if (rawSlices.length <= 6) return true;
      return s.percentageOfTotal >= 3;
    });

    // 3. Iterative relaxation pass to enforce minimum angular separation between adjacent badges
    const rawBadgeAngles = eligibleBadges.map((b) => b.midAngle);
    const relaxedAngles = relaxBadgeAngles(rawBadgeAngles, MIN_BADGE_SEPARATION_DEG);

    // 4. Map final badge Cartesian coordinates using relaxed angles and badgeOrbitRadius
    const computedBadges: BadgeItem[] = eligibleBadges.map((b, idx) => {
      const angle = relaxedAngles[idx];
      const pos = polarToCartesian(angle, BADGE_ORBIT_RADIUS);
      return {
        category: b.category,
        angle,
        x: pos.x,
        y: pos.y,
      };
    });

    return { slices: computedSlices, badges: computedBadges };
  }, [monthExpenses, categories, totalSpentCents, polarToCartesian]);

  // Selected category slice entity (if any)
  const selectedSlice = useMemo(() => {
    if (!selectedCategoryId) return null;
    return slices.find((s) => s.category.id === selectedCategoryId) || null;
  }, [slices, selectedCategoryId]);

  // Re-order SVG slices so the selected slice is always rendered LAST in the SVG DOM (sitting cleanly on top)
  const orderedSlices = useMemo(() => {
    if (!selectedCategoryId) return slices;
    const inactive = slices.filter((s) => s.category.id !== selectedCategoryId);
    const active = slices.filter((s) => s.category.id === selectedCategoryId);
    return [...inactive, ...active];
  }, [slices, selectedCategoryId]);

  // Toggle category selection
  const handleToggleCategory = useCallback(
    (catId: string) => {
      triggerHaptic('selection');
      setSelectedCategoryId((prev) => (prev === catId ? null : catId));
    },
    []
  );

  const handleResetSelection = useCallback(() => {
    if (selectedCategoryId) {
      triggerHaptic('light');
      setSelectedCategoryId(null);
    }
  }, [selectedCategoryId]);

  // Info modal explaining the calculation
  const handleInfoPress = useCallback(() => {
    triggerHaptic('light');
    if (hasBudgetSet) {
      showAlert({
        type: 'info',
        title: 'Monthly Spending Rate',
        message: `You have spent ${budgetSpentPercent}% (${formatINR(
          totalSpentCents
        )}) of your ${formatINR(
          budgetLimitCents
        )} monthly spending cap for ${formatMonthYear(selectedMonth)}.`,
      });
    } else {
      showAlert({
        type: 'info',
        title: 'Spending Distribution',
        message: `Showing 100% categorical distribution for ${formatMonthYear(
          selectedMonth
        )}. Tap "Set monthly budget" to define a spending cap.`,
      });
    }
  }, [hasBudgetSet, budgetSpentPercent, totalSpentCents, budgetLimitCents, selectedMonth]);

  return (
    <View style={styles.container}>
      {/* =========================================================================
          1. Month Selector Pill (Matching Reference Header UX)
          ========================================================================= */}
      <View
        style={[
          styles.monthPill,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
        ]}
      >
        <TouchableOpacity
          onPress={handlePrevMonth}
          style={styles.monthArrowBtn}
          accessibilityLabel="Previous month"
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ChevronLeft size={18} color={colors.text} strokeWidth={2.4} />
        </TouchableOpacity>

        <Text style={[styles.monthPillText, { color: colors.text }]}>
          {formatMonthYear(selectedMonth)}
        </Text>

        <TouchableOpacity
          onPress={handleNextMonth}
          style={styles.monthArrowBtn}
          accessibilityLabel="Next month"
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <ChevronRight size={18} color={colors.text} strokeWidth={2.4} />
        </TouchableOpacity>
      </View>

      {/* =========================================================================
          2. Main Analytics Card (Donut Chart + Readout + Summary)
          ========================================================================= */}
      <View
        style={[
          styles.mainCard,
          {
            backgroundColor: colors.surface,
            borderColor: colors.border,
          },
        ]}
      >
        {/* SVG Donut Chart Area */}
        <View style={styles.chartWrapper}>
          <Svg width={CHART_SIZE} height={CHART_SIZE} viewBox={`0 0 ${CHART_SIZE} ${CHART_SIZE}`}>
            {/* Background Base Ring Track */}
            <Circle
              cx={CENTER_X}
              cy={CENTER_Y}
              r={RING_RADIUS}
              stroke={colors.surfaceSubtle}
              strokeWidth={STROKE_WIDTH}
              fill="none"
            />

            {/* Category Slices with butt caps, crisp gaps, and solid color blending */}
            {orderedSlices.map((slice) => {
              const isSelected = selectedCategoryId === slice.category.id;
              const hasSelection = Boolean(selectedCategoryId);

              // Compute solid opaque dimmed hex color for inactive slices (no alpha bleeding)
              const strokeColor = !hasSelection
                ? slice.category.color || colors.accent
                : isSelected
                ? slice.category.color || colors.accent
                : blendColors(slice.category.color || colors.accent, colors.surface, 0.30);

              const currentStrokeWidth = isSelected ? STROKE_WIDTH + 3 : STROKE_WIDTH;

              // If single category fills the entire donut
              if (slice.isFullCircle) {
                return (
                  <Circle
                    key={slice.category.id}
                    cx={CENTER_X}
                    cy={CENTER_Y}
                    r={RING_RADIUS}
                    stroke={strokeColor}
                    strokeWidth={currentStrokeWidth}
                    fill="none"
                    onPress={() => handleToggleCategory(slice.category.id)}
                  />
                );
              }

              if (!slice.pathData) return null;

              return (
                <Path
                  key={slice.category.id}
                  d={slice.pathData}
                  stroke={strokeColor}
                  strokeWidth={currentStrokeWidth}
                  strokeLinecap="butt"
                  fill="none"
                  onPress={() => handleToggleCategory(slice.category.id)}
                />
              );
            })}
          </Svg>

          {/* Floating Category Icon Badges Positioned with Relaxed Clearance */}
          {badges.map((b) => {
            const isSelected = selectedCategoryId === b.category.id;
            const hasSelection = Boolean(selectedCategoryId);
            const badgeOpacity = !hasSelection ? 1 : isSelected ? 1 : 0.45;
            const IconComponent = getCategoryIconComponent(b.category.icon);

            return (
              <TouchableOpacity
                key={`badge-${b.category.id}`}
                activeOpacity={0.75}
                onPress={() => handleToggleCategory(b.category.id)}
                hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                style={[
                  styles.floatingBadge,
                  {
                    left: b.x - BADGE_SIZE / 2,
                    top: b.y - BADGE_SIZE / 2,
                    backgroundColor: colors.surface,
                    borderColor: isSelected ? b.category.color : colors.border,
                    borderWidth: isSelected ? 2 : 1.2,
                    opacity: badgeOpacity,
                    transform: [{ scale: isSelected ? 1.12 : 1 }],
                  },
                ]}
                accessibilityLabel={`${b.category.name} category slice`}
              >
                <IconComponent
                  size={15}
                  color={b.category.color || colors.accent}
                  strokeWidth={2.4}
                />
              </TouchableOpacity>
            );
          })}

          {/* Center Readout (Inside Donut Hole) */}
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={handleResetSelection}
            style={styles.centerHole}
          >
            {selectedSlice ? (
              // Inspected Category Readout
              <View style={styles.centerContent}>
                <Text
                  style={[
                    styles.centerPercent,
                    { color: selectedSlice.category.color || colors.accent },
                  ]}
                  numberOfLines={1}
                >
                  {selectedSlice.percentageOfTotal}%
                </Text>
                <Text
                  style={[styles.centerCategoryName, { color: colors.text }]}
                  numberOfLines={1}
                >
                  {selectedSlice.category.name}
                </Text>
                <Text
                  style={[styles.centerCategorySpent, { color: colors.textMuted }]}
                  numberOfLines={1}
                >
                  {isPrivacyMode ? `${currencySymbol} ••••••` : formatINR(selectedSlice.spent)}
                </Text>
              </View>
            ) : (
              // Default Overall Monthly Budget Readout
              <View style={styles.centerContent}>
                <Text
                  style={[
                    styles.centerPercent,
                    { color: isOverBudget ? colors.danger : colors.text },
                  ]}
                  numberOfLines={1}
                >
                  {totalSpentCents <= 0 ? '0%' : `${budgetSpentPercent}%`}
                </Text>

                <View style={styles.centerSubRow}>
                  <Text style={[styles.centerSubtitle, { color: colors.textMuted }]}>
                    budget spent
                  </Text>
                  <TouchableOpacity
                    onPress={handleInfoPress}
                    hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    style={styles.infoIconBtn}
                  >
                    <Info size={12} color={colors.textMuted} />
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </TouchableOpacity>
        </View>

        {/* Budget Summary & Pencil Edit Button */}
        <View style={styles.summarySection}>
          <Text style={[styles.totalAmountText, { color: colors.text }]}>
            {isPrivacyMode ? `${currencySymbol} ••••••` : formatINR(totalSpentCents)}
          </Text>

          {hasBudgetSet ? (
            <View style={styles.budgetLimitRow}>
              <Text style={[styles.budgetLimitText, { color: colors.textMuted }]}>
                of{' '}
                {isPrivacyMode ? `${currencySymbol} ••••••` : formatINR(budgetLimitCents)} total
                budget
              </Text>
              {onPressEditBudget && (
                <TouchableOpacity
                  onPress={onPressEditBudget}
                  style={[
                    styles.pencilBtn,
                    { backgroundColor: colors.surfaceSubtle, borderColor: colors.border },
                  ]}
                  accessibilityLabel="Edit monthly budget cap"
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Pencil size={11} color={colors.accent} />
                </TouchableOpacity>
              )}
            </View>
          ) : (
            <TouchableOpacity
              onPress={onPressEditBudget}
              style={[styles.setBudgetBtn, { backgroundColor: colors.accentLight }]}
            >
              <Text style={[styles.setBudgetText, { color: colors.accent }]}>
                Set monthly budget
              </Text>
            </TouchableOpacity>
          )}

          {/* Interactive Hint */}
          <Text style={[styles.hintText, { color: colors.textSubtle }]}>
            {selectedSlice
              ? 'Tap center or active icon to reset overview'
              : 'Tap any slice or icon to inspect category'}
          </Text>
        </View>
      </View>

      {/* =========================================================================
          3. Two Summary Stat Cards (Spent & Remaining in 2 Columns)
          ========================================================================= */}
      <View style={styles.statCardsRow}>
        {/* Left Stat Card: Spent */}
        <View
          style={[
            styles.statCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.statCardHeader}>
            <View
              style={[
                styles.statDot,
                { backgroundColor: isDark ? '#94A3B8' : '#1E293B' },
              ]}
            />
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>Spent</Text>
          </View>

          <Text style={[styles.statValue, { color: colors.text }]} numberOfLines={1}>
            {isPrivacyMode ? `${currencySymbol} ••••••` : formatINR(totalSpentCents)}
          </Text>
        </View>

        {/* Right Stat Card: Remaining / Over Budget */}
        <View
          style={[
            styles.statCard,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
            },
          ]}
        >
          <View style={styles.statCardHeader}>
            <View
              style={[
                styles.statDot,
                { backgroundColor: isOverBudget ? colors.danger : colors.success },
              ]}
            />
            <Text
              style={[
                styles.statLabel,
                { color: isOverBudget ? colors.danger : colors.textMuted },
              ]}
            >
              {isOverBudget ? 'Over Budget' : 'Remaining'}
            </Text>
          </View>

          <Text
            style={[
              styles.statValue,
              { color: isOverBudget ? colors.danger : colors.success },
            ]}
            numberOfLines={1}
          >
            {isPrivacyMode
              ? `${currencySymbol} ••••••`
              : isOverBudget
              ? `-${formatINR(Math.abs(remainingCents))}`
              : formatINR(remainingCents)}
          </Text>
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: 20,
  },
  // Month selector pill
  monthPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 22,
    borderWidth: 1,
    width: '78%',
    marginBottom: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 6,
    elevation: 2,
  },
  monthArrowBtn: {
    padding: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  monthPillText: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: 0.2,
  },

  // Main container card
  mainCard: {
    borderRadius: 26,
    borderWidth: 1,
    paddingTop: 18,
    paddingBottom: 22,
    paddingHorizontal: 16,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 3,
  },

  // Donut chart wrapper
  chartWrapper: {
    width: CHART_SIZE,
    height: CHART_SIZE,
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Floating icon badges
  floatingBadge: {
    position: 'absolute',
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: BADGE_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 4,
    elevation: 4,
    zIndex: 10,
  },

  // Center hole inside donut
  centerHole: {
    position: 'absolute',
    width: 136,
    height: 136,
    borderRadius: 68,
    left: CENTER_X - 68,
    top: CENTER_Y - 68,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },
  centerContent: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
  },
  centerPercent: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  centerSubRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 2,
  },
  centerSubtitle: {
    fontSize: 12,
    fontWeight: '500',
  },
  infoIconBtn: {
    padding: 2,
  },
  centerCategoryName: {
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
  },
  centerCategorySpent: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 1,
  },

  // Bottom summary under chart
  summarySection: {
    alignItems: 'center',
    marginTop: 10,
  },
  totalAmountText: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  budgetLimitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 4,
  },
  budgetLimitText: {
    fontSize: 13,
    fontWeight: '500',
  },
  pencilBtn: {
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setBudgetBtn: {
    marginTop: 6,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 12,
  },
  setBudgetText: {
    fontSize: 12,
    fontWeight: '700',
  },
  hintText: {
    fontSize: 11,
    fontWeight: '500',
    marginTop: 8,
  },

  // Stat cards bottom row
  statCardsRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  statCard: {
    flex: 1,
    borderRadius: 20,
    borderWidth: 1,
    paddingVertical: 14,
    paddingHorizontal: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  statCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 6,
  },
  statDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  statValue: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
});
