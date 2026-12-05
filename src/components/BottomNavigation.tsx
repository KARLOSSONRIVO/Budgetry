import { Tabs, useRouter } from 'expo-router';
import { useEffect, useState, type ComponentProps } from 'react';
import { Keyboard, Platform, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { elevation, radius, space } from '../theme/tokens';
import { Action, AppText, Icon, type IconName } from './ui';

const destinations: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Overview', icon: 'pie-chart' },
  expenses: { label: 'Expenses', icon: 'list' },
  reports: { label: 'Reports', icon: 'bar-chart-2' },
  settings: { label: 'Settings', icon: 'settings' },
};

type BottomTabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

export function BottomNavigation({ state, navigation }: BottomTabBarProps) {
  const { palette } = useTheme();
  const { bottom, left, right } = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const router = useRouter();
  const [keyboardVisible, setKeyboardVisible] = useState(() => Keyboard.isVisible());
  useEffect(() => {
    const show = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener(Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide', () => setKeyboardVisible(false));
    return () => { show.remove(); hide.remove(); };
  }, []);

  if (keyboardVisible) return null;

  const renderTab = (route: typeof state.routes[number]) => {
    const item = destinations[route.name];
    if (!item) return null;
    const selected = state.routes[state.index].key === route.key;
    return (
      <Action key={route.key} accessibilityRole="tab" accessibilityLabel={item.label} accessibilityState={{ selected }}
        onPress={() => {
          const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!selected && !event.defaultPrevented) navigation.navigate(route.name, route.params);
        }} style={styles.tab}>
        <View style={styles.tabContent}>
          {selected && <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.activePill, { backgroundColor: palette.selected }]} />}
          <Icon name={item.icon} size={20} color={selected ? palette.accent : palette.muted} />
          <AppText variant="meta" tone={selected ? 'accent' : 'muted'} style={[styles.label, selected && styles.activeLabel]}>{item.label}</AppText>
        </View>
      </Action>
    );
  };
  return (
    <View pointerEvents="box-none" style={styles.nav}>
      <View pointerEvents="box-none" style={[styles.safeDock, {
        paddingBottom: bottom + space.xs, paddingLeft: left + space.sm, paddingRight: right + space.sm,
      }]}>
        <View pointerEvents="box-none" style={[styles.entries, { minHeight: fontScale > 1.6 ? 102 : 84 }]}>
          <View pointerEvents="none" style={[styles.bar, { backgroundColor: Platform.OS === 'ios' ? palette.nav : palette.surface, borderColor: palette.line }]} />
          {state.routes.slice(0, 2).map(renderTab)}
          <View pointerEvents="box-none" style={styles.addSlot}>
            <Action accessibilityLabel="Add expense" onPress={() => router.push('/expense')}
              style={[styles.addButton, { backgroundColor: palette.action, borderColor: palette.background }]}>
              <Icon name="plus" size={26} color={palette.onAction} />
            </Action>
          </View>
          {state.routes.slice(2, 4).map(renderTab)}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  nav: { position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center' },
  safeDock: { width: '100%', alignItems: 'center' },
  bar: { position: 'absolute', top: 20, bottom: 0, left: 0, right: 0, borderRadius: radius.hero, borderWidth: 1 },
  entries: { width: '100%', maxWidth: 600, flexDirection: 'row', alignItems: 'stretch', justifyContent: 'center', paddingTop: 20, paddingHorizontal: space.xxs },
  tab: { flex: 1, minWidth: 0, minHeight: space.touch, justifyContent: 'center', paddingVertical: space.xxs, paddingHorizontal: 1 },
  tabContent: { minHeight: 48, alignItems: 'center', justifyContent: 'center', gap: space.xxs, paddingVertical: space.xxs },
  activePill: { borderRadius: radius.card },
  label: { textAlign: 'center' },
  activeLabel: { fontWeight: '700' },
  addSlot: { width: 56, alignItems: 'center', marginTop: -20, zIndex: 1 },
  addButton: { position: 'absolute', top: 0, width: 54, height: 54, borderRadius: radius.round, borderWidth: 2, alignItems: 'center', justifyContent: 'center', ...elevation.floating },
});
