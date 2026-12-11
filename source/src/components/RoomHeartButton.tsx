import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Heart } from "lucide-react-native";
function HeartParticle({
  id,
  done,
}: {
  id: number;
  done: (id: number) => void;
}) {
  const value = useRef(new Animated.Value(0)).current;
  const onDone = useRef(done);
  onDone.current = done;
  useEffect(() => {
    const a = Animated.timing(value, {
      toValue: 1,
      duration: 1600,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    });
    a.start(({ finished }) => {
      if (finished) onDone.current(id);
    });
    return () => a.stop();
  }, [id, value]);
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        s.particle,
        {
          opacity: value.interpolate({
            inputRange: [0, 0.15, 0.7, 1],
            outputRange: [0, 1, 1, 0],
          }),
          transform: [
            {
              translateY: value.interpolate({
                inputRange: [0, 1],
                outputRange: [0, -130],
              }),
            },
            {
              translateX: value.interpolate({
                inputRange: [0, 0.5, 1],
                outputRange: [0, id % 2 ? 18 : -18, id % 2 ? -8 : 8],
              }),
            },
            {
              scale: value.interpolate({
                inputRange: [0, 0.3, 1],
                outputRange: [0.6, 1.2, 0.8],
              }),
            },
          ],
        },
      ]}
    >
      <Heart size={23} color="#FFA9D4" fill="#F274AD" />
    </Animated.View>
  );
}
export function RoomHeartButton({
  total,
  busy,
  enabled,
  onHeart,
  onInfo,
}: {
  total: number | null;
  busy: boolean;
  enabled: boolean;
  onHeart: () => Promise<boolean>;
  onInfo: () => void;
}) {
  const [particles, setParticles] = useState<number[]>([]);
  const seq = useRef(0),
    pending = useRef(false),
    mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  async function tap() {
    if (pending.current || busy || !enabled) return;
    pending.current = true;
    try {
      if ((await onHeart()) && mounted.current)
        setParticles((p) => [...p.slice(-5), ++seq.current]);
    } finally {
      pending.current = false;
    }
  }
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Send a free heart. ${total ?? 0} room hearts.`}
        accessibilityHint="Increases room hearts without spending coins"
        accessibilityState={{ disabled: !enabled || busy }}
        disabled={!enabled || busy}
        onPress={() => void tap()}
        onLongPress={onInfo}
        style={[s.button, !enabled && { opacity: 0.4 }]}
      >
        <Heart size={19} color="#FFADC9" fill="#9B3564" />
        <View>
          <Text style={s.count}>
            {total === null ? "—" : total.toLocaleString()}
          </Text>
          <Text style={s.label}>{busy ? "Sending…" : "+ Heart"}</Text>
        </View>
      </Pressable>
      {particles.map((id) => (
        <HeartParticle
          key={id}
          id={id}
          done={(key) => setParticles((p) => p.filter((x) => x !== key))}
        />
      ))}
    </View>
  );
}
const s = StyleSheet.create({
  button: {
    minWidth: 95,
    minHeight: 45,
    borderRadius: 25,
    paddingHorizontal: 13,
    paddingVertical: 5,
    backgroundColor: "#4B29466E",
    borderWidth: 1,
    borderColor: "#B7739560",
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  count: { fontSize: 14, color: "#FFEAF3", fontWeight: "800" },
  label: { fontSize: 10, color: "#E2B8CB", marginTop: 1 },
  particle: { position: "absolute", right: 30, top: 8, zIndex: 150 },
});
