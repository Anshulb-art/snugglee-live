import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";
export function useGameMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    if (!AccessibilityInfo?.isReduceMotionEnabled) return;
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (active) setReduced(value);
      })
      .catch(() => {});
    const listener = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduced,
    );
    return () => {
      active = false;
      listener.remove();
    };
  }, []);
  return reduced;
}
