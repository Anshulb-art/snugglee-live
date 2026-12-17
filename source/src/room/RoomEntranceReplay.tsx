import type { EntranceStyle } from "./entranceStyle";
import React, { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import {
  AnimatedEntranceSequence,
  type SequenceEntranceVariant,
} from "../components/AnimatedEntranceSequence";
import { entranceDurationMs } from "../components/entrancePlayback";
import { RoomEntranceBanner, useEntranceMotionPreference } from "./RoomEntranceBanner";

/** Play the room composition locally. The preview has no membership or arrival transport. */
export function RoomEntranceReplay({
  sku,
  name,
  uri,
  mode = "ride",
  frameSku,
  entranceName,
  variant,
  onError,
  onComplete,
}: {
  sku: string;
  name: string;
  mode?: EntranceStyle;
  uri?: string | null;
  frameSku?: string;
  entranceName: string;
  variant: SequenceEntranceVariant;
  onError: (message: string) => void;
  onComplete: () => void;
}) {
  const [started, setStarted] = useState(false);
  const reduced = useEntranceMotionPreference();
  const complete = useRef(onComplete);
  complete.current = onComplete;
  useEffect(() => {
    if (!reduced) return;
    const timeout = setTimeout(() => complete.current(), 2500);
    return () => clearTimeout(timeout);
  }, [reduced]);
  return (
    <View
      pointerEvents="none"
      style={{
        width: "100%",
        height: mode === "cinematic" ? 382 : mode === "banner" ? 80 : 248,
        borderRadius: 16,
        overflow: "hidden",
        backgroundColor: "#0C0916",
        justifyContent: "center",
      }}
    >
      <RoomEntranceBanner
        name={name}
        mode={mode}
        uri={uri}
        frameSku={frameSku}
        entranceName={entranceName}
        variant={variant}
        sku={sku}
        durationMs={entranceDurationMs(variant)}
        reducedMotion={reduced === true}
        progress={started ? undefined : 0}
      >
        {reduced === false ? (
          <AnimatedEntranceSequence
            variant={variant}
            cinematic
            loop={false}
            onStart={() => setStarted(true)}
            onComplete={onComplete}
            onError={onError}
          />
        ) : null}
      </RoomEntranceBanner>
    </View>
  );
}
