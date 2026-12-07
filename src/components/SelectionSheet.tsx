import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Modal, PanResponder, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { space } from '../theme/tokens';
import { Action, AppText, Divider, Icon, IconButton, styles, type IconName } from './ui';

export function Sheet({ title, children, footer, onClose }: {
  title: string; children: ReactNode; footer?: ReactNode; onClose: () => void;
}) {
  const { palette, reducedMotion } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const titleRef = useRef<View>(null);
  const focusFrame = useRef<number | undefined>(undefined);
  const [offset] = useState(() => new Animated.Value(0));
  const pan = useMemo(() => {
    const settle = (toValue: number, velocity: number, dismiss = false) => {
      if (reducedMotion) { offset.setValue(toValue); if (dismiss) onClose(); return; }
      Animated.spring(offset, { toValue, velocity, stiffness: 340, damping: 38, mass: 1, useNativeDriver: true })
        .start(({ finished }) => { if (dismiss && finished) onClose(); });
    };
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_, { dx, dy }) => dy > 8 && dy > Math.abs(dx),
      onPanResponderGrant: () => offset.stopAnimation(),
      onPanResponderMove: (_, { dy }) => offset.setValue(Math.max(0, dy)),
      onPanResponderRelease: (_, { dy, vy }) => {
        const travel = Math.max(0, dy) + Math.max(0, vy) * 120;
        settle(travel > 115 ? height : 0, vy * 1000, travel > 115);
      },
      onPanResponderTerminate: () => settle(0, 0),
    });
  }, [height, offset, onClose, reducedMotion]);
  useEffect(() => () => { if (focusFrame.current !== undefined) cancelAnimationFrame(focusFrame.current); }, []);
  return (
    <Modal transparent visible animationType={reducedMotion ? 'none' : 'slide'} onRequestClose={onClose}
      onShow={() => { focusFrame.current = requestAnimationFrame(() => {
        if (titleRef.current) AccessibilityInfo.sendAccessibilityEvent(titleRef.current, 'focus');
      }); }}>
      <View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center', backgroundColor: palette.scrim }}>
        <Action onPress={onClose} accessibilityLabel="Dismiss sheet" style={StyleSheet.absoluteFill} />
        <Animated.View accessibilityViewIsModal style={[styles.modal, { width: '100%', maxWidth: 560, maxHeight: height * 0.85, paddingBottom: Math.max(bottom, space.gutter), backgroundColor: palette.surface, transform: [{ translateY: offset }] }]}>
          <View {...pan.panHandlers} accessible={false} importantForAccessibility="no" style={{ alignItems: 'center', justifyContent: 'center', height: 24, marginTop: -12, marginBottom: -12 }}>
            <View style={{ height: 4, width: 34, borderRadius: 2, backgroundColor: palette.control }} />
          </View>
          <View style={styles.between}>
            <View accessible accessibilityRole="header" accessibilityLabel={title} ref={titleRef} style={styles.flex}>
              <AppText variant="heading">{title}</AppText>
            </View>
            <IconButton name="x" label="Close sheet" onPress={onClose} />
          </View>
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={{ gap: space.xs }}>{children}</ScrollView>
          {footer}
        </Animated.View>
      </View>
    </Modal>
  );
}

export function SelectionSheet<T extends string>({ title, items, selected, label, iconFor, colorFor, onSelect, onClose }: {
  title: string; items: readonly T[]; selected?: T; label: (value: T) => string; onSelect: (item: T) => void; onClose: () => void;
  iconFor?: (item: T) => IconName;
  colorFor?: (item: T) => string;
}) {
  return <Sheet title={title} onClose={onClose}>
    {items.map((item, index) => <View key={item}>
      {index > 0 && <Divider />}
      <Action accessibilityState={{ selected: item === selected }} style={styles.menuRow} onPress={() => { onSelect(item); onClose(); }}>
        {iconFor && <Icon name={iconFor(item)} color={colorFor?.(item)} />}
        <AppText style={styles.flex}>{label(item)}</AppText>
        {item === selected && <Icon name="check" />}
      </Action>
    </View>)}
  </Sheet>;
}
