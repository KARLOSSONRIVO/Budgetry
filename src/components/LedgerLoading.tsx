import { useEffect, useState } from 'react';
import { Animated, View, useWindowDimensions } from 'react-native';
import { useTheme } from '../theme/ThemeProvider';
import { motion, radius, space } from '../theme/tokens';
import { progressRing } from './TrackerWidgets';
import { AppText, Surface, styles } from './ui';

export function LedgerLoading() {
  const { palette, reducedMotion } = useTheme();
  const [opacity] = useState(() => new Animated.Value(1));
  const { width } = useWindowDimensions();
  useEffect(() => {
    if (reducedMotion) { opacity.setValue(1); return; }
    const pulse = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.5, duration: motion.pulse, useNativeDriver: true, isInteraction: false }),
      Animated.timing(opacity, { toValue: 1, duration: motion.pulse, useNativeDriver: true, isInteraction: false }),
    ]));
    pulse.start();
    return () => pulse.stop();
  }, [opacity, reducedMotion]);

  const circle = Math.max(0, Math.min(progressRing.diameter, width - 80));
  const block = (width: number | `${number}%`, height: number) =>
    <View style={{ width, height, borderRadius: radius.input, backgroundColor: palette.skeleton }} />;
  return <View accessible accessibilityLabel="Loading records" accessibilityState={{ busy: true }}
    accessibilityLiveRegion="polite" style={{ gap: space.md }}>
    <AppText variant="supporting" tone="muted">Loading records…</AppText>
    <Animated.View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ opacity, gap: space.md }}>
      <Surface style={{ gap: space.sm }}>
        <View style={styles.between}>{block('42%', 16)}{block(104, space.touch)}</View>
        <View style={{ width: circle, height: circle, alignSelf: 'center', borderRadius: radius.round,
          borderWidth: progressRing.stroke, borderColor: palette.skeleton }} />
        <View style={styles.between}>{block('35%', 28)}{block('35%', 28)}</View>
        {block('76%', 12)}
      </Surface>
      <Surface padded={false} style={{ backgroundColor: palette.skeletonHighlight }}>
        {[0, 1, 2].map(index => <View key={index} style={[styles.inline, { margin: space.md, marginVertical: space.sm, minHeight: 48 }]}>
          <View style={{ width: 42, height: 42, borderRadius: radius.round, backgroundColor: palette.skeleton }} />
          <View style={[styles.flex, { gap: space.xs }]}>{block('70%', 13)}{block('42%', 9)}</View>
          {block(48, 13)}
        </View>)}
      </Surface>
    </Animated.View>
  </View>;
}
