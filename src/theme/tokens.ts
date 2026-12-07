import type { TextStyle } from 'react-native';

export const brand = { green: '#1B8366', leaf: '#57C478', yellow: '#FFDD0E', gold: '#E9AE0B' };

export const light = {
  background: '#F4F7F4', surface: '#FFFFFF', raised: '#ECF4EF', field: '#EEF3EF',
  savingsBadgeSurface: '#EEF3EF', savingsBadgeInk: '#166C53',
  toastSurface: '#FFFFFF', toastMaterial: 'rgba(255,255,255,0.87)',
  line: '#DFE8E1', control: '#C5D3CA', ink: '#13261E', muted: '#4E655A',
  action: '#12634D', onAction: '#FFFFFF', accent: '#166C53', selected: '#DDEFE5',
  nav: 'rgba(255,255,255,0.97)', scrim: 'rgba(12,27,20,0.48)',
  heroA: '#E9F6EE', heroB: '#D8EDE2', heroInk: '#133E30', heroMuted: '#325D4C',
  track: '#C7DCD0', ringA: '#2BA47A', ringB: '#10543F', ringGloss: '#B8F3CE',
  danger: '#AE3636', dangerSurface: '#FCEAE7', caution: '#694B02', cautionSurface: '#F7E7B0',
  skeleton: '#DCE7DF', skeletonHighlight: '#EBF1ED',
  category: { groceries: ['#DDF1E3', '#236644'], dining: ['#F7E9D4', '#795019'], transport: ['#E0EDF7', '#2F5F86'], home: ['#ECE5F5', '#624781'], other: ['#E8ECE9', '#4E655A'] },
  expenseShares: { groceries: [brand.leaf, '#111111'], dining: [brand.gold, '#111111'], transport: [brand.green, '#FFFFFF'], home: ['#9FD8C5', '#111111'], other: ['#777777', '#111111'] },
};

export type Palette = typeof light;

export const dark: Palette = {
  background: '#000000', surface: '#141414', raised: '#1C1C1C', field: '#1C1C1C',
  savingsBadgeSurface: '#DDEFE5', savingsBadgeInk: '#166C53',
  toastSurface: '#2B2E2C', toastMaterial: 'rgba(43,46,44,0.88)',
  line: '#292929', control: '#696969', ink: '#F5F5F5', muted: '#B3B3B3',
  action: brand.leaf, onAction: '#111111', accent: brand.leaf, selected: '#252525',
  nav: '#141414', scrim: 'rgba(0,0,0,0.65)',
  heroA: '#1A1A1A', heroB: '#111111', heroInk: '#F5F5F5', heroMuted: '#B8B8B8',
  track: '#292929', ringA: brand.leaf, ringB: brand.green, ringGloss: '#B8F3CE',
  danger: '#FFB1A7', dangerSurface: '#402629', caution: brand.yellow, cautionSurface: '#3F311D',
  skeleton: '#2A2A2A', skeletonHighlight: '#3C3C3C',
  category: { groceries: ['#242424', brand.leaf], dining: ['#242424', brand.yellow], transport: ['#242424', '#84CDB7'], home: ['#242424', brand.gold], other: ['#242424', '#C8C8C8'] },
  expenseShares: light.expenseShares,
};

export const space = { xxs: 4, xs: 8, sm: 12, md: 16, gutter: 20, lg: 24, xl: 32, xxl: 40, touch: 48, control: 52 };
export const radius = { input: 12, card: 16, hero: 24, round: 999 };
export const motion = { press: 120, pulse: 650, reveal: 360, revealPreparation: 380 };
export const elevation = {
  floating: { shadowColor: '#10251A', shadowOpacity: 0.15, shadowOffset: { width: 0, height: 5 }, shadowRadius: 9, elevation: 4 },
  sheet: { shadowColor: '#10251A', shadowOpacity: 0.2, shadowOffset: { width: 0, height: 10 }, shadowRadius: 22, elevation: 9 },
};

export const type = {
  title: { fontSize: 24, lineHeight: 32, fontWeight: '700', letterSpacing: -0.6 },
  heading: { fontSize: 20, lineHeight: 28, fontWeight: '600', letterSpacing: -0.35 },
  amount: { fontSize: 32, lineHeight: 40, fontWeight: '700', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  entry: { fontSize: 40, lineHeight: 48, fontWeight: '700', letterSpacing: -1.2, fontVariant: ['tabular-nums'] },
  figure: { fontSize: 20, lineHeight: 28, fontWeight: '600', fontVariant: ['tabular-nums'] },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  strong: { fontSize: 16, lineHeight: 24, fontWeight: '600' },
  supporting: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  meta: { fontSize: 12, lineHeight: 16, fontWeight: '500' },
} satisfies Record<string, TextStyle>;
