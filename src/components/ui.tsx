import Feather from '@expo/vector-icons/Feather';
import { useRouter } from 'expo-router';
import type { ReactNode, Ref } from 'react';
import {
  Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions,
  type PressableProps, type TextInputProps, type TextProps, type ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path, Rect } from 'react-native-svg';
import { useTheme } from '../theme/ThemeProvider';
import { elevation, radius, space, type } from '../theme/tokens';

export type IconName = React.ComponentProps<typeof Feather>['name'] | 'utensils' | 'bus';

export function Icon({ name, size = 20, color }: { name: IconName; size?: number; color?: string }) {
  const { palette } = useTheme();
  if (name === 'utensils' || name === 'bus') return <Svg width={size} height={size} viewBox="0 0 24 24"
    fill="none" stroke={color ?? palette.accent} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"
    accessible={false} importantForAccessibility="no-hide-descendants">
    {name === 'utensils' ? <>
      <Path d="M4 3v5a3 3 0 0 0 6 0V3M7 3v18M20 21V3c-4 0-5 5-5 9h5" />
    </> : <>
      <Rect x={4} y={3} width={16} height={17} rx={3} />
      <Path d="M4 11h16M12 3v8M7 16h1M16 16h1M7 20v1M17 20v1" />
    </>}
  </Svg>;
  return <Feather name={name} size={size} color={color ?? palette.accent} accessible={false} importantForAccessibility="no" />;
}

export function AppText({ variant = 'body', tone = 'ink', style, ...props }: TextProps & {
  variant?: keyof typeof type; tone?: 'ink' | 'muted' | 'accent' | 'danger' | 'caution';
}) {
  const { palette } = useTheme();
  return <Text {...props} style={[type[variant], { color: palette[tone] }, style]} />;
}

export function Action({ style, ...props }: PressableProps) {
  return <Pressable {...props} accessibilityRole={props.accessibilityRole ?? 'button'}
    style={state => [typeof style === 'function' ? style(state) : style, state.pressed && styles.pressed]} />;
}

export function Button({ label, onPress, icon, kind = 'primary', disabled = false }: {
  label: string; onPress: () => void; icon?: IconName; kind?: 'primary' | 'secondary' | 'danger'; disabled?: boolean;
}) {
  const { palette } = useTheme();
  const fill = kind === 'primary' ? palette.action : kind === 'danger' ? palette.dangerSurface : palette.selected;
  const foreground = kind === 'primary' ? palette.onAction : kind === 'danger' ? palette.danger : palette.accent;
  return (
    <Action onPress={onPress} disabled={disabled} accessibilityState={{ disabled }} style={[styles.button, { backgroundColor: fill, opacity: disabled ? 0.5 : 1 }]}>
      {icon && <Icon name={icon} color={foreground} />}
      <AppText variant="strong" style={{ color: foreground, textAlign: 'center', flexShrink: 1 }}>{label}</AppText>
    </Action>
  );
}

export function IconButton({ name, label, onPress, danger = false }: { name: IconName; label: string; onPress: () => void; danger?: boolean }) {
  const { palette } = useTheme();
  return (
    <Action accessibilityLabel={label} onPress={onPress} style={[styles.iconButton, { backgroundColor: palette.surface, borderColor: palette.line }]}>
      <Icon name={name} color={danger ? palette.danger : palette.ink} />
    </Action>
  );
}

export function Surface({ children, padded = true, style }: { children: ReactNode; padded?: boolean; style?: ViewStyle }) {
  const { palette } = useTheme();
  return <View style={[styles.surface, { backgroundColor: palette.surface, borderColor: palette.line }, padded && styles.padding, style]}>{children}</View>;
}

export function Divider() {
  const { palette } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: palette.line }} />;
}

export function Pill({ children, warning = false }: { children: ReactNode; warning?: boolean }) {
  const { palette } = useTheme();
  return <View style={[styles.pill, { backgroundColor: warning ? palette.cautionSurface : palette.selected }]}>
    <AppText variant="meta" tone={warning ? 'caution' : 'accent'}>{children}</AppText>
  </View>;
}

export function Section({ title, trailing, children }: { title: string; trailing?: ReactNode; children: ReactNode }) {
  return <View style={styles.section}>
    <View style={styles.between}><AppText variant="heading" accessibilityRole="header" style={styles.flex}>{title}</AppText>{trailing}</View>
    {children}
  </View>;
}

export function EmptyState({ icon, title, message, action, onPress }: {
  icon: IconName; title: string; message: string; action?: string; onPress?: () => void;
}) {
  const { palette } = useTheme();
  return <Surface style={styles.empty}>
    <View style={[styles.emptyIcon, { backgroundColor: palette.selected }]}><Icon name={icon} size={24} /></View>
    <AppText variant="heading" accessibilityRole="header" style={styles.centerText}>{title}</AppText>
    <AppText variant="supporting" tone="muted" style={styles.centerText}>{message}</AppText>
    {action && onPress && <Button kind="secondary" label={action} onPress={onPress} />}
  </Surface>;
}

export function Status({ icon, children, error = false, style }: { icon: IconName; children: ReactNode; error?: boolean; style?: ViewStyle }) {
  const { palette } = useTheme();
  return <View style={[styles.inline, style]} accessibilityLiveRegion={error ? 'assertive' : 'polite'}>
    <Icon name={icon} size={16} color={error ? palette.danger : palette.accent} />
    <AppText variant="supporting" tone={error ? 'danger' : 'muted'} style={styles.flex}>{children}</AppText>
  </View>;
}

export function Screen({ title, subtitle, children, subroute = false, form = false, limit, icon, greeting = false, headerAction, scrollRef }: {
  title: string; subtitle?: string; children: ReactNode; subroute?: boolean; form?: boolean; limit?: number; icon?: IconName; greeting?: boolean; headerAction?: ReactNode;
  scrollRef?: Ref<ScrollView>;
}) {
  const router = useRouter();
  const { palette } = useTheme();
  const { width, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const padding = width >= 840 ? space.xl : width >= 600 ? space.lg : width < 360 ? space.md : space.gutter;
  const canGoBack = () => router.canGoBack() ? router.back() : router.replace('/');
  return (
    <SafeAreaView edges={subroute ? ['top', 'right', 'bottom', 'left'] : ['top', 'right', 'left']} style={[styles.flex, { backgroundColor: palette.background }]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' && form ? 'padding' : undefined}>
        <ScrollView ref={scrollRef} showsVerticalScrollIndicator={false} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{
          alignItems: 'center', paddingHorizontal: padding, paddingTop: space.lg,
          paddingBottom: subroute ? space.xl : space.lg + (fontScale > 1.6 ? 102 : 84) + space.xs + insets.bottom,
        }}>
          <View style={{ width: '100%', maxWidth: form ? 560 : (limit ?? 1200), gap: space.md }}>
            <View style={styles.header}>
              {subroute && <IconButton name="arrow-left" label="Back" onPress={canGoBack} />}
              {greeting && <Image source={require('../../assets/icon.png')} accessibilityIgnoresInvertColors style={styles.logo} />}
              {icon && <Icon name={icon} size={24} />}
              <View style={styles.flex}>
                <AppText variant="title" accessibilityRole="header">{title}</AppText>
                {subtitle && <AppText variant="supporting" tone="muted">{subtitle}</AppText>}
              </View>
              {headerAction}
            </View>
            <View style={{ gap: space.lg }}>{children}</View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

export function Field({ label, error, style, ...props }: TextInputProps & { label: string; error?: string }) {
  const { palette } = useTheme();
  return <View style={{ gap: space.xs }}>
    <AppText variant="supporting">{label}</AppText>
    <TextInput {...props} accessibilityLabel={label} placeholderTextColor={palette.muted} selectionColor={palette.accent}
      style={[type.body, styles.input, { color: palette.ink, backgroundColor: palette.surface, borderColor: error ? palette.danger : palette.control }, style]} />
    {error && <AppText variant="supporting" tone="danger" accessibilityLiveRegion="polite">{error}</AppText>}
  </View>;
}

export function MenuRow({ title, detail, icon, iconColor, onPress, first = false }: {
  title: string; detail?: string; icon?: IconName; iconColor?: string; onPress?: () => void; first?: boolean;
}) {
  const { palette } = useTheme();
  const content = <>
    {icon && <Icon name={icon} color={iconColor} />}
    <AppText style={styles.flex}>{title}</AppText>
    {detail && <AppText variant="supporting" tone="muted" style={{ maxWidth: '48%', textAlign: 'right' }}>{detail}</AppText>}
    {onPress && <Icon name="chevron-right" size={16} color={palette.muted} />}
  </>;
  return <>{!first && <Divider />}{onPress
    ? <Action onPress={onPress} accessibilityLabel={detail ? `${title}, ${detail}` : title} style={styles.menuRow}>{content}</Action>
    : <View style={styles.menuRow}>{content}</View>}</>;
}

export const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 60 },
  logo: { width: 44, height: 44, borderRadius: 14 },
  pressed: { opacity: 0.7 },
  button: { minHeight: space.control, paddingHorizontal: space.gutter, paddingVertical: space.sm, borderRadius: radius.input, flexDirection: 'row', gap: space.xs, justifyContent: 'center', alignItems: 'center' },
  iconButton: { width: space.touch, height: space.touch, borderRadius: radius.round, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center' },
  surface: { borderRadius: radius.card, borderWidth: StyleSheet.hairlineWidth },
  padding: { padding: space.md },
  pill: { borderRadius: radius.round, paddingVertical: space.xxs, paddingHorizontal: space.xs, alignSelf: 'flex-start' },
  section: { gap: space.sm },
  empty: { gap: space.xs, alignItems: 'center', paddingVertical: space.lg },
  emptyIcon: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: radius.card },
  centerText: { textAlign: 'center' },
  input: { minHeight: space.control, paddingVertical: space.sm, paddingHorizontal: space.md, borderRadius: radius.input, borderWidth: 1 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: space.control, paddingVertical: space.sm, paddingHorizontal: space.md },
  modal: { padding: space.gutter, borderTopLeftRadius: radius.hero, borderTopRightRadius: radius.hero, gap: space.md, ...elevation.sheet },
});
