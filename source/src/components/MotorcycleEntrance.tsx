import React, { memo, useCallback, useEffect, useRef, useState, useMemo, useId } from "react";
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Easing,
  Image,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { entranceDurationMs, fitEntranceArtwork, entranceTravel } from "./entrancePlayback";
import { EntranceAtmosphere } from "./EntranceAtmosphere";
import Svg, { Defs, Ellipse, LinearGradient, RadialGradient, Stop, Path } from "react-native-svg";

export type MotorcycleVariant = "motorcycle" | "blazing_motorcycle";
export const MOTORCYCLE_ART = {
  motorcycle: require("../../assets/entrances/motorcycles/motorcycle-v1.png"),
  blazing_motorcycle: require("../../assets/entrances/motorcycles/blazing-motorcycle-v1.png"),
};

// The transparent source is 1774 × 887. These measurements refer to the rim
// ellipses, not the offset axle caps. All layers share a single native clock.
type RideProps = { phase: Animated.Value; w: number; h: number };
const time = [0, 0.055, 0.12, 0.19, 0.25, 0.3, 0.34, 0.43, 0.55, 0.68, 0.74, 0.79, 0.84, 0.9, 0.958, 1];
const track = (phase: Animated.Value, inputRange: number[], outputRange: number[]) =>
  phase.interpolate({ inputRange, outputRange, extrapolate: "clamp" });

function rideTracks(phase: Animated.Value, width: number, w: number, h: number) {
  // The actual bike occupies the right two thirds of the bitmap. Pan to
  // its visual center and keep the front tire planted as the camera moves.
  const scales = [
    0.63, 0.69, 0.79, 0.9, 0.97, 0.99, 0.986, 1.015, 1.062, 1.036, 1.021, 1.03, 1.064, 1.079, 1.035, 0.96,
  ];
  const centers = [
    -0.31, -0.069, 0.19, 0.405, 0.508, 0.535, 0.518, 0.502, 0.49, 0.508, 0.49, 0.495, 0.56, 0.766, 1.22, 1.69,
  ];
  const ground = [
    0.738, 0.77, 0.827, 0.877, 0.906, 0.911, 0.917, 0.918, 0.919, 0.919, 0.919, 0.916, 0.913, 0.914, 0.92,
    0.92,
  ];
  const pitch = [
    -0.7, -0.85, -0.45, 0.2, 1.05, 1.52, -0.32, 0, -0.18, 0.05, 0.22, -0.65, -3.15, -2.62, -0.9, 0,
  ];
  const rotations = [
    0, 532, 1008, 1380, 1540, 1588, 1598, 1598, 1598, 1598, 1598, 1603, 1675, 1928, 2477, 2980,
  ];
  const rear = [0, 561, 1076, 1480, 1650, 1708, 1716, 1716, 1716, 1716, 1785, 2005, 2305, 2741, 3378, 3920];
  const rotate = (values: number[]) =>
    phase.interpolate({ inputRange: time, outputRange: values.map((value) => value + "deg") });
  return {
    x: track(
      phase,
      time,
      centers.map((x, i) => (x - 0.5) * width - 0.166 * w * scales[i]),
    ),
    y: track(
      phase,
      time,
      ground.map((y, i) => h * (y - 0.5 - 0.394 * scales[i])),
    ),
    scale: track(phase, time, scales),
    pitch: rotate(pitch),
    front: rotate(rotations),
    rear: rotate(rear),
    opacity: track(phase, [0, 0.044, 0.92, 0.998, 1], [0, 1, 1, 0, 0]),
    spin: track(
      phase,
      [0, 0.13, 0.255, 0.34, 0.72, 0.81, 0.94, 1],
      [0.6, 1, 0.85, 0.25, 0.25, 0.88, 1, 0.65],
    ),
  };
}

type Rotation = ReturnType<typeof rideTracks>["front"];
// Rotate the moving highlights inside the wheel's perspective, then crop
// behind the fixed exhaust, brake caliper and upper fork.
const Wheel = memo(function Wheel({
  w,
  h,
  front,
  rotation,
  opacity,
}: {
  w: number;
  h: number;
  front: boolean;
  rotation: Rotation;
  opacity: ReturnType<typeof track>;
}) {
  const [cx, cy, rx, ry] = front ? [1542, 597, 136, 147] : [762, 528, 103, 132];
  const d = ((h * ry) / 887) * 2.15,
    visible = front ? 0.707 : 0.52;
  return (
    <View
      testID={front ? "motorcycle-front-window" : "motorcycle-rear-window"}
      style={{
        position: "absolute",
        left: (w * cx) / 1774 - d / 2,
        top: (h * cy) / 887 - (visible - 0.5) * d,
        width: d,
        height: d * visible,
        overflow: "hidden",
        transform: [{ scaleX: rx / ry }],
      }}
    >
      <Animated.View
        testID={front ? "motorcycle-front-spin" : "motorcycle-rear-spin"}
        style={{
          position: "absolute",
          width: d,
          height: d,
          top: d * (visible - 1),
          opacity,
          transform: [{ rotate: rotation }],
        }}
      >
        <Svg width={d} height={d} viewBox="0 0 100 100" fill="none">
          <Path
            d="M4 50A46 46 0 0 1 36 6 M96 50A46 46 0 0 1 68 92 M42 95A46 46 0 0 1 20 85 M59 5A46 46 0 0 1 82 17"
            stroke="#FF7113"
            strokeOpacity=".57"
            strokeWidth="7"
            strokeLinecap="round"
          />
          <Path
            d="M4 50A46 46 0 0 1 36 6 M96 50A46 46 0 0 1 68 92 M42 95A46 46 0 0 1 20 85 M59 5A46 46 0 0 1 82 17"
            stroke="#FFF5AA"
            strokeWidth="2.9"
            strokeLinecap="round"
          />
          <Path
            d="M4 49A46 46 0 0 1 11 26M96 51A46 46 0 0 1 85 80"
            stroke="white"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
          <Path
            d="M11 45A39 39 0 0 1 23 22M89 54A39 39 0 0 1 77 78 M55 11L60 25 M43 89L40 75M79 26L69 34M21 74L31 66"
            stroke="#FFAD41"
            strokeWidth="2.4"
            strokeOpacity=".82"
          />
        </Svg>
      </Animated.View>
    </View>
  );
});

const Ground = memo(function Ground({ w, h }: { w: number; h: number }) {
  const id = "road" + useId().replace(/[^a-z0-9]/gi, "");
  return (
    <View
      testID="motorcycle-ground"
      style={{ position: "absolute", left: w * 0.257, top: h * 0.718, width: w * 0.75, height: h * 0.28 }}
    >
      <Svg width={w * 0.75} height={h * 0.28} viewBox="0 0 750 280" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id={id + "Shade"}>
            <Stop offset="0" stopColor="#040207" stopOpacity=".98" />
            <Stop offset=".62" stopColor="#080813" stopOpacity=".78" />
            <Stop offset="1" stopColor="#080813" stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id={id + "Fire"}>
            <Stop offset="0" stopColor="#FFF1A2" stopOpacity=".96" />
            <Stop offset=".22" stopColor="#FF9724" stopOpacity=".77" />
            <Stop offset=".62" stopColor="#FF5004" stopOpacity=".43" />
            <Stop offset="1" stopColor="#FF3300" stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id={id + "Light"} x1="0%" y1="0%" x2="100%" y2="0%">
            <Stop offset="0" stopColor="#FF6102" stopOpacity="0" />
            <Stop offset=".68" stopColor="#FFD788" />
            <Stop offset="1" stopColor="#FF6505" stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Ellipse cx="392" cy="112" rx="340" ry="76" fill={`url(#${id}Shade)`} />
        <Ellipse cx="181" cy="88" rx="181" ry="77" fill={`url(#${id}Fire)`} />
        <Ellipse cx="615" cy="179" rx="135" ry="75" fill={`url(#${id}Fire)`} />
        <Ellipse cx="187" cy="78" rx="94" ry="21" fill={`url(#${id}Shade)`} />
        <Ellipse cx="622" cy="171" rx="90" ry="18" fill={`url(#${id}Shade)`} />
        <Path
          d="M2 101L254 99L170 109ZM50 126L214 122L161 129ZM269 203L708 190L600 202ZM441 222L689 215L560 222Z"
          fill={`url(#${id}Light)`}
        />
      </Svg>
    </View>
  );
});

const Ignition = memo(function Ignition({ phase, w, h }: RideProps) {
  const id = "lamp" + useId().replace(/[^a-z0-9]/gi, "");
  const strength = track(
    phase,
    [0, 0.05, 0.12, 0.24, 0.34, 0.43, 0.48, 0.55, 0.65, 0.716, 0.767, 0.805, 0.89, 1],
    [0, 0.95, 0.75, 0.9, 0.56, 0.64, 0.98, 0.69, 0.52, 0.57, 0.97, 0.81, 1, 0.66],
  );
  const brake = track(
    phase,
    [0, 0.12, 0.216, 0.28, 0.37, 0.45, 0.69, 0.74, 0.78, 0.85, 1],
    [0.05, 0.2, 1, 0.97, 0.48, 0.3, 0.34, 0.96, 0.8, 0.2, 0.04],
  );
  return (
    <>
      <Animated.View
        testID="motorcycle-beam"
        style={{
          position: "absolute",
          left: w * 0.87,
          top: h * 0.304,
          width: w * 0.39,
          height: h * 0.31,
          opacity: strength,
        }}
      >
        <Svg width={w * 0.39} height={h * 0.31} viewBox="0 0 300 128" preserveAspectRatio="none">
          <Defs>
            <RadialGradient id={id + "Beam"} cx="50%" cy="50%" rx="50%" ry="50%">
              <Stop offset="0" stopColor="#F4FFFF" stopOpacity=".88" />
              <Stop offset=".21" stopColor="#BBE8FF" stopOpacity=".51" />
              <Stop offset=".58" stopColor="#A2D8FF" stopOpacity=".17" />
              <Stop offset="1" stopColor="#84BFFF" stopOpacity="0" />
            </RadialGradient>
          </Defs>
          <Ellipse cx="70" cy="33" rx="190" ry="6" fill={`url(#${id}Beam)`} />
          <Ellipse cx="115" cy="56" rx="173" ry="27" transform="rotate(12 115 56)"
            opacity=".53" fill={`url(#${id}Beam)`} />
        </Svg>
      </Animated.View>
      {[true, false].map((front) => {
        const d = w * (front ? 0.22 : 0.156),
          cx = (w * (front ? 1551 : 769)) / 1774,
          cy = (h * (front ? 331 : 209)) / 887;
        const hue = front ? "#8BD5FF" : "#FF3210",
          paint = id + (front ? "Front" : "Brake");
        return (
          <Animated.View
            key={paint}
            testID={front ? "motorcycle-headlight" : "motorcycle-brake"}
            style={{
              position: "absolute",
              left: cx - d / 2,
              top: cy - d / 2,
              width: d,
              height: d,
              opacity: front ? strength : brake,
            }}
          >
            <Svg width={d} height={d} viewBox="0 0 120 120">
              <Defs>
                <RadialGradient id={paint}>
                  <Stop offset="0" stopColor="#FFFFFF" />
                  <Stop offset=".12" stopColor={front ? "#D6F4FF" : "#FFBA38"} stopOpacity=".95" />
                  <Stop offset=".34" stopColor={hue} stopOpacity=".47" />
                  <Stop offset="1" stopColor={hue} stopOpacity="0" />
                </RadialGradient>
              </Defs>
              <Ellipse cx="60" cy="60" rx="59" ry="52" fill={`url(#${paint})`} />
              <Path
                d="M0 60L56 58L60 43L63 58L120 60L63 62L60 74L56 62Z"
                fill={front ? "#FFFFFF" : "#FFF2A5"}
                opacity=".89"
              />
            </Svg>
          </Animated.View>
        );
      })}
    </>
  );
});

// Two fine streams of fire ride over the textured flame already in the
// artwork. Their changing length ends at the rear wheel, not at the axle.
const Afterburn = memo(function Afterburn({ phase, w, h }: RideProps) {
  const id = "burn" + useId().replace(/[^a-z0-9]/gi, "");
  const beats = [
    0, 0.09, 0.18, 0.305, 0.36, 0.41, 0.485, 0.54, 0.594, 0.66, 0.72, 0.76, 0.799, 0.832, 0.884, 0.941, 1,
  ];
  const heat = [0.4, 1, 0.86, 0.27, 0.15, 0.4, 0.21, 0.6, 0.19, 0.27, 0.46, 0.91, 0.71, 1, 0.78, 1, 0.81];
  return (
    <>
      <Animated.View
        testID="motorcycle-heat"
        style={{
          position: "absolute",
          width: w * 0.56,
          height: h * 0.43,
          top: h * 0.352,
          left: -0.151 * w,
          opacity: track(phase, beats, heat),
          transform: [
            {
              translateX: track(
                phase,
                beats,
                heat.map((q) => w * 0.16 * (1 - q)),
              ),
            },
            {
              scaleX: track(
                phase,
                beats,
                heat.map((q) => 0.43 + q * 0.57),
              ),
            },
          ],
        }}
      >
        <Svg width={w * 0.56} height={h * 0.43} viewBox="0 0 440 180" preserveAspectRatio="none">
          <Defs>
            <LinearGradient id={id} x1="0%" y1="0%" x2="100%" y2="0%">
              <Stop offset="0" stopColor="#FF4200" stopOpacity="0" />
              <Stop offset=".44" stopColor="#FF5005" stopOpacity=".9" />
              <Stop offset=".7" stopColor="#FFD04B" />
              <Stop offset=".96" stopColor="#FFFBD4" />
              <Stop offset="1" stopColor="#FF9913" stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Path
            d="M0 68Q97 44 185 80C252 108 257 30 380 36Q307 49 258 92C183 117 139 62 0 68 M3 125C104 69 227 131 386 148C230 153 126 78 3 125"
            fill={`url(#${id})`}
            fillOpacity=".52"
          />
          <Path
            d="M0 58C116 21 156 115 251 69S384 15 437 30M19 97Q92 77 170 103T388 134M0 107Q120 97 257 135T420 173"
            stroke={`url(#${id})`}
            strokeWidth="3"
            fill="none"
          />
          <Path
            d="M16 63Q166 56 229 82T384 27M48 124C179 78 204 169 385 124"
            stroke={`url(#${id})`}
            strokeWidth="1.5"
            fill="none"
          />
        </Svg>
      </Animated.View>
      {[0, 1, 2].map((n) => {
        const times = [0],
          x = [0],
          y = [0],
          alpha = [0];
        for (const start of [0.087, 0.201, 0.36, 0.514, 0.697, 0.793, 0.879]) {
          const at = start + n * 0.009;
          const pace = start > 0.65 ? 0.077 : 0.084;
          times.push(at, at + pace * 0.18, at + pace * 0.78, at + pace);
          x.push(0, -0.083 * w, -0.27 * w, -0.42 * w);
          const drift = h * (n === 1 ? 0.146 : -0.114);
          y.push(0, drift * 0.14, drift * 0.66, drift);
          const peak = start > 0.24 && start < 0.66 ? 0.52 : 1;
          alpha.push(0, peak, 0.65 * peak, 0);
        }
        return (
          <Animated.View
            key={n}
            testID={"motorcycle-sparks-" + n}
            style={{
              position: "absolute",
              left: w * 0.21,
              top: h * (0.4 + n * 0.106),
              width: w * 0.165,
              height: h * 0.126,
              opacity: track(phase, times, alpha),
              transform: [{ translateX: track(phase, times, x) }, { translateY: track(phase, times, y) }],
            }}
          >
            <Svg width={w * 0.165} height={h * 0.126} viewBox="0 0 100 38" preserveAspectRatio="none">
              <Path
                d="M1 7L42 9L35 11ZM37 29L76 30L68 32ZM58 1L94 7L88 8ZM70 20L98 21L92 24Z"
                fill="#FF8E1B"
              />
              <Path
                d="M4 7L34 8L33 10ZM51 19L62 21L57 23ZM36 28L47 28L44 31ZM69 4L83 7L80 9Z"
                fill="#FFF6C5"
              />
            </Svg>
          </Animated.View>
        );
      })}
    </>
  );
});

/** One pass of native motion; no frame-by-frame React updates or unbounded emitter. */
export const MotorcycleEntrance = memo(function MotorcycleEntrance({
  variant,
  compact = false,
  cinematic = false,
  loop = compact,
  onStart,
  onComplete,
  onError,
}: {
  variant: MotorcycleVariant;
  compact?: boolean;
  cinematic?: boolean;
  loop?: boolean;
  onStart?: () => void;
  onComplete?: () => void;
  onError?: (message: string) => void;
}) {
  const duration = entranceDurationMs(variant);
  const { width: viewportWidth } = useWindowDimensions();
  const [bounds, setBounds] = useState({ width: compact ? 190 : viewportWidth, height: compact ? 170 : 230 });
  const width = bounds.width;
  const [loaded, setLoaded] = useState(false);
  const [aspect, setAspect] = useState(variant === "blazing_motorcycle" ? 2 : 1.5);
  const [active, setActive] = useState(AppState.currentState === "active");
  const startedAt = useRef<number | null>(null);
  const [reducedMotion, setReducedMotion] = useState<boolean | null>(null);
  const progress = useRef(new Animated.Value(0)).current;
  const done = useRef(false);
  const reportedStart = useRef(false);
  const handlers = useRef({ onStart, onComplete, onError });
  handlers.current = { onStart, onComplete, onError };
  const complete = useCallback(
    (error?: string) => {
      if (done.current) return;
      done.current = true;
      progress.setValue(0);
      if (error) handlers.current.onError?.(error);
      handlers.current.onComplete?.();
    },
    [progress],
  );
  useEffect(() => {
    let alive = true;
    let changed = false;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (alive && !changed) setReducedMotion(value);
      })
      .catch(() => {
        if (alive && !changed) setReducedMotion(true);
      });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", (value) => {
      changed = true;
      if (alive) setReducedMotion(value);
    });
    const app = AppState.addEventListener("change", (state) => setActive(state === "active"));
    return () => {
      alive = false;
      subscription.remove();
      app.remove();
    };
  }, []);
  useEffect(() => {
    if (loaded || done.current) return;
    const timer = setTimeout(
      () => complete("Motorcycle artwork could not load. Please retry the preview."),
      8000,
    );
    return () => clearTimeout(timer);
  }, [loaded, complete]);
  useEffect(() => {
    if (!loaded || reducedMotion === null || done.current) return;
    if (!active) {
      if (!loop) complete();
      return;
    }
    if (!reportedStart.current) {
      reportedStart.current = true;
      handlers.current.onStart?.();
    }
    if (startedAt.current === null || loop) startedAt.current = Date.now();
    const elapsed = Math.max(0, Date.now() - startedAt.current);
    const remaining = loop ? duration : Math.max(0, duration - elapsed);
    if (!loop && remaining === 0) {
      complete();
      return;
    }
    if (reducedMotion) {
      progress.setValue(0.5);
      const timer = loop ? undefined : setTimeout(() => complete(), remaining);
      return () => {
        if (timer) clearTimeout(timer);
      };
    }
    progress.setValue(loop ? 0 : Math.min(1, elapsed / duration));
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: remaining,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    });
    const playback = loop ? Animated.loop(animation) : animation;
    let alive = true;
    playback.start(({ finished }) => {
      if (alive && finished && !loop) complete();
    });
    // A failed native completion must never hold the room's entrance queue forever.
    const watchdog = loop
      ? undefined
      : setTimeout(() => {
          if (alive) complete();
        }, remaining + 350);
    return () => {
      alive = false;
      playback.stop();
      if (watchdog) clearTimeout(watchdog);
    };
  }, [loaded, loop, reducedMotion, complete, progress, active, duration]);

  const blazing = variant === "blazing_motorcycle";
  const fitted = fitEntranceArtwork(width, bounds.height, aspect, compact);
  const w = blazing ? Math.min(width, bounds.height * aspect, compact ? 420 : 720) : fitted.width;
  const h = w / aspect;
  const tracks = useMemo(() => {
    if (blazing) return rideTracks(progress, width, w, h);
    return null;
  }, [progress, width, w, h, blazing]);
  const moving = loaded && active && reducedMotion === false;
  const opacity = tracks?.opacity ?? track(progress, [0, 0.08, 0.88, 1], [0, 1, 1, 0]);
  const travel = tracks?.x ?? progress.interpolate(entranceTravel(width, compact));
  const rise = tracks?.y ?? track(progress, [0, 0.22, 0.78, 1], [fitted.travelY, 0, 0, -fitted.travelY]);
  const scale = tracks?.scale ?? track(progress, [0, 0.22, 0.78, 1], [0.94, 1, 1.018, 0.96]);
  const art = (
    <Image
      key={variant}
      source={MOTORCYCLE_ART[variant]}
      resizeMode="contain"
      fadeDuration={0}
      style={StyleSheet.absoluteFill}
      onLoad={(event) => {
        if (done.current) return;
        const source = event?.nativeEvent?.source;
        if (source?.width > 0 && source?.height > 0 && Number.isFinite(source.width / source.height))
          setAspect(source.width / source.height);
        setLoaded(true);
      }}
      onError={() => complete("Motorcycle artwork could not load. Please retry the preview.")}
    />
  );
  return (
    <View
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(event) => {
        const measured = event.nativeEvent.layout;
        if (measured.width > 0)
          setBounds((old) => {
            const height = measured.height > 0 ? measured.height : old.height;
            return measured.width === old.width && height === old.height
              ? old
              : { width: measured.width, height };
          });
      }}
      style={compact && !cinematic ? styles.preview : styles.overlay}
    >
      {!cinematic && (
        <EntranceAtmosphere
          phase={progress}
          variant={variant}
          visible={loaded && active && !done.current}
          reducedMotion={reducedMotion !== false}
        />
      )}
      <Animated.View
        testID="motorcycle-ride"
        style={{
          width: w,
          height: h,
          left: blazing && reducedMotion ? -0.14 * w : 0,
          opacity: loaded && active ? opacity : 0,
          transform: moving ? [{ translateX: travel }, { translateY: rise }, { scale }] : [],
        }}
      >
        {tracks ? (
          <React.Fragment>
            {loaded && <Ground w={w} h={h} />}
            <Animated.View
              testID="motorcycle-suspension"
              style={{ width: w, height: h, transform: moving ? [{ rotate: tracks.pitch }] : [] }}
            >
              {art}
              {moving && (
                <>
                  <Wheel front w={w} h={h} rotation={tracks.front} opacity={tracks.spin} />
                  <Wheel front={false} w={w} h={h} rotation={tracks.rear} opacity={tracks.spin} />
                  <Afterburn phase={progress} w={w} h={h} />
                  <Ignition phase={progress} w={w} h={h} />
                </>
              )}
            </Animated.View>
          </React.Fragment>
        ) : (
          art
        )}
      </Animated.View>
    </View>
  );
});
const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  preview: { width: "100%", height: 170, alignItems: "center", justifyContent: "center", overflow: "hidden" },
});
