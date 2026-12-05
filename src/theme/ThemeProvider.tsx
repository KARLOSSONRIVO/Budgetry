import { makeImageFromView } from '@shopify/react-native-skia';
import { StatusBar } from 'expo-status-bar';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, AppState, Appearance, Platform, StatusBar as NativeStatusBar, StyleSheet, View, useColorScheme, useWindowDimensions } from 'react-native';
import { ThemeTransitionOverlay, type Reveal } from './ThemeTransitionOverlay';
import { dark, light, motion, type Palette } from './tokens';

import type { ThemeChoice } from '../local/model';

export type { ThemeChoice } from '../local/model';
export type Point = { x: number; y: number };
type Resolved = 'light' | 'dark';
type Theme = {
  palette: Palette;
  resolved: Resolved;
  choice: ThemeChoice;
  reducedMotion: boolean;
  choose: (choice: ThemeChoice, origin?: Point) => void;
};

const Context = createContext<Theme | null>(null);
const resolve = (choice: ThemeChoice, system: string | null | undefined): Resolved =>
  choice === 'Dark' || (choice === 'System' && system === 'dark') ? 'dark' : 'light';

export function ThemeProvider({ children, initialChoice = 'System' }: { children: ReactNode; initialChoice?: ThemeChoice }) {
  const system = useColorScheme();
  const { width, height } = useWindowDimensions();
  const [choice, setChoice] = useState<ThemeChoice>(initialChoice);
  const [reducedMotion, setReducedMotion] = useState(true);
  const [reveal, setReveal] = useState<Reveal>();
  const viewport = useRef<View>(null);
  const selected = useRef<ThemeChoice>(initialChoice);
  const request = useRef(0);
  const pending = useRef<ThemeChoice | null>(null);
  const overlayActive = useRef(false);
  const deadline = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const expiresAt = useRef(0);
  const resolved = resolve(choice, system);
  const palette = resolved === 'dark' ? dark : light;

  const dispose = useCallback(() => {
    clearTimeout(deadline.current);
    overlayActive.current = false;
  }, []);

  const commit = useCallback((next: ThemeChoice) => {
    selected.current = next;
    pending.current = null;
    setChoice(next);
  }, []);

  const finish = useCallback(() => {
    request.current += 1;
    if (pending.current) commit(pending.current);
    dispose();
    setReveal(undefined);
  }, [commit, dispose]);

  const finishReveal = useCallback((id: number) => {
    if (id === request.current) finish();
  }, [finish]);

  const startReveal = useCallback((id: number) => {
    if (id !== request.current || !pending.current) return;
    if (performance.now() >= expiresAt.current) { finishReveal(id); return; }
    clearTimeout(deadline.current);
    commit(pending.current);
    setReveal(current => current?.id === id ? { ...current, running: true } : current);
  }, [commit, finishReveal]);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (active) setReducedMotion(value); }).catch(() => {});
    const motion = AccessibilityInfo.addEventListener('reduceMotionChanged', value => {
      setReducedMotion(value);
      if (value) finish();
    });
    const app = AppState.addEventListener('change', state => { if (state !== 'active') finish(); });
    return () => {
      active = false;
      motion.remove();
      app.remove();
      request.current += 1;
      pending.current = null;
      dispose();
    };
  }, [dispose, finish]);

  useEffect(() => { finish(); }, [width, height, system, finish]);
  useEffect(() => {
    if (Platform.OS === 'android' && Platform.Version < 35) {
      NativeStatusBar.setBackgroundColor(palette.background, false);
    }
  }, [palette.background]);

  const choose = useCallback((next: ThemeChoice, origin?: Point) => {
    if (next === (pending.current ?? selected.current)) return;
    const systemTheme = Appearance.getColorScheme();
    const view = viewport.current;
    if (pending.current || overlayActive.current || !origin || reducedMotion ||
      resolve(next, systemTheme) === resolve(selected.current, systemTheme) || !view) {
      pending.current = next;
      finish();
      return;
    }

    const id = ++request.current;
    expiresAt.current = performance.now() + motion.revealPreparation;
    pending.current = next;
    deadline.current = setTimeout(() => finishReveal(id), motion.revealPreparation);
    view.measureInWindow(async (left, top, width, height) => {
      if (id !== request.current) return;
      if (!width || !height) { finishReveal(id); return; }
      try {
        const image = await makeImageFromView(viewport);
        if (!image) { finishReveal(id); return; }
        if (id !== request.current || performance.now() >= expiresAt.current) {
          image.dispose();
          finishReveal(id);
          return;
        }
        overlayActive.current = true;
        setReveal({ id, image, x: origin.x - left, y: origin.y - top, width, height, running: false });
      } catch {
        finishReveal(id);
      }
    });
  }, [finish, finishReveal, reducedMotion]);

  return (
    <Context.Provider value={{ choice, choose, palette, reducedMotion, resolved }}>
      <View style={[styles.root, { backgroundColor: palette.background }]}>
        <View ref={viewport} collapsable={false} style={styles.root}>
          <StatusBar style={resolved === 'dark' ? 'light' : 'dark'} />
          {children}
        </View>
        <ThemeTransitionOverlay reveal={reveal} onReady={startReveal} onFinish={finishReveal} />
      </View>
    </Context.Provider>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });

export function useTheme() {
  const value = useContext(Context);
  if (!value) throw new Error('ThemeProvider is required');
  return value;
}
