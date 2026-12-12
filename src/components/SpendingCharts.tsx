import { Fragment, useId, useState, type ReactNode } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Rect, Stop } from 'react-native-svg';
import { dateText, money, sumCategories, type CategoryKey, type Expense } from '../local/model';
import { useLedger } from '../local/ledger';
import { spendingAxisMaximum, spendingSeries, type DateRange } from '../local/spendingSeries';
import { useTheme } from '../theme/ThemeProvider';
import { categoryAppearance } from '../theme/categoryColors';
import { radius, space, type } from '../theme/tokens';
import { ProgressRingTrack, progressRing } from './TrackerWidgets';
import { categoryIconName } from './categoryIcons';
import { Action, AppText, Divider, Icon, Surface, styles } from './ui';

const chartHeight = 112;
const compactPeso = new Intl.NumberFormat('en-PH', {
  style: 'currency', currency: 'PHP', notation: 'compact', maximumFractionDigits: 1,
});
const axisMoney = (amount: number) => amount >= 10000000 ? compactPeso.format(amount / 100) : money(amount);

export function SpendingTrend({ expenses, range, title = 'Spending over time', summary }: {
  expenses: Expense[]; range: DateRange; title?: string; summary?: ReactNode;
}) {
  const { palette } = useTheme();
  const { weekStart } = useLedger();
  const { fontScale } = useWindowDimensions();
  const [plotWidth, setPlotWidth] = useState(0);
  const [showValues, setShowValues] = useState(false);
  const gradient = useId();
  const { buckets, label } = spendingSeries(expenses, range, weekStart);
  const partialWeeks = buckets[0]?.start < range.start || buckets[buckets.length - 1]?.end > range.end;
  const maximum = spendingAxisMaximum(Math.max(0, ...buckets.map(bucket => bucket.amount)));
  const ticks = maximum % 2 === 0 ? [maximum, maximum / 2, 0] : [maximum, 0];
  const inset = type.meta.lineHeight / 2 * fontScale;
  const plotHeight = chartHeight + inset * 2;
  const position = (amount: number) => inset + chartHeight * (1 - amount / maximum);
  const slot = plotWidth / Math.max(1, buckets.length);
  const barWidth = Math.min(24, slot * 0.52);
  const acrossYears = range.start.slice(0, 4) !== range.end.slice(0, 4);
  const dateLabel = (date: string) => dateText(date, acrossYears
    ? { month: 'short', day: 'numeric', year: 'numeric' } : undefined);

  return <Surface style={{ gap: space.xs, paddingBottom: maximum > 0 ? space.xxs : space.md, overflow: summary ? 'hidden' : undefined }}>
    {summary && <>
      <Svg pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill} width="100%" height="100%">
        <Defs><LinearGradient id={gradient + '-surface'} x1="0" x2="80%" y1="0" y2="100%">
          <Stop offset="0" stopColor={palette.raised} />
          <Stop offset="0.85" stopColor={palette.surface} />
        </LinearGradient></Defs>
        <Rect width="100%" height="100%" fill={`url(#${gradient}-surface)`} />
      </Svg>
      {summary}
    </>}
    <View style={styles.between}>
      <AppText variant={summary ? 'strong' : 'heading'} accessibilityRole="header" style={styles.flex}>{title}</AppText>
      {summary && maximum > 0 && <AppText variant="meta" tone="muted" style={local.chartLabel}>{label}</AppText>}
    </View>
      {maximum === 0 ? <AppText variant="supporting" tone="muted">No spending to chart in this period.</AppText> : <>
        {!summary && <AppText variant="meta" tone="muted">{label} · PHP</AppText>}
        <View style={local.plotRow}>
          <View style={[local.axis, { height: plotHeight }]}>
            {ticks.map(amount => <AppText key={amount} variant="meta" tone="muted" style={local.axisAmount}>{axisMoney(amount)}</AppText>)}
          </View>
          <View style={styles.flex}>
            <View onLayout={event => setPlotWidth(event.nativeEvent.layout.width)} style={{ height: plotHeight }}
              accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {plotWidth > 0 && <Svg width={plotWidth} height={plotHeight}>
                {summary && <Defs><LinearGradient id={gradient + '-bars'} x1="0" x2="0" y1="0" y2="100%">
                  <Stop offset="0" stopColor={palette.accent} />
                  <Stop offset="1" stopColor={palette.ringB} />
                </LinearGradient></Defs>}
                {ticks.map(amount => <Line key={amount} x1={0} x2={plotWidth} y1={position(amount)} y2={position(amount)}
                  stroke={amount === 0 ? palette.control : palette.line} strokeDasharray={amount === 0 ? undefined : '3 4'} />)}
                {buckets.map((bucket, index) => {
                  const height = bucket.amount / maximum * chartHeight;
                  return height > 0 && <Rect key={bucket.start} x={(index + 0.5) * slot - barWidth / 2} y={position(bucket.amount)}
                    width={barWidth} height={height} rx={Math.min(4, height / 2)}
                    fill={summary ? `url(#${gradient}-bars)` : palette.accent} />;
                })}
              </Svg>}
            </View>
            <View style={styles.between}>
              <AppText variant="meta" tone="muted" style={styles.flex}>{dateLabel(range.start)}</AppText>
              {range.end !== range.start && <AppText variant="meta" tone="muted" style={[styles.flex, local.alignRight]}>{dateLabel(range.end)}</AppText>}
            </View>
          </View>
        </View>
        <Divider />
        <Action accessibilityState={{ expanded: showValues }} onPress={() => setShowValues(previous => !previous)}
          style={local.valuesAction}>
          <Icon name="list" size={16} />
          <AppText variant="supporting" tone="accent" style={styles.flex}>{showValues ? 'Hide chart values' : 'Show chart values'}</AppText>
          <Icon name={showValues ? 'chevron-up' : 'chevron-down'} size={16} />
        </Action>
        {showValues && <View>
          {partialWeeks && <AppText variant="meta" tone="muted">Only spending within the selected dates is included.</AppText>}
          {buckets.map(bucket => <View key={bucket.start}>
            <Divider />
            <View style={[styles.between, local.valueRow]}>
              <AppText variant="supporting" style={styles.flex}>{bucket.start === bucket.end
                ? dateLabel(bucket.start) : `${dateLabel(bucket.start)} – ${dateLabel(bucket.end)}`}</AppText>
              <AppText variant="supporting" style={local.amount}>{money(bucket.amount)}</AppText>
            </View>
          </View>)}
        </View>}
      </>}
  </Surface>;
}

type CategorySlice = { key: CategoryKey; amount: number; share: number; offset: number };

function categorySlices(expenses: Expense[]) {
  const rows = sumCategories(expenses).filter(item => item.amount > 0).sort((a, b) => b.amount - a.amount);
  const spent = rows.reduce((sum, row) => sum + row.amount, 0);
  let offset = 0;
  const slices = rows.map(row => {
    const share = row.amount / spent;
    const slice = { ...row, share, offset };
    offset += share;
    return slice;
  });
  return { spent, slices };
}

const shareText = (share: number) => share < 0.01 ? '<1%' : Math.round(share * 100) + '%';

function CategoryRing({ slices, diameter, children }: {
  slices: CategorySlice[]; diameter: number; children?: ReactNode;
}) {
  const { palette } = useTheme();
  const { category } = useLedger();
  const gradient = useId();
  const { size, center, radius: ringRadius, stroke } = progressRing;
  const circumference = 2 * Math.PI * ringRadius;
  const glossCircumference = 2 * Math.PI * progressRing.glossRadius;
  const iconSize = Math.floor(diameter * 13 / progressRing.diameter);
  const distance = diameter * ringRadius / size;
  return <View style={[local.ringCenter, { width: diameter, height: diameter }]}>
    <Svg style={StyleSheet.absoluteFill} width={diameter} height={diameter} viewBox={`0 0 ${size} ${size}`}
      accessible={false} importantForAccessibility="no-hide-descendants">
        <Defs>{slices.map(({ key }) => <LinearGradient key={key} id={`${gradient}-${key}`} x1="5%" y1="10%" x2="100%" y2="100%">
          <Stop offset="0" stopColor={categoryAppearance(category(key), palette).fill} />
          <Stop offset="1" stopColor={categoryAppearance(category(key), palette).fill} stopOpacity={0.84} />
        </LinearGradient>)}</Defs>
        <ProgressRingTrack />
      {slices.map(({ key, share, offset }) => {
        const length = share * circumference;
        const rounded = length >= 46;
        const gap = slices.length === 1 ? 0 : rounded ? stroke + 4 : Math.min(4, length * 0.3);
        const start = offset + gap / 2 / circumference;
        const span = (length - gap) / circumference;
        return <Fragment key={key}>
          <Circle cx={center} cy={center} r={ringRadius} fill="none"
            stroke={`url(#${gradient}-${key})`} strokeWidth={stroke}
            strokeLinecap={rounded ? 'round' : 'butt'} rotation={-90} originX={center} originY={center}
            strokeDasharray={slices.length === 1 ? undefined : [length - gap, circumference]} strokeDashoffset={-start * circumference} />
          {rounded && <Circle cx={center} cy={center} r={progressRing.glossRadius} fill="none" stroke={palette.ringGloss} opacity={0.5}
            strokeWidth={1.5} strokeLinecap="round" rotation={-90} originX={center} originY={center}
            strokeDasharray={[Math.min(span * 0.32, 0.22) * glossCircumference, glossCircumference]}
            strokeDashoffset={-(start + span * 0.08) * glossCircumference} />}
        </Fragment>;
      })}
    </Svg>
    {slices.filter(({ share }) => share * circumference >= 34).map(({ key, share, offset }) => {
      const angle = (offset + share / 2) * 2 * Math.PI - Math.PI / 2;
      return <View key={key} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={{ position: 'absolute', left: diameter / 2 + Math.cos(angle) * distance - iconSize / 2,
          top: diameter / 2 + Math.sin(angle) * distance - iconSize / 2 }}>
        <Icon name={categoryIconName(category(key).label)} color={categoryAppearance(category(key), palette).onFill} size={iconSize} />
      </View>;
    })}
    {children}
  </View>;
}

export const expenseLegendWidth = 84;

export function ExpenseCategoryCard({ expenses, periodControl }: { expenses: Expense[]; periodControl: ReactNode }) {
  const { fontScale } = useWindowDimensions();
  const { palette } = useTheme();
  const { category } = useLedger();
  const [width, setWidth] = useState(318);
  const { spent, slices } = categorySlices(expenses);
  const amount = money(spent);
  const diameter = Math.min(progressRing.diameter, width);
  const sideBySide = width >= diameter + space.sm + expenseLegendWidth * fontScale;
  const amountVariant = amount.length <= 8 ? 'amount' : 'figure';
  const totalFits = fontScale <= 1.25 && amount.length * (amountVariant === 'amount' ? 17 : 11) * fontScale <= diameter * 0.68;
  const total = <View style={local.ringTotal}>
    <AppText variant="meta" tone="muted" style={styles.centerText}>Total spent</AppText>
    <AppText variant={amountVariant} style={styles.centerText}>{amount}</AppText>
    <AppText variant="meta" tone="muted" style={styles.centerText}>{expenses.length} {expenses.length === 1 ? 'expense' : 'expenses'}</AppText>
  </View>;
  return <Surface style={{ gap: space.sm }}>
    <View style={styles.between}>
      <View style={styles.flex}>
        <AppText variant="strong" accessibilityRole="header">Spending by category</AppText>
      </View>
      {periodControl}
    </View>
    {(spent === 0 || !totalFits) && total}
    {spent > 0 && <View onLayout={event => setWidth(event.nativeEvent.layout.width)}
      style={[local.categoryChart, sideBySide && local.categoryChartRow]}>
      <CategoryRing slices={slices} diameter={diameter}>{totalFits && total}</CategoryRing>
      <View style={[local.categoryLegend, sideBySide ? styles.flex : local.categoryLegendBelow]}>
        {slices.map(({ key, amount: categoryAmount, share }) => <View key={key} accessible
          accessibilityLabel={category(key).label + ', ' + money(categoryAmount) + ', ' + shareText(share) + ' of spending'} style={styles.inline}>
          <View style={[local.swatch, { backgroundColor: categoryAppearance(category(key), palette).fill }]} />
          <AppText variant="supporting" style={{ flexShrink: 1 }}>{category(key).label}</AppText>
        </View>)}
      </View>
    </View>}
  </Surface>;
}

export const reportRingDiameter = 176;
export const reportLegendWidth = 126;

export function CategoryShares({ expenses, children }: { expenses: Expense[]; children?: ReactNode }) {
  const { palette } = useTheme();
  const { category } = useLedger();
  const { fontScale } = useWindowDimensions();
  const [width, setWidth] = useState(318);
  const { spent, slices } = categorySlices(expenses);
  const diameter = Math.min(reportRingDiameter, width);
  const lead = slices[0];
  const labelFits = fontScale <= 1.25 && diameter >= 150;
  const sideBySide = labelFits && width >= diameter + space.sm + reportLegendWidth * fontScale;
  const leader = lead && <View accessible accessibilityLabel={`Top category, ${category(lead.key).label}, ${shareText(lead.share)} of spending`}
    style={local.ringTotal}>
    <AppText variant="meta" tone="muted" style={styles.centerText}>Top category</AppText>
    <AppText variant="amount" style={styles.centerText}>{shareText(lead.share)}</AppText>
    <AppText variant="supporting" style={styles.centerText}>{category(lead.key).label}</AppText>
  </View>;
  return <Surface style={{ gap: space.sm }}>
    <AppText variant="heading" accessibilityRole="header">Spending by category</AppText>
    {spent === 0 ? <AppText variant="supporting" tone="muted">No category spending in this period.</AppText> :
      <View onLayout={event => setWidth(event.nativeEvent.layout.width)}
        style={[local.categoryChart, sideBySide && local.categoryChartRow]}>
        {!labelFits && leader}
        <CategoryRing slices={slices} diameter={diameter}>{labelFits && leader}</CategoryRing>
        <View style={sideBySide ? styles.flex : local.stretch}>
          {slices.map(({ key, amount, share }, index) => <View key={key}>
            {index > 0 && <Divider />}
            <View accessible accessibilityLabel={`${category(key).label}, ${money(amount)}, ${shareText(share)} of spending`}
              style={[styles.inline, local.categoryRow]}>
              <View style={[local.swatch, { backgroundColor: categoryAppearance(category(key), palette).fill }]} />
              <View style={styles.flex}>
                <AppText variant="supporting">{category(key).label}</AppText>
                <AppText variant="meta" tone="muted" style={local.categoryValue}>{money(amount)}</AppText>
              </View>
              <AppText variant="meta" tone="muted" style={local.amount}>{shareText(share)}</AppText>
            </View>
          </View>)}
        </View>
      </View>}
    {children && <><Divider />{children}</>}
  </Surface>;
}

const local = StyleSheet.create({
  plotRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.xs },
  axis: { justifyContent: 'space-between', alignItems: 'flex-end' },
  axisAmount: { includeFontPadding: false, fontVariant: ['tabular-nums'] },
  alignRight: { textAlign: 'right' },
  valuesAction: { minHeight: space.touch, flexDirection: 'row', alignItems: 'center', gap: space.xs },
  chartLabel: { maxWidth: '40%', textAlign: 'right' },
  amount: { maxWidth: '56%', textAlign: 'right', fontVariant: ['tabular-nums'] },
  valueRow: { paddingVertical: space.sm },
  ringCenter: { alignItems: 'center', justifyContent: 'center' },
  ringTotal: { alignItems: 'center', justifyContent: 'center', maxWidth: '100%' },
  categoryChart: { alignItems: 'center', gap: space.sm },
  categoryChartRow: { flexDirection: 'row' },
  categoryLegend: { gap: space.sm },
  categoryLegendBelow: { alignSelf: 'stretch', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  swatch: { width: 6, height: 6, borderRadius: radius.round },
  stretch: { alignSelf: 'stretch' },
  categoryValue: { fontVariant: ['tabular-nums'] },
  categoryRow: { paddingVertical: space.xxs },
});
