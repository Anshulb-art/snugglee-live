import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { RoomHeartJewel } from "./RoomHeartJewel";
import { useRoomTone } from "./RoomTone";

export const MAX_ROOM_HEART_PARTICLES = 24;
const heartBudgets = {
  standard: { perTap: 3, perBurst: 5, max: 8 },
  high: { perTap: 7, perBurst: 11, max: MAX_ROOM_HEART_PARTICLES },
  ultra: { perTap: 10, perBurst: 11, max: MAX_ROOM_HEART_PARTICLES },
} as const;
const PATH_STEPS = Array.from({ length: 19 }, (_, i) => i / 18);
const COLOURS = ["#FF7299", "#FF3976", "#FF8060", "#E875D4", "#FF4570"];

type HeartParticle = {
  id: number;
  size: number;
  colour: string;
  x: number[];
  y: number[];
  duration: number;
  delay: number;
  tilt: number;
};
export type RoomHeartOrigin = { pageX: number; pageY: number };

// Sample each curve once. The native driver interpolates the samples without
// a JS frame loop. Stagger launches and vary the phase even across rapid taps
// so hearts weave up the right edge, leaving most of the chat unobstructed.
export function makeRoomHeartParticle(
  id: number,
  lane: number,
  width: number,
  height: number,
  origin?: { x: number; y: number },
): HeartParticle {
  const size = 24 + ((id * 3 + 1) % 5) * 4;
  const edge = size / 2 + 5;
  const clampX = (x: number) => Math.max(edge, Math.min(width - edge, x));
  const clampY = (y: number) => Math.max(edge, Math.min(height - edge, y));
  const startX = clampX(origin?.x ?? width - Math.min(82, width * 0.31));
  const startY = clampY(origin?.y ?? height - 38);
  const midX = width - Math.min(72, width * 0.18);
  const endY = Math.min(startY, height * (0.2 + ((id * 3) % 7) * 0.027));
  const amplitude = Math.min(26, width * 0.067);
  const phase = id * 2.4;
  return {
    id,
    size,
    colour: COLOURS[id % COLOURS.length],
    x: PATH_STEPS.map((t) => {
      const sway = amplitude * (Math.sin(t * Math.PI * 2.3 + phase) + Math.cos(phase) * 0.5);
      const blend = 1 - (1 - t) ** 6;
      return clampX(startX + (midX + sway - startX) * blend);
    }),
    y: PATH_STEPS.map((t) => clampY(startY + (endY - startY) * t * (1.46 - 0.46 * t))),
    duration: 1920 + (id % 5) * 105,
    delay: lane * 115,
    tilt: id % 2 ? 13 : -13,
  };
}

const FloatingRoomHeart = React.memo(function FloatingRoomHeart({
  particle,
  onDone,
}: {
  particle: HeartParticle;
  onDone: (id: number) => void;
}) {
  const tone = useRoomTone();
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let current = true;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: particle.duration,
      delay: particle.delay,
      easing: Easing.linear,
      isInteraction: false,
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (current && finished) onDone(particle.id);
    });
    return () => {
      current = false;
      animation.stop();
    };
  }, [onDone, particle, progress]);
  return (
    <Animated.View
      pointerEvents="none"
      testID="room-floating-heart"
      style={{
        position: "absolute",
        left: -particle.size / 2,
        top: -particle.size / 2,
        opacity: progress.interpolate({
          inputRange: [0, 0.045, 0.65, 0.83, 1],
          outputRange: [particle.delay ? 0 : 0.75, 1, 0.97, 0.73, 0],
        }),
        transform: [
          {
            translateX: progress.interpolate({
              inputRange: PATH_STEPS,
              outputRange: particle.x,
            }),
          },
          {
            translateY: progress.interpolate({
              inputRange: PATH_STEPS,
              outputRange: particle.y,
            }),
          },
          {
            rotate: progress.interpolate({
              inputRange: [0, 0.21, 0.52, 0.84, 1],
              outputRange: [0, particle.tilt, -particle.tilt, particle.tilt, 0].map((tilt) => `${tilt}deg`),
            }),
          },
          {
            scale: progress.interpolate({
              inputRange: [0, 0.09, 0.17, 0.68, 1],
              outputRange: [0.51, 1.13, 1, 0.96, 0.58],
            }),
          },
        ],
      }}
    >
      <RoomHeartJewel
        size={particle.size}
        colour={particle.id % 5 === 0 ? tone.accent : particle.colour}
        rim={tone.light}
        sparkle={particle.id % 3 === 1}
      />
    </Animated.View>
  );
});

export type RoomHeartOverlayHandle = {
  burst: (amount?: number, origin?: RoomHeartOrigin) => void;
  clear: () => void;
};

export const RoomHeartOverlay = forwardRef<
  RoomHeartOverlayHandle,
  { roomId?: string; quality?: keyof typeof heartBudgets }
>(function RoomHeartOverlay({ roomId, quality = "high" }, ref) {
  const budget = heartBudgets[quality];
  const window = useWindowDimensions();
  const viewport = useRef({ width: window.width, height: window.height });
  const container = useRef<View>(null);
  const windowOrigin = useRef<{ x: number; y: number } | null>(null);
  const measurement = useRef(0);
  const [particles, setParticles] = useState<HeartParticle[]>([]);
  const sequence = useRef(0);
  const mounted = useRef(false);
  const reducedMotion = useRef(true);
  const active = useRef(AppState.currentState === "active");
  const clear = useCallback(() => {
    if (mounted.current) setParticles([]);
  }, []);
  const remove = useCallback((id: number) => {
    if (mounted.current) setParticles((current) => current.filter((particle) => particle.id !== id));
  }, []);
  const measure = useCallback(() => {
    const request = ++measurement.current;
    container.current?.measureInWindow((x, y, width, height) => {
      if (!mounted.current || measurement.current !== request) return;
      if ([x, y, width, height].every(Number.isFinite) && width > 0 && height > 0) {
        viewport.current = { width, height };
        windowOrigin.current = { x, y };
      }
    });
  }, []);
  useImperativeHandle(
    ref,
    () => ({
      clear,
      burst(amount = 1, origin) {
        if (!mounted.current || !active.current || reducedMotion.current) return;
        if (!Number.isFinite(amount) || amount <= 0) return;
        const { width, height } = viewport.current;
        if (width < 60 || height < 60) return;
        const localOrigin =
          origin && windowOrigin.current && Number.isFinite(origin.pageX) && Number.isFinite(origin.pageY)
            ? { x: origin.pageX - windowOrigin.current.x, y: origin.pageY - windowOrigin.current.y }
            : undefined;
        const count = Math.min(budget.perTap + Math.floor(amount) - 1, budget.perBurst);
        const burst = Array.from({ length: count }, (_, lane) =>
          makeRoomHeartParticle(++sequence.current, lane, width, height, localOrigin),
        );
        setParticles((current) => {
          const capacity = budget.max - current.length;
          return capacity > 0 ? [...current, ...burst.slice(0, capacity)] : current;
        });
      },
    }),
    [clear, budget],
  );
  useEffect(() => {
    mounted.current = true;
    let current = true;
    // Respect a newer system event if the initial asynchronous query resolves late.
    let motionChanged = false;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (!current || motionChanged) return;
        reducedMotion.current = value;
        if (value) clear();
      })
      .catch(() => {
        if (current && !motionChanged) reducedMotion.current = true;
      });
    const motion = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      motionChanged = true;
      reducedMotion.current = value;
      if (value) clear();
    });
    const app = AppState.addEventListener("change", (state) => {
      active.current = state === "active";
      if (!active.current) clear();
    });
    return () => {
      current = false;
      mounted.current = false;
      measurement.current++;
      motion?.remove();
      app?.remove();
    };
  }, [clear]);
  useEffect(() => {
    clear();
    windowOrigin.current = null;
    measure();
    return () => {
      measurement.current++;
    };
  }, [clear, measure, roomId, quality]);
  return (
    <View
      ref={container}
      testID="room-heart-overlay"
      collapsable={false}
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[StyleSheet.absoluteFill, { overflow: "hidden" }]}
      onLayout={({ nativeEvent: { layout } }) => {
        const { width, height } = layout;
        if (width > 0 && height > 0) {
          if (width !== viewport.current.width || height !== viewport.current.height) clear();
          viewport.current = { width, height };
        }
        windowOrigin.current = null;
        measure();
      }}
    >
      {particles.map((particle) => (
        <FloatingRoomHeart key={particle.id} particle={particle} onDone={remove} />
      ))}
    </View>
  );
});
