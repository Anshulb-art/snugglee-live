import { createElement, useLayoutEffect, useState, type ReactElement } from "react";
import { useCosmeticPack } from "../cosmetics/useCosmeticPack";
import { ArrivalFilm } from "./ArrivalFilm";
import { entranceDurationMs, isRoyalArrival, type ArrivalFilmVariant } from "./entrancePlayback";

type Props = {
  variant: ArrivalFilmVariant;
  children: ReactElement;
  onStart?: () => void;
  onError?: (message: string) => void;
  onComplete?: () => void;
};

// A visit gets one playback. The pack may continue downloading while the
// smaller bundled animation plays, but must never replace it mid-arrival.
export function DownloadableArrival({ variant, children, onStart, onError, onComplete }: Props) {
  const { status, uris, invalidate } = useCosmeticPack(`film/${variant}`);
  const frames = isRoyalArrival(variant) ? 270 : 192;
  const [sheets, select] = useState<{ uri: string }[] | "local" | null>(null);

  useLayoutEffect(() => {
    if (sheets !== null) return;
    if (status === "loading") {
      // Only give a warm cache lookup time to finish. A slow connection
      // must never hold up the room's entrance queue.
      const timeout = setTimeout(() => select("local"), 180);
      return () => clearTimeout(timeout);
    }
    if (status !== "ready" || !uris || uris.length !== Math.ceil(frames / 12)) {
      select("local");
      return;
    }
    // A stable source array prevents the film clock from restarting on
    // unrelated room or cache updates.
    select(uris.map((uri) => ({ uri })));
  }, [status, uris, frames, sheets]);

  if (sheets === null) return null;
  if (sheets === "local") return children;
  return createElement(ArrivalFilm, {
    sheets,
    frames,
    durationMs: entranceDurationMs(variant),
    onStart,
    onComplete,
    onError,
    onDecodeError: invalidate,
    onUnavailable: () => select("local"),
  });
}
