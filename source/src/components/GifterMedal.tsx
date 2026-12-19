import React, { memo, useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, AppState, Easing, Text, View, type ViewStyle } from "react-native";
import { GifterArt, GifterLight, type Plane, type Tier } from "./GifterArt";

export const gifterTitles = {
  10: "Love Letter", 20: "Dawn Wings", 30: "Tide Lotus", 40: "Twin Comets", 50: "Sunfire",
} as const;

// A progress chip uses the most recent milestone. An inventory medal must be an
// exact catalog match. Neither function grants ownership or changes a level.
export function gifterTier(level: number): Tier | null {
  if (!Number.isInteger(level) || level < 10 || level >= 60) return null;
  return (Math.floor(level / 10) * 10) as Tier;
}

export function gifterAward(key: string): Tier | null {
  const match = /^level_gifter_([1-5]0)$/.exec(key);
  return match && match[0] === key ? gifterTier(Number(match[1])) : null;
}

type Playback = "still" | "once" | "loop";
type Props = { tier: Tier; size: number; play?: Playback };
const duration = { 10: 2440, 20: 2580, 30: 2860, 40: 2960, 50: 2980 };
const planes: Record<Tier, Plane[]> = {
  10: ["body", "jewel"],
  20: ["left", "right", "body"],
  30: ["body", "jewel", "left", "right"],
  40: ["left", "right", "jewel"],
  50: ["jewel", "left", "right", "body"],
};

// Every independent plane shares a 200-unit stage and a central pivot. Pose
// zero is the final resting illustration, including while motion is disabled.
function motion(tier: Tier, plane: Plane, t: Animated.Value, size: number): Animated.WithAnimatedObject<ViewStyle> {
  const beats = [0, .13, .31, .49, .67, .82, 1];
  const scale = (...v: number[]) => t.interpolate({ inputRange: beats, outputRange: v });
  const drift = (...v: number[]) => t.interpolate({ inputRange: beats, outputRange: v.map(x => x * size / 200) });
  const turn = (...v: number[]) => t.interpolate({ inputRange: beats, outputRange: v.map(x => x + "deg") });
  const s = plane === "left" ? 1 : -1;
  if (plane === "trail") return {
    opacity: scale(0,.15,1,.65,1,.6,0),
    transform: [
      {rotate:tier === 40 ? turn(-30,-18,-9,6,16,24,30) : turn(-8,-4,4,0,-4,4,7)},
      {translateY: drift(14,11,7,0,-5,-11,-16)},
      {scale:scale(.62,.85,1.02,1.13,1.22,1.26,1.29)},
    ],
  };
  if (plane === "flash") return {
    opacity: t.interpolate({inputRange: [0,.16,.29,.43,.58,.74,.96,1], outputRange: [0,0,1,.28,1,.5,0,0]}),
    transform: [{translateY: drift(14,14,7,0,-6,-10,-14)}, {scale: scale(.65,.7,1,.87,1.04,.98,.85)}],
  };
  if (tier === 10) return plane === "jewel"
    ? {transform: [{rotate: turn(0,-7,4,-3,1,0,0)}, {translateY: drift(0,4,-4,2,0,0,0)}]}
    : {transform: [{scale: scale(1,.93,1.055,.99,1.025,1,1)}]};
  if (tier === 20) return plane === "body"
    ? {transform: [{translateY: drift(0,4,-6,1,-2,0,0)}]}
    : {transform: [{rotate: turn(0,-21*s,7*s,-12*s,4*s,-2*s,0)}]};
  if (tier === 30) {
    if (plane === "body") return {transform: [{scaleX: scale(1,.92,1.07,1.02,1,1,1)}]};
    if (plane === "jewel") return {transform: [{translateY: drift(0,8,-14,-8,-12,-4,0)}, {scale: scale(1,.92,1.06,1,1.02,1,1)}]};
    return {transform: [{rotate: turn(0,12*s,-10*s,-4*s,-7*s,-2*s,0)}]};
  }
  if (tier === 40) return plane === "jewel"
    ? {transform: [{scale: scale(1,.72,1.14,.91,1.06,1,1)}, {rotate: turn(0,-15,14,0,6,0,0)}]}
    : {transform: [{translateX: drift(0,-9*s,3*s,0,-4*s,-1*s,0)}, {rotate: turn(0,-8*s,2*s,0,-4*s,-1*s,0)}]};
  if (plane === "jewel") return {transform: [{rotate: turn(0,-9,12,-7,5,-2,0)}, {scaleY: scale(1,.83,1.05,.95,1.03,1,1)}]};
  if (plane === "body") return {transform: [{translateY: drift(0,8,-7,0,-4,-1,0)}]};
  return {transform: [{rotate: turn(0,-29*s,10*s,-13*s,6*s,-4*s,0)}, {scaleX: scale(1,.87,1,.95,1,.99,1)}]};
}

export const GifterMedal = memo(function GifterMedal({ tier, size, play = "still" }: Props) {
  const t = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (play === "still") return;
    let mounted = true, reduced = true, active = AppState.currentState === "active";
    let changed = false, didPlay = false;
    let animation: Animated.CompositeAnimation | undefined;
    function sync() {
      animation?.stop();
      t.setValue(0);
      if (!mounted || !active || reduced || (play === "once" && didPlay)) return;
      didPlay = true;
      const run = Animated.timing(t, {
        duration: duration[tier], toValue: 1, useNativeDriver: true,
        easing: Easing.linear, isInteraction: false,
      });
      animation = play === "loop" ? Animated.loop(run) : run;
      animation.start();
    }
    const state = AppState.addEventListener("change", next => {
      active = next === "active";
      sync();
    });
    const pref = AccessibilityInfo.addEventListener("reduceMotionChanged", value => {
      changed = true; reduced = value; sync();
    });
    void AccessibilityInfo.isReduceMotionEnabled().then(value => {
      if (mounted && !changed) { reduced = value; sync(); }
    }).catch(() => undefined);
    return () => {
      mounted = false; animation?.stop(); t.setValue(0);
      state.remove(); pref.remove();
    };
  }, [tier, play, t]);

  const box = { width: size, height: size };
  const still = play === "still";
  const parts: Plane[] = still ? planes[tier] : [...planes[tier], "flash"];
  if (!still && size >= 72) parts.push("trail");
  return <View style={box} pointerEvents="none" accessible={false}>
    {parts.map(plane => {
      const drawing = <GifterArt tier={tier} plane={plane} size={size} />;
      const position = { ...box, position: "absolute" as const, top: 0, left: 0 };
      return still
        ? <View key={plane} style={position}>{drawing}</View>
        : <Animated.View key={plane} style={[position, motion(tier, plane, t, size)]}>{drawing}</Animated.View>;
    })}
  </View>;
});

// A local tap never broadcasts an event or writes an award to inventory.
export function GifterSpotlight({ tier, level, name, space }: {
  tier: Tier; level: number; name: string; space: number;
}) {
  // A busy transcript or a short viewport puts the medal beside Activities.
  const small = space < 70;
  const size = small ? 74 : Math.min(150, space + 45);
  const fade = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const run = Animated.timing(fade, {
      toValue: 1, duration: 3430, useNativeDriver: true, isInteraction: false, easing: Easing.linear,
    });
    run.start();
    return () => run.stop();
  }, [fade]);
  return <Animated.View pointerEvents="none" style={{
    position: "absolute", alignItems: "center", top: -82,
    ...(small ? {right: 5, width: "54%" as const, flexDirection: "row" as const, justifyContent:"flex-end" as const}
      : {width: "100%" as const}),
    opacity: fade.interpolate({inputRange: [0,.055,.9,1], outputRange: [0,1,1,0]}),
  }}>
    {!small && <View style={{position:"absolute", top:(size - 198)/2}}><GifterLight tier={tier}/></View>}
    <GifterMedal tier={tier} size={size} play="once" />
    <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${name}, Gifter level ${level}, ${gifterTitles[tier]}`}
      style={{ maxWidth:"90%", flexShrink:1, borderRadius:22, borderWidth:1, borderColor:"#FFE2A08C",
        backgroundColor:"#190E2AEF", paddingHorizontal:small ? 8 : 13, paddingVertical:6, alignItems:"center" }}>
      {small ? <>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{fontWeight:"800", color:"#FFE4A5", fontSize:13}}>{gifterTitles[tier]}</Text>
        <Text numberOfLines={1} style={{color:"#FFF8F5", fontSize:12}}>Gifter {level}</Text>
      </> : <View style={{flexDirection:"row",alignItems:"center"}}>
        <Text style={{fontWeight:"800", color:"#FFE4A5", fontSize:14}}>{gifterTitles[tier]}</Text>
        <Text numberOfLines={1} style={{flexShrink:1, color:"#FFF8F5", fontSize:13, marginLeft:4}}>· {name}</Text>
        <Text style={{color:"#FFF8F5", fontSize:13}}> · GLV.{level}</Text>
      </View>}
    </View>
  </Animated.View>;
}
