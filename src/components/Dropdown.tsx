import { useEffect, useRef, useState } from 'react';
import { Keyboard, Modal, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useTheme, type Point } from '../theme/ThemeProvider';
import { elevation, radius, space } from '../theme/tokens';
import { Action, AppText, Divider, Icon, styles, type IconName } from './ui';

export type DropdownOption<T extends string> = { value: T; label: string; icon: IconName };
type Anchor = { x: number; y: number; width: number; height: number; windowWidth: number; windowHeight: number };

export function Dropdown<T extends string>({ label, options, value, onChoose, compact = false, pill = false, inlineLabel, disabled = false }: {
  label: string;
  options: readonly DropdownOption<T>[];
  value: T;
  onChoose: (value: T, origin: Point) => void;
  compact?: boolean;
  pill?: boolean;
  inlineLabel?: string;
  disabled?: boolean;
}) {
  const { palette } = useTheme();
  const { width: windowWidth, height: windowHeight, fontScale } = useWindowDimensions();
  const trigger = useRef<View>(null);
  const afterClose = useRef<number | undefined>(undefined);
  const [anchor, setAnchor] = useState<Anchor>();
  const [viewport, setViewport] = useState<{ width: number; height: number }>();
  const [labelWidths, setLabelWidths] = useState<Record<string, number>>({});
  const active = options.find(option => option.value === value) ?? options[0];
  const inline = inlineLabel !== undefined;
  const open = !disabled && anchor?.windowWidth === windowWidth && anchor.windowHeight === windowHeight;
  const close = () => setAnchor(undefined);

  useEffect(() => () => cancelAnimationFrame(afterClose.current ?? 0), []);

  function show() {
    Keyboard.dismiss();
    setViewport(undefined);
    trigger.current?.measureInWindow((x, y, width, height) => {
      if (width && height) setAnchor({ x, y, width, height, windowWidth, windowHeight });
    });
  }

  function select(next: T) {
    close();
    if (next === value || !anchor) return;
    const origin = { x: anchor.x + anchor.width / 2, y: anchor.y + anchor.height / 2 };
    cancelAnimationFrame(afterClose.current ?? 0);
    afterClose.current = requestAnimationFrame(() => onChoose(next, origin));
  }

  const viewportWidth = viewport?.width ?? windowWidth;
  const viewportHeight = viewport?.height ?? windowHeight;
  const anchorWidth = anchor?.width ?? 0;
  const minMenuWidth = compact || inline ? 180 * fontScale : 0;
  const widestLabel = Math.max(0, ...options.map(option => labelWidths[`${fontScale}:${option.label}`] ?? 0));
  // Include row padding, a permanent checkmark slot, gaps, and the optional icon.
  const rowChrome = space.md * 2 + 18 + space.sm + (compact ? 0 : 18 + space.sm) + 2;
  const menuWidth = Math.min(Math.max(anchorWidth, minMenuWidth, widestLabel + rowChrome), viewportWidth - space.sm * 2);
  const anchorLeft = (anchor?.x ?? 0) + (compact ? anchorWidth - menuWidth : 0);
  const left = Math.max(space.sm, Math.min(anchorLeft, viewportWidth - space.sm - menuWidth));
  const above = (anchor?.y ?? 0) - space.gutter;
  const below = viewportHeight - (anchor?.y ?? 0) - (anchor?.height ?? 0) - space.gutter;
  const opensBelow = below >= options.length * space.control || below >= above;
  const position = opensBelow
    ? { top: (anchor?.y ?? 0) + (anchor?.height ?? 0) + space.xs }
    : { bottom: viewportHeight - (anchor?.y ?? 0) + space.xs };

  return (
    <View ref={trigger} collapsable={false} style={inline ? styles.flex : compact && local.compact}>
      <Action accessibilityLabel={label + ', ' + (inlineLabel ?? active.label)} accessibilityState={{ expanded: open, disabled }} disabled={disabled}
        onPress={show} style={inline ? [styles.inline, local.inlineTrigger] :
          [styles.input, styles.inline, compact && local.compactTrigger, pill && local.pillTrigger,
            { backgroundColor: pill ? palette.field : palette.surface, borderColor: palette.control }]}>
        {!compact && !inline && <Icon name={active.icon} size={19} />}
        <AppText variant={compact ? 'supporting' : 'strong'} tone={compact ? 'accent' : 'ink'}
          numberOfLines={1} ellipsizeMode="tail"
          style={compact || inline ? local.compactLabel : styles.flex}>{inlineLabel ?? active.label}</AppText>
        <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={palette.muted} />
      </Action>
      {open && <Modal transparent visible animationType="none" onRequestClose={close}>
        <View style={local.viewport} onLayout={event => {
          const { width, height } = event.nativeEvent.layout;
          setViewport({ width, height });
        }}>
          <Action accessibilityLabel="Close dropdown" onPress={close} style={StyleSheet.absoluteFill} />
          <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
            style={[local.measurements, { width: viewportWidth - space.sm * 2 }]}>
            {options.map(option => <AppText key={option.value} numberOfLines={1} style={local.measureLabel}
              onLayout={event => {
                const key = `${fontScale}:${option.label}`;
                const width = Math.ceil(event.nativeEvent.layout.width);
                setLabelWidths(previous => previous[key] === width ? previous : { ...previous, [key]: width });
              }}>{option.label}</AppText>)}
          </View>
          <View accessibilityViewIsModal style={[local.popup, position, {
            left, width: menuWidth, maxHeight: Math.max(space.control, opensBelow ? below : above),
            backgroundColor: palette.surface, borderColor: palette.control,
          }]}>
            <ScrollView showsVerticalScrollIndicator={false} bounces={false} keyboardShouldPersistTaps="handled">
              {options.map((option, index) => {
                const selected = option.value === value;
                return <View key={option.value}>
                  {index > 0 && <Divider />}
                  <Action accessibilityRole="menuitem" accessibilityLabel={option.label} accessibilityState={{ selected }}
                    onPress={() => select(option.value)}
                    style={[styles.menuRow, selected && { backgroundColor: palette.selected }]}>
                    {!compact && <Icon name={option.icon} size={18} />}
                    <AppText numberOfLines={1} ellipsizeMode="tail" style={styles.flex} tone={selected ? 'accent' : 'ink'}>{option.label}</AppText>
                    <View style={local.checkSlot}>{selected && <Icon name="check" size={18} />}</View>
                  </Action>
                </View>;
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>}
    </View>
  );
}

const local = StyleSheet.create({
  inlineTrigger: { minHeight: space.touch, alignSelf: 'flex-start', maxWidth: '100%' },
  compact: { maxWidth: '56%', flexShrink: 1 },
  compactTrigger: { minWidth: 104, minHeight: space.touch, justifyContent: 'space-between', paddingHorizontal: space.sm, paddingVertical: space.xs },
  pillTrigger: { borderWidth: 0, borderRadius: radius.round },
  compactLabel: { flexShrink: 1, fontWeight: '600' },
  viewport: { flex: 1 },
  measurements: { position: 'absolute', top: 0, left: 0, opacity: 0 },
  measureLabel: { alignSelf: 'flex-start' },
  checkSlot: { width: 18 },
  popup: { position: 'absolute', borderRadius: radius.card, borderWidth: 1, overflow: 'hidden', ...elevation.sheet },
});
