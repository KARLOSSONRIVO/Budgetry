import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { dateRangeLabel, dateText, money, type Cadence, type CategoryKey, type Expense, type Period } from '../local/model';
import { useLedger } from '../local/ledger';
import { useTheme } from '../theme/ThemeProvider';
import { categoryAppearance } from '../theme/categoryColors';
import { radius, space, type } from '../theme/tokens';
import { Dropdown, type DropdownOption } from './Dropdown';
import { categoryIconName } from './categoryIcons';
import { Action, AppText, Button, Divider, Icon, Surface, styles } from './ui';

export function CategoryIcon({ category, size = 42 }: { category: CategoryKey; size?: number }) {
  const { palette } = useTheme();
  const { category: findCategory } = useLedger();
  const item = findCategory(category);
  const { background: backgroundColor, icon: color } = categoryAppearance(item, palette);
  return <View style={{ width: size, height: size, borderRadius: Math.round(size / 3), backgroundColor, alignItems: 'center', justifyContent: 'center' }}>
    <Icon name={categoryIconName(item.label)} color={color} size={size >= 40 ? 19 : 15} />
  </View>;
}

export function PeriodButton({ period, onChoose, compact = false, inlineLabel }: {
  period: Period; onChoose: (start: string) => void; compact?: boolean; inlineLabel?: string;
}) {
  const { periods } = useLedger();
  const options: DropdownOption<string>[] = periods.map(({ start, label }) => ({
    value: start, label: compact ? dateText(start, { month: 'short', year: 'numeric' }) : label, icon: 'calendar',
  }));
  return <Dropdown label={inlineLabel ? 'Report month' : 'Spending period'} options={options} value={period.start}
    onChoose={onChoose} compact={compact} inlineLabel={inlineLabel} />;
}

const budgetCadences: readonly DropdownOption<Cadence>[] = [
  { value: 'Weekly', label: 'Weekly', icon: 'columns' },
  { value: 'Monthly', label: 'Monthly', icon: 'calendar' },
  { value: 'Yearly', label: 'Yearly', icon: 'grid' },
];

export const progressRing = { size: 220, diameter: 216, center: 110, radius: 85, stroke: 17, glossRadius: 89 };

export function ProgressRingTrack() {
  const { palette } = useTheme();
  const { center, radius: trackRadius, stroke } = progressRing;
  return <>
    <Circle cx={center} cy={center + 2} r={100} fill="none" stroke={palette.track} strokeWidth={1} opacity={0.46} />
    <Circle cx={center} cy={center + 4} r={trackRadius} fill="none" stroke={palette.ringB} strokeWidth={stroke + 1} opacity={0.12} />
    <Circle cx={center} cy={center} r={trackRadius} fill="none" stroke={palette.track} strokeWidth={stroke} />
  </>;
}

export function BudgetSummary({ limit, spent, start, end, cadence, onChooseCadence, estimated, partialBudget = false, allowance, onSetBudget }: {
  limit: number | null; spent: number; start: string; end: string; cadence: Cadence;
  onChooseCadence: (cadence: Cadence) => void; onSetBudget: () => void; estimated: boolean; partialBudget?: boolean; allowance?: { amount: number; days: number };
}) {
  const { palette } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [available, setAvailable] = useState(290);
  const remaining = (limit ?? 0) - spent;
  const share = remaining > 0 && limit !== null && limit > 0 ? remaining / limit : 0;
  const overspent = remaining < 0;
  const amount = money(remaining);
  const diameter = Math.min(progressRing.diameter, available - 28);
  const centerWidth = diameter * (2 * progressRing.radius - progressRing.stroke) / progressRing.size - space.xs;
  const amountEm = [...amount].reduce((width, glyph) => width + (',.'.includes(glyph) ? 0.32 : 0.64), 0);
  const centerFits = centerWidth >= Math.max(112, amountEm * type.amount.fontSize * 0.5) * fontScale;
  return (
    <View style={[widget.hero, { backgroundColor: palette.heroA, borderColor: palette.line }]}
      onLayout={({ nativeEvent }) => setAvailable(nativeEvent.layout.width)}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Svg width="100%" height="100%" accessible={false}>
          <Defs><LinearGradient id="summary" x1="0%" y1="0%" x2="100%" y2="100%"><Stop offset="0" stopColor={palette.heroA} /><Stop offset="1" stopColor={palette.heroB} /></LinearGradient></Defs>
          <Rect width="100%" height="100%" fill="url(#summary)" />
        </Svg>
      </View>
      <View style={styles.between}>
        <AppText variant="strong" style={[styles.flex, { color: palette.heroInk }]}>{dateRangeLabel(start, end)}</AppText>
        <Dropdown compact label="Budget period" options={budgetCadences} value={cadence} onChoose={onChooseCadence} />
      </View>
      {limit === null || partialBudget ? <View style={{ gap: space.sm }}>
        <AppText variant="supporting" style={{ color: palette.heroMuted }}>{partialBudget
          ? 'Budget is missing for part of this period. Remaining balance is unavailable.'
          : 'Set a budget to see what you have left for this period.'}</AppText>
        {limit === null && <Button label="Set budget" onPress={onSetBudget} />}
      </View> : <View style={{ alignItems: 'center', gap: space.xs }}>
        {diameter >= 116 && <View style={{ width: diameter, height: diameter, alignItems: 'center', justifyContent: 'center' }}>
          <BudgetRing diameter={diameter} share={share} />
          {centerFits && <RingLabel remaining={amount} share={share} overspent={overspent} estimated={estimated} width={centerWidth} />}
        </View>}
        {(!centerFits || diameter < 116) && <RingLabel remaining={amount} share={share} overspent={overspent} estimated={estimated} />}
      </View>}
      <View style={[widget.budgetTotals, { borderColor: palette.line }]}>
        <View style={styles.flex}><BudgetFigure label="Spent" amount={spent} /></View>
        {limit !== null && <View style={[styles.flex, widget.budgetLimit, { borderColor: palette.line }]}>
          <BudgetFigure label={partialBudget ? 'Partial budget' : estimated ? 'Estimated limit' : 'Budget limit'} amount={limit} />
        </View>}
      </View>
      {allowance && limit !== null && !partialBudget && <View style={styles.between}>
        <AppText variant="supporting" style={[styles.flex, { color: palette.heroMuted }]}>Suggested daily allowance</AppText>
        <AppText variant="strong" accessibilityLabel={`${money(allowance.amount)} per day for ${allowance.days} ${allowance.days === 1 ? 'day' : 'days'}`}
          style={{ color: palette.heroInk, maxWidth: '46%', textAlign: 'right', fontVariant: ['tabular-nums'] }}>{money(allowance.amount)}</AppText>
      </View>}
    </View>
  );
}

function RingLabel({ remaining, share, overspent, estimated, width }: {
  remaining: string; share: number; overspent: boolean; estimated: boolean; width?: number;
}) {
  const { palette } = useTheme();
  const label = estimated ? 'Est. budget remaining' : 'Budget remaining';
  const centered = width !== undefined;
  return <View style={{ alignItems: 'center', width }}>
    <AppText variant="supporting" style={[styles.centerText, { color: palette.heroMuted }]}>{label}</AppText>
    <AppText variant="amount" accessibilityLabel={`${label}, ${remaining}`} adjustsFontSizeToFit={centered}
      minimumFontScale={0.5} numberOfLines={centered ? 1 : undefined}
      style={[styles.centerText, { alignSelf: 'stretch', color: palette.heroInk }]}>{remaining}</AppText>
    <AppText variant="meta" tone={overspent ? 'caution' : 'accent'} style={styles.centerText}>
      {overspent ? 'Limit exceeded' : `${Math.round(share * 100)}% of limit left`}
    </AppText>
  </View>;
}

function BudgetRing({ diameter, share }: { diameter: number; share: number }) {
  const { palette } = useTheme();
  const { size, center, radius: ringRadius, stroke, glossRadius } = progressRing;
  const circumference = 2 * Math.PI * ringRadius;
  const glossLength = 2 * Math.PI * glossRadius;
  return <Svg style={StyleSheet.absoluteFill} width={diameter} height={diameter} viewBox={`0 0 ${size} ${size}`} accessible={false} importantForAccessibility="no-hide-descendants">
    <Defs><LinearGradient id="ring" x1="5%" y1="10%" x2="100%" y2="100%"><Stop offset="0" stopColor={palette.ringA} /><Stop offset="1" stopColor={palette.ringB} /></LinearGradient></Defs>
    <ProgressRingTrack />
    {share > 0 && <Circle cx={center} cy={center} r={ringRadius} fill="none" stroke="url(#ring)" strokeWidth={stroke} strokeLinecap="round"
      strokeDasharray={`${circumference * share} ${circumference}`} rotation={-90} originX={center} originY={center} />}
    {share > 0 && <Circle cx={center} cy={center} r={glossRadius} fill="none" stroke={palette.ringGloss} opacity={0.62} strokeWidth={1.5} strokeLinecap="round"
      strokeDasharray={`${glossLength * Math.min(share * 0.66, 0.22)} ${glossLength}`} rotation={-89} originX={center} originY={center} />}
  </Svg>;
}

function BudgetFigure({ label, amount }: { label: string; amount: number }) {
  const { palette } = useTheme();
  return <View style={{ gap: space.xxs }}>
    <AppText variant="meta" style={{ color: palette.heroMuted }}>{label}</AppText>
    <AppText variant="strong" style={{ color: palette.heroInk, fontVariant: ['tabular-nums'] }}>{money(amount)}</AppText>
  </View>;
}

export function CategoryProgress({ category, amount, spending }: {
  category: CategoryKey; amount: number; spending: number;
}) {
  const { palette } = useTheme();
  const { category: findCategory } = useLedger();
  const share = spending > 0 ? Math.round(amount / spending * 100) : 0;
  return <View style={{ gap: space.xs, padding: space.md }}>
    <View style={styles.between}>
      <View style={[styles.inline, styles.flex]}><CategoryIcon category={category} size={30} />
        <AppText variant="supporting" style={styles.flex}>{findCategory(category).label}</AppText></View>
      <View style={{ maxWidth: '58%', alignItems: 'flex-end' }}>
        <AppText variant="supporting" style={{ fontVariant: ['tabular-nums'], textAlign: 'right' }}>
          {money(amount)} <AppText variant="meta" tone="muted">· {share === 0 && amount > 0 ? '<1' : share}%</AppText>
        </AppText>
      </View>
    </View>
    <View style={{ height: 6, borderRadius: radius.round, backgroundColor: palette.track }} accessibilityElementsHidden importantForAccessibility="no">
      <View style={{ width: `${spending > 0 ? amount / spending * 100 : 0}%`, height: 6, borderRadius: radius.round, backgroundColor: categoryAppearance(findCategory(category), palette).fill }} />
    </View>
  </View>;
}

export function ExpenseList({ expenses }: { expenses: Expense[] }) {
  return <Surface padded={false}>{expenses.map((item, index) => <View key={item.id}>
    {index > 0 && <Divider />}
    <ExpenseRow item={item} />
  </View>)}</Surface>;
}

export function ExpenseRow({ item }: { item: Expense }) {
  const { palette } = useTheme();
  const router = useRouter();
  const { width, fontScale } = useWindowDimensions();
  const compact = (width - 32) / fontScale < 255;
  const { category: findCategory } = useLedger();
  const category = findCategory(item.category).label;
  const details = `${item.merchant} · ${dateText(item.date)}`;
  return (
    <Action accessibilityLabel={`${category}, ${details}, ${money(item.amount, true)}`} accessibilityHint="Opens Edit expense"
      onPress={() => router.push({ pathname: '/expense', params: { id: item.id } })} style={widget.expense}>
      <CategoryIcon category={item.category} />
      <View style={[styles.flex, { gap: space.xxs }]}>
        <AppText variant="strong" numberOfLines={1} ellipsizeMode="tail">{category}</AppText>
        <View style={[styles.inline, { gap: space.xxs }]}>
          <AppText variant="supporting" tone="muted" numberOfLines={1} ellipsizeMode="tail" style={{ flexShrink: 1 }}>{item.merchant}</AppText>
          <AppText variant="meta" tone="muted" numberOfLines={1}>· {dateText(item.date)}</AppText>
        </View>
        {compact && <AppText variant="strong" style={type.figure}>{money(item.amount, true)}</AppText>}
      </View>
      {!compact && <AppText variant="strong" style={{ maxWidth: '45%', textAlign: 'right', fontVariant: ['tabular-nums'] }}>{money(item.amount, true)}</AppText>}
      <Icon name="chevron-right" color={palette.muted} size={16} />
    </Action>
  );
}

const widget = StyleSheet.create({
  hero: { borderRadius: radius.hero, borderWidth: StyleSheet.hairlineWidth, padding: space.md, gap: space.sm, overflow: 'hidden' },
  budgetTotals: { flexDirection: 'row', gap: space.sm, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: space.sm },
  budgetLimit: { borderLeftWidth: StyleSheet.hairlineWidth, paddingLeft: space.sm },
  expense: { flexDirection: 'row', alignItems: 'center', minHeight: 72, paddingHorizontal: space.md, paddingVertical: space.sm, gap: space.sm },
});
