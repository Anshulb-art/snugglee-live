import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { Heart } from "../components/VoiceIcons";

export const MAX_ROOM_HEART_PARTICLES = 24;
const HEARTS_PER_TAP = 7;
const PATH_STEPS = [0, 0.25, 0.55, 0.8, 1];
const COLOURS = ["#FF85B6", "#FFB69D", "#C7A5FF", "#F7A2CF"];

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

// Sampled curved paths keep every heart inside the measured room, including on
// narrow phones. The seven lanes fan from the heart control across the room.
export function makeRoomHeartParticle(
  id: number,
  lane: number,
  width: number,
  height: number,
  origin?: { x: number; y: number },
): HeartParticle {
  const size = 19 + (id % 5) * 3;
  const edge = size / 2 + 5;
  const clampX = (x: number) => Math.max(edge, Math.min(width - edge, x));
  const clampY = (y: number) => Math.max(edge, Math.min(height - edge, y));
  const startX = clampX(origin?.x ?? width * 0.89);
  const startY = clampY(origin?.y ?? height - Math.min(125, height * 0.18));
  const endX = clampX(width * (0.07 + (lane % HEARTS_PER_TAP) * 0.143));
  const endY = clampY(height * (0.08 + (id % 4) * 0.055));
  const sway = (id % 2 ? 1 : -1) * Math.min(30, width * 0.07);
  return {
    id,
    size,
    colour: COLOURS[id % COLOURS.length],
    x: [
      startX,
      clampX(startX + (endX - startX) * 0.18 + sway),
      clampX(startX + (endX - startX) * 0.55 - sway * 0.4),
      clampX(startX + (endX - startX) * 0.85 + sway * 0.25),
      endX,
    ],
    y: [0, 0.24, 0.55, 0.82, 1].map((step) =>
      clampY(startY + (endY - startY) * step),
    ),
    duration: 1900 + (id % 5) * 115,
    delay: (lane % HEARTS_PER_TAP) * 24,
    tilt: id % 2 ? 18 : -18,
  };
}

function FloatingRoomHeart({
  particle,
  onDone,
}: {
  particle: HeartParticle;
  onDone: (id: number) => void;
}) {
  const progress = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let current = true;
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: particle.duration,
      delay: particle.delay,
      easing: Easing.out(Easing.quad),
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
          inputRange: [0, 0.07, 0.68, 1],
          outputRange: [0, 0.95, 0.84, 0],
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
              inputRange: [0, 0.5, 1],
              outputRange: ["0deg", `${particle.tilt}deg`, `${-particle.tilt}deg`],
            }),
          },
          {
            scale: progress.interpolate({
              inputRange: [0, 0.16, 0.7, 1],
              outputRange: [0.45, 1.1, 1, 0.7],
            }),
          },
        ],
      }}
    >
      <Heart
        size={particle.size}
        color={particle.colour}
        fill={particle.colour}
        strokeWidth={1.2}
      />
    </Animated.View>
  );
}

export type RoomHeartOverlayHandle = {
  burst: (amount?: number, origin?: RoomHeartOrigin) => void;
  clear: () => void;
};

export const RoomHeartOverlay = forwardRef<
  RoomHeartOverlayHandle,
  { roomId?: string }
>(function RoomHeartOverlay({ roomId }, ref) {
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
    if (mounted.current)
      setParticles((current) => current.filter((particle) => particle.id !== id));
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
        const localOrigin = origin && windowOrigin.current &&
          Number.isFinite(origin.pageX) && Number.isFinite(origin.pageY)
          ? { x: origin.pageX - windowOrigin.current.x, y: origin.pageY - windowOrigin.current.y }
          : undefined;
        const count = Math.min(HEARTS_PER_TAP + Math.floor(amount) - 1, 11);
        const burst = Array.from({ length: count }, (_, lane) =>
          makeRoomHeartParticle(++sequence.current, lane, width, height, localOrigin),
        );
        setParticles((current) =>
          [
            ...current,
            ...burst.slice(0, Math.max(0, MAX_ROOM_HEART_PARTICLES - current.length)),
          ],
        );
      },
    }),
    [clear],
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
    const motion = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (value) => {
        motionChanged = true;
        reducedMotion.current = value;
        if (value) clear();
      },
    );
    const app = AppState.addEventListener("change", (state) => {
      active.current = state === "active";
      if (!active.current) clear();
    });
    return () => {
      current = false;
      mounted.current = false;
      measurement.current++;
      motion.remove();
      app.remove();
    };
  }, [clear]);
  useEffect(() => {
    clear();
    windowOrigin.current = null;
    measure();
    return () => { measurement.current++; };
  }, [clear, measure, roomId]);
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
          if (width !== viewport.current.width || height !== viewport.current.height)
            clear();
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
