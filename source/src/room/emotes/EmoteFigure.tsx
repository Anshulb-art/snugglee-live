// Puts the emoticon artwork together and moves it.
// The same layers are used for a still picture (a chosen moment of the loop) and for the live
// figure, where one native-driven clock moves every part, so it stays smooth on slow phones.
import React, { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { CHANNELS, ranges, sample, type Channel, type Track, type Tracks } from "./emoteMotion";
import { EMOTES, emotePlayTime, type Emote, type Layer } from "./emoteCatalog";
import { BlushArt, EarArt, EyesArt, HeadArt, MouthArt, PartArt } from "./EmoteArt";

type Drive = (channel: Channel, track: Track, size: number) => unknown;
// Tracks give distances in hundredths of the figure; the screen needs points.
const points = (channel: Channel, value: number, size: number) => (channel === "translateX" || channel === "translateY" ? (value * size) / 100 : value);
const stillDrive = (phase: number): Drive => (channel, track, size) => {
  // Rounded so a value such as 1e-15 never reaches the screen as text.
  const value = Math.round(points(channel, sample(track, phase), size) * 1000) / 1000;
  return channel === "rotate" ? `${value}deg` : value;
};
const liveDrive = (clock: InstanceType<typeof Animated.Value>): Drive => (channel, track, size) => {
  const { inputRange, outputRange } = ranges(track);
  return clock.interpolate({ inputRange, outputRange: channel === "rotate" ? outputRange.map((v) => `${v}deg`) : outputRange.map((v) => points(channel, v, size)) });
};

function motion(tracks: Tracks | undefined, size: number, drive: Drive) {
  if (!tracks) return null;
  const transform: Record<string, unknown>[] = [], style: Record<string, unknown> = {};
  for (const channel of CHANNELS) {
    const track = tracks[channel];
    if (!track) continue;
    const value = drive(channel, track, size);
    if (channel === "opacity") style.opacity = value;
    else transform.push({ [channel]: value });
  }
  if (transform.length) style.transform = transform;
  return style;
}

function Figure({ emote, size, drive, Box }: { emote: Emote; size: number; drive: Drive; Box: React.ComponentType<any> }) {
  const piece = (key: string, place: Record<string, unknown> | null, tracks: Tracks | undefined, art: React.ReactNode) =>
    <Box key={key} pointerEvents="none" style={[styles.fill, place, motion(tracks, size, drive)]}>{art}</Box>;
  const layer = (item: Layer, index: number) =>
    piece(`${item.part}-${index}`, { left: `${item.x}%`, top: `${item.y}%`, width: `${item.w}%`, height: `${item.w}%`, transformOrigin: item.origin }, item.tracks, <PartArt part={item.part} tint={item.tint} flip={item.flip} />);
  return <View pointerEvents="none" style={{ width: size, height: size }}>
    <Box pointerEvents="none" style={[styles.fill, styles.body, motion(emote.body, size, drive)]}>
      {piece("ear-left", styles.earLeft, emote.ears[0], <EarArt />)}
      {piece("ear-right", styles.earRight, emote.ears[1], <EarArt right />)}
      {piece("head", null, undefined, <HeadArt />)}
      {emote.blush > 0 ? piece("blush", { opacity: emote.blush }, undefined, <BlushArt />) : null}
      {piece("eyes", styles.eyes, emote.eyeTracks, <EyesArt kind={emote.eyes} />)}
      {piece("mouth", styles.mouth, emote.mouthTracks, <MouthArt kind={emote.mouth} />)}
      {emote.layers.filter((item) => item.rides).map(layer)}
    </Box>
    {emote.layers.filter((item) => !item.rides).map(layer)}
  </View>;
}

/** One moment of an emoticon as a still picture. Used in the picker and wherever motion is switched off. */
export function EmoteStill({ emote, size = 56, phase }: { emote: Emote; size?: number; phase?: number }) {
  return <Figure emote={emote} size={size} drive={stillDrive(phase ?? emote.pose)} Box={View} />;
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled?.().then((value: boolean) => { if (alive) setReduced(!!value); }).catch(() => undefined);
    const watch = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (value: boolean) => setReduced(!!value));
    return () => { alive = false; watch?.remove?.(); };
  }, []);
  return reduced;
}

/**
 * Plays an emoticon once: it pops in, loops its movement, then fades and calls onDone.
 * With "reduce motion" switched on in the phone's settings it shows the still pose for the same time.
 */
export function EmotePlayer({ emote, size = 72, onDone }: { emote: Emote; size?: number; onDone?: () => void }) {
  const clock = useRef(new Animated.Value(0)).current, presence = useRef(new Animated.Value(0)).current;
  const reduced = useReducedMotion();
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    clock.setValue(0);
    presence.setValue(0);
    const loop = Animated.loop(
      Animated.timing(clock, { toValue: 1, duration: emote.duration, easing: Easing.linear, useNativeDriver: true }),
      { iterations: emote.loops },
    );
    const show = Animated.sequence([
      Animated.timing(presence, { toValue: 1, duration: 200, easing: Easing.out(Easing.back(1.6)), useNativeDriver: true }),
      Animated.delay(Math.max(0, emotePlayTime(emote) - 420)),
      Animated.timing(presence, { toValue: 0, duration: 220, easing: Easing.in(Easing.quad), useNativeDriver: true }),
    ]);
    if (!reduced) loop.start();
    show.start(({ finished }: { finished: boolean }) => { if (finished) done.current?.(); });
    return () => { loop.stop(); show.stop(); };
  }, [emote, reduced, clock, presence]);
  return <Animated.View
    pointerEvents="none" accessible accessibilityRole="image" accessibilityLabel={`${emote.name} emoticon`}
    style={{ opacity: presence, transform: [{ scale: presence.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}
  >
    {reduced ? <EmoteStill emote={emote} size={size} /> : <Figure emote={emote} size={size} drive={liveDrive(clock)} Box={Animated.View} />}
  </Animated.View>;
}

/** The tray of emoticons to choose from. */
export function EmotePicker({ onPick, disabled = false, size = 52, color = "#F5EFE8" }: { onPick: (emote: Emote) => void; disabled?: boolean; size?: number; color?: string }) {
  return <View style={styles.tray}>
    {EMOTES.map((emote) => <Pressable
      key={emote.id} disabled={disabled} onPress={() => onPick(emote)}
      accessibilityRole="button" accessibilityLabel={`Send ${emote.name} emoticon`} accessibilityState={{ disabled }}
      style={({ pressed }: { pressed: boolean }) => [styles.choice, pressed && styles.pressed, disabled && styles.off]}
    >
      <EmoteStill emote={emote} size={size} />
      <Text numberOfLines={1} maxFontSizeMultiplier={1.3} style={[styles.name, { color }]}>{emote.name}</Text>
    </Pressable>)}
  </View>;
}

const styles = StyleSheet.create({
  fill: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%" },
  body: { transformOrigin: "50% 82%" }, earLeft: { transformOrigin: "29% 33%" }, earRight: { transformOrigin: "71% 33%" },
  eyes: { transformOrigin: "50% 48%" }, mouth: { transformOrigin: "50% 72%" },
  tray: { flexDirection: "row", flexWrap: "wrap" },
  choice: { width: "25%", minHeight: 84, alignItems: "center", justifyContent: "center", gap: 4, paddingVertical: 8, borderRadius: 14 },
  pressed: { transform: [{ scale: 0.92 }], backgroundColor: "rgba(255,255,255,0.08)" }, off: { opacity: 0.45 },
  name: { fontSize: 11, fontWeight: "700" },
});
