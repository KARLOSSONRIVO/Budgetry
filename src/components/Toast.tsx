import { BlurTargetView, BlurView } from 'expo-blur';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';
import Animated, { cancelAnimation, Easing, FadeIn, FadeInUp, FadeOut, FadeOutUp,
  useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme/ThemeProvider';
import { elevation, space } from '../theme/tokens';
import { Action, AppText, Icon, styles } from './ui';

type Message = { title: string; detail: string };
const Context = createContext<(message: Message) => void>(() => {});
const duration = 1500;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState<Message>();
  const { palette, reducedMotion, resolved } = useTheme();
  const [reduceTransparency, setReduceTransparency] = useState(false);
  const blurTarget = useRef<View>(null);
  const progress = useSharedValue(1);
  const progressStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  const insets = useSafeAreaInsets();
  const solid = reduceTransparency || (Platform.OS === 'android' && Number(Platform.Version) < 31);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let active = true;
    void AccessibilityInfo.isReduceTransparencyEnabled().then(value => {
      if (active) setReduceTransparency(value);
    }).catch(() => { if (active) setReduceTransparency(true); });
    const subscription = AccessibilityInfo.addEventListener('reduceTransparencyChanged', setReduceTransparency);
    return () => { active = false; subscription.remove(); };
  }, []);

  useEffect(() => {
    if (!message) return;
    progress.value = 1;
    if (!reducedMotion) progress.value = withTiming(0, { duration, easing: Easing.linear });
    const timer = setTimeout(() => setMessage(undefined), duration);
    AccessibilityInfo.announceForAccessibility(`${message.title}. ${message.detail}`);
    return () => { clearTimeout(timer); cancelAnimation(progress); };
  }, [message, progress, reducedMotion]);

  return <Context.Provider value={setMessage}>
    <View style={styles.flex}>
      <BlurTargetView ref={blurTarget} style={styles.flex}>{children}</BlurTargetView>
      {message && <View pointerEvents="box-none" style={[local.overlay, {
        top: insets.top + space.sm, left: insets.left + space.md, right: insets.right + space.md,
      }]}>
        <Animated.View entering={reducedMotion ? FadeIn.duration(80)
          : FadeInUp.springify().damping(34).stiffness(260)}
          exiting={reducedMotion ? FadeOut.duration(80) : FadeOutUp.duration(120)}
          style={[local.toast, elevation.floating]}>
          <View style={[local.material, { backgroundColor: solid ? palette.toastSurface : palette.toastMaterial }]}>
            {!solid && <BlurView blurTarget={blurTarget} blurMethod="dimezisBlurViewSdk31Plus"
              tint={resolved === 'dark' ? 'systemMaterialDark' : 'systemMaterialLight'} intensity={45}
              pointerEvents="none" accessible={false} style={StyleSheet.absoluteFill} />}
            <View style={local.content}>
              <View style={[local.success, { backgroundColor: palette.action }]}>
                <Icon name="check" size={21} color={palette.onAction} />
              </View>
              <View accessible accessibilityLabel={`${message.title}. ${message.detail}`} style={styles.flex}>
                <AppText variant="strong" style={local.title}>{message.title}</AppText>
                <AppText variant="supporting" tone="muted" style={local.detail}>{message.detail}</AppText>
              </View>
              <Action accessibilityLabel="Dismiss notification" onPress={() => setMessage(undefined)} style={local.dismiss}>
                <View style={[local.close, { backgroundColor: palette.selected }]}>
                  <Icon name="x" size={12} color={palette.muted} />
                </View>
              </Action>
            </View>
            <View accessible={false} importantForAccessibility="no-hide-descendants"
              style={[local.track, { backgroundColor: palette.line }]}>
              <Animated.View style={[local.progress, { backgroundColor: palette.accent }, progressStyle]} />
            </View>
          </View>
        </Animated.View>
      </View>}
    </View>
  </Context.Provider>;
}

export const useToast = () => useContext(Context);

const local = StyleSheet.create({
  overlay: { position: 'absolute', alignItems: 'center' },
  toast: { width: '100%', maxWidth: 420, borderRadius: 25 },
  material: { overflow: 'hidden', borderRadius: 25 },
  content: { minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: space.sm,
    paddingLeft: space.md, paddingRight: space.xxs, paddingTop: space.xs, paddingBottom: space.md },
  success: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 15.5, lineHeight: 21, letterSpacing: -0.15 },
  detail: { marginTop: 2, fontSize: 12.5, lineHeight: 18 },
  dismiss: { minWidth: space.touch, minHeight: space.touch, alignItems: 'center', justifyContent: 'center' },
  close: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  track: { position: 'absolute', bottom: space.xs, left: 28, right: 28, height: 3, borderRadius: 2, overflow: 'hidden' },
  progress: { height: '100%', borderRadius: 2 },
});
