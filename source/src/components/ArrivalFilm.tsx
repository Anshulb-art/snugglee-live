import React, { memo, useCallback, useLayoutEffect, useRef, useState } from "react";
import { AppState, Image, type ImageSourcePropType, StyleSheet, View } from "react-native";

type Props = {
  sheets: readonly ImageSourcePropType[];
  durationMs?: number;
  frames?: number;
  onStart?: () => void;
  onError?: (message: string) => void;
  onComplete?: () => void;
  onDecodeError?: () => void;
  /** A local replacement owns playback if no film frame has been shown. */
  onUnavailable?: () => void;
};

const columns = 3,
  rows = 4,
  perSheet = columns * rows;

const aspect = 672 / 384;
const failed = "Couldn’t load the entrance. Try again.";
type Buffer = { frame: number; next: number };
type SheetEvent = (page: number, error: boolean) => void;

// Keep the same native image mounted when a hidden, decoded sheet becomes
// visible. Stable callbacks also prevent react-native-web reloading on a tick.
const Sheet = memo(function Sheet({
  page,
  source,
  width,
  cell,
  report,
}: {
  page: number;
  source: ImageSourcePropType;
  width: number;
  cell: number | null;
  report: SheetEvent;
}) {
  const ready = useCallback(() => report(page, false), [page, report]);
  const error = useCallback(() => report(page, true), [page, report]);
  const height = width / aspect;
  const tile = cell ?? 0;
  return (
    <Image
      source={source}
      accessible={false}
      fadeDuration={0}
      resizeMode="stretch"
      resizeMethod="scale"
      onLoad={ready}
      onError={error}
      style={{
        position: "absolute",
        left: 0,
        top: 0,
        width: width * columns,
        height: height * rows,
        opacity: cell === null ? 0 : 1,
        transform: [
          { translateX: -(tile % columns) * width },
          { translateY: -Math.floor(tile / columns) * height },
        ],
      }}
    />
  );
});

/** Silent, one-shot sheet playback. No audio session, media controls or video
 * decoder. Supply a stable sheet list and key each new arrival by its visit. */
export function ArrivalFilm({ sheets, frames = 192, durationMs = 8000, onStart, onComplete, onError, onDecodeError, onUnavailable }: Props) {
  // The nine-second 2D portrait has six blank cells at the end of its final sheet.
  const frameCount = frames;
  const sheetCount = Math.ceil(frameCount / perSheet);
  const duration = Number.isFinite(durationMs) ? Math.min(12000, Math.max(4000, durationMs)) : 8000;
  const [width, setWidth] = useState(0);
  const [buffer, setBuffer] = useState<Buffer | null>({ frame: 0, next: 1 });
  const callbacks = useRef({ onStart, onComplete, onError, onDecodeError, onUnavailable });
  callbacks.current = { onStart, onComplete, onError, onDecodeError, onUnavailable };
  const handler = useRef<SheetEvent | null>(null);
  const report = useCallback<SheetEvent>((page, error) => handler.current?.(page, error), []);

  useLayoutEffect(() => {
    let active = true;
    let start: number | null = null;
    let frame = 0,
      next = 1,
      ready = false;
    let raf: number | undefined;
    let timer: ReturnType<typeof setTimeout>;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") finish();
    });
    function dispose() {
      if (!active) return;
      active = false;
      handler.current = null;
      subscription?.remove();
      clearTimeout(timer);
      if (raf !== undefined) cancelAnimationFrame(raf);
    }
    function finish(message?: string) {
      if (!active) return;
      dispose();
      setBuffer(null);
      if (message && start === null && callbacks.current.onUnavailable) {
        callbacks.current.onUnavailable();
        return;
      }
      if (message) callbacks.current.onError?.(message);
      callbacks.current.onComplete?.();
    }
    function tick() {
      if (!active || start === null) return;
      const elapsed = Math.max(0, Date.now() - start);
      if (elapsed >= duration) return finish();
      const target = Math.floor((elapsed * frameCount) / duration);
      let page = Math.floor(frame / perSheet);
      const wanted = Math.floor(target / perSheet);
      if (wanted >= next && ready) {
        page = next;
        // A dropped render can span several sheets. Skip directly to the
        // required sheet after promoting the last decoded one.
        next = Math.max(page + 1, wanted);
        ready = false;
      }
      // Hold the final valid cell through a slow decode. Never expose a
      // partially loaded image or wrap the old sheet back to its first tile.
      const visible = Math.min(target, (page + 1) * perSheet - 1);
      if (visible > frame) {
        frame = visible;
        setBuffer({ frame, next });
      }
      raf = requestAnimationFrame(tick);
    }
    handler.current = (page, error) => {
      if (!active || (page !== Math.floor(frame / perSheet) && page !== next)) return;
      if (error) {
        callbacks.current.onDecodeError?.();
        return finish(failed);
      }
      if (page === next) ready = true;
      if (page !== 0 || start !== null) return;
      start = Date.now();
      clearTimeout(timer);
      timer = setTimeout(() => finish(), duration);
      raf = requestAnimationFrame(tick);
      callbacks.current.onStart?.();
    };
    if (AppState.currentState !== "active") finish();
    else if (!Number.isInteger(frames) || frames < 1 || sheets.length !== sheetCount || sheets.some((sheet) => sheet == null)) finish(failed);
    // Leave room inside the live queue's five-second loading budget for
    // the bundled animation. A slow layout alone never evicts a good pack.
    else timer = setTimeout(() => finish(failed), callbacks.current.onUnavailable ? 1200 : 4500);
    return dispose;
  }, [sheets, duration, report, frames, frameCount, sheetCount]);

  if (!buffer) return null;
  const page = Math.floor(buffer.frame / perSheet);
  return (
    <View
      testID="arrival-film"
      pointerEvents="none"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        StyleSheet.absoluteFill,
        { alignItems: "center", justifyContent: "center", overflow: "hidden" },
      ]}
      onLayout={({ nativeEvent: { layout } }) => {
        const fit = Math.min(layout.width, layout.height * aspect);
        if (fit > 0 && Number.isFinite(fit)) setWidth(fit);
      }}
    >
      {width > 0 && (
        <View style={{ width, height: width / aspect, overflow: "hidden" }}>
          {[page, buffer.next].map(
            (index) =>
              index < sheets.length && (
                <Sheet
                  key={index}
                  page={index}
                  source={sheets[index]}
                  width={width}
                  cell={index === page ? buffer.frame % perSheet : null}
                  report={report}
                />
              ),
          )}
        </View>
      )}
    </View>
  );
}
