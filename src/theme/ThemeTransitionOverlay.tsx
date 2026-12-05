import { Canvas, Group, Image, Skia, useCanvasRef, type SkImage } from '@shopify/react-native-skia';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { cancelAnimation, Easing, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { motion } from './tokens';

export type Reveal = {
  id: number;
  image: SkImage;
  x: number;
  y: number;
  width: number;
  height: number;
  running: boolean;
};

export function ThemeTransitionOverlay({ reveal, onReady, onFinish }: {
  reveal?: Reveal;
  onReady: (id: number) => void;
  onFinish: (id: number) => void;
}) {
  const canvas = useCanvasRef();

  useEffect(() => {
    if (!reveal || reveal.running) return;
    const { id } = reveal;
    const view = canvas.current;
    if (!view) { onFinish(id); return; }
    let active = true;
    let frame: number | undefined;
    // Keep the current theme visible until the canvas has drawn the snapshot.
    view.makeImageSnapshotAsync(Skia.XYWHRect(0, 0, 1, 1)).then(probe => {
      probe.dispose();
      if (active) frame = requestAnimationFrame(() => onReady(id));
    }).catch(() => { if (active) onFinish(id); });
    return () => {
      active = false;
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [canvas, onFinish, onReady, reveal]);

  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={StyleSheet.absoluteFill}>
      <Canvas ref={canvas} androidWarmup colorSpace="srgb" style={StyleSheet.absoluteFill}>
        {reveal && <RevealImage key={reveal.id} reveal={reveal} onFinish={onFinish} />}
      </Canvas>
    </View>
  );
}

function RevealImage({ reveal, onFinish }: { reveal: Reveal; onFinish: (id: number) => void }) {
  const { id, image, x, y, width, height, running } = reveal;
  const radius = useSharedValue(0);
  const end = Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) + 1;
  const clip = useDerivedValue(() => Skia.Path.Circle(x, y, radius.get()));

  useEffect(() => {
    if (!running) return;
    radius.set(withTiming(end, { duration: motion.reveal, easing: Easing.bezier(0.25, 0.55, 0.4, 1) }, finished => {
      if (finished) scheduleOnRN(onFinish, id);
    }));
    return () => cancelAnimation(radius);
  }, [end, id, onFinish, radius, running]);

  return (
    <Group clip={clip} invertClip>
      <Image image={image} x={0} y={0} width={width} height={height} fit="fill" />
    </Group>
  );
}
