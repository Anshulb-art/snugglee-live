import { readEntranceStyle, type EntranceStyle } from "./entranceStyle";
import { useRoomTone } from "./RoomTone";
import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { Animated, Pressable, Text, View } from "react-native";
import type { RoomIdentity, RoomNotice } from "../hooks/useRoomSocial";
import { supabase } from "../services/supabase";
import { AnimatedEntranceSequence, SequenceEntranceVariant } from "../components/AnimatedEntranceSequence";
import { resolveEntrance, isRetiredEntrance } from "../components/entranceCatalog";
import { entranceDurationMs } from "../components/entrancePlayback";
import { nobilityRank } from "../components/nobilityRanks";
import { NobilityArrival } from "./NobilityArrival";
import { RoomEntranceBanner, useEntranceMotionPreference } from "./RoomEntranceBanner";
const noIdentities: Record<string, RoomIdentity> = {};
const suffix: Record<string, string> = {
  joined: "joined the room",
  followed_host: "followed the host",
  left: "left the room",
  joined_mic: "joined the microphone",
  left_mic: "left the microphone",
  seat_moved: "moved microphone",
  admin_added: "is now a room admin",
  admin_removed: "is no longer a room admin",
};
// Screens may unmount while a voice visit remains in the mini-player. Keep a
// small memory-only history so returning cannot replay that visit's arrivals.
const visitNoticeHistory = new Map<string, Set<string>>();
function noticeHistory(visitKey?: string) {
  if (!visitKey) return new Set<string>();
  let history = visitNoticeHistory.get(visitKey);
  if (!history) {
    history = new Set<string>();
    visitNoticeHistory.set(visitKey, history);
    while (visitNoticeHistory.size > 8) visitNoticeHistory.delete(visitNoticeHistory.keys().next().value!);
  }
  return history;
}
type Lookup = {
  user_id: string;
  expires_at: string | null;
  equipped: boolean;
  cosmetics: Cosmetic | Cosmetic[] | null;
};
type Cosmetic = { type: string; sku: string; name: string; active: boolean };
type Equipped = {
  style: EntranceStyle;
  frameSku?: string;
  sku: string;
  name: string;
  variant?: SequenceEntranceVariant;
  expiresAt: number;
};
type QueuedNotice = RoomNotice & { plain?: boolean };
type Arrival = {
  id: string;
  item?: Equipped;
  duration: number;
  phase: "loading" | "playing" | "rank" | "still";
};
const compactDuration = 1600;
const noticeDuration = 2400;

function equippedEntrance(rows: Lookup[], userId: string, style: EntranceStyle): Equipped | undefined {
  for (const row of rows) {
    if (row.user_id !== userId || row.equipped !== true) continue;
    const expiresAt = row.expires_at === null ? Infinity : Date.parse(row.expires_at);
    if (!(expiresAt > Date.now())) continue;
    const entry = Array.isArray(row.cosmetics) ? row.cosmetics[0] : row.cosmetics;
    if (entry?.type !== "entrance" || entry.active !== true || !entry.name?.trim() || !entry.sku?.trim())
      continue;
    if (isRetiredEntrance(entry.sku, entry.name)) continue;
    const variant = resolveEntrance(entry.sku, entry.name);
    const safeUntil = Date.now() + 5000 + entranceDurationMs(variant);
    const border = rows.find((record) => {
      const cosmetic = Array.isArray(record.cosmetics) ? record.cosmetics[0] : record.cosmetics;
      return (
        record.user_id === userId &&
        record.equipped === true &&
        cosmetic?.type === "frame" &&
        cosmetic.active === true &&
        !!cosmetic.sku?.trim() &&
        (record.expires_at === null || Date.parse(record.expires_at) > safeUntil)
      );
    })?.cosmetics;
    return {
      style,
      frameSku: (Array.isArray(border) ? border[0] : border)?.sku,
      sku: entry.sku,
      name: entry.name.trim(),
      variant,
      expiresAt,
    };
  }
}

// Navigation transitions can briefly mount two stages. Only the front stage
// owns playback. Keep no account, player or timer references between mounts.
const stages = new Set<symbol>();
const observers = new Set<() => void>();
function observeStage(listener: () => void) {
  observers.add(listener);
  return () => {
    observers.delete(listener);
  };
}
function useFrontStage(hidden: boolean) {
  const [id] = useState(() => Symbol());
  const front = useSyncExternalStore(
    observeStage,
    () => [...stages].at(-1) === id,
    () => false,
  );
  useLayoutEffect(() => {
    if (hidden) return;
    stages.add(id);
    observers.forEach((notify) => notify());
    return () => {
      stages.delete(id);
      observers.forEach((notify) => notify());
    };
  }, [id, hidden]);
  return front && !hidden;
}

/** Bounded, one-shot room events. New arrivals never restart the active entrance. */
export function RoomJoinEvent({
  roomId,
  notices,
  quiet = false,
  entrancesEnabled = true,
  paused = false,
  onPerson,
  avatarFor,
  arrivalRibbon,
  idleBanner,
  children,
  startedAt,
  visitKey,
  identities = noIdentities,
}: {
  roomId: string;
  notices: RoomNotice[];
  quiet?: boolean;
  entrancesEnabled?: boolean;
  paused?: boolean;
  identities?: Record<string, RoomIdentity>;
  onPerson: (id: string) => void;
  avatarFor?: (id: string) => string | null | undefined;
  arrivalRibbon?: (id: string, name: string) => React.ReactNode;
  idleBanner?: React.ReactNode;
  children?: React.ReactNode;
  startedAt?: string | null;
  visitKey?: string;
}) {
  const tone = useRoomTone();
  const motionPreference = useEntranceMotionPreference();
  const reduced = motionPreference !== false;
  const hidden = quiet || paused || !children;
  const front = useFrontStage(hidden);
  const [queue, setQueue] = useState<QueuedNotice[]>([]);
  const [arrival, setArrival] = useState<Arrival | null>(null);
  const seen = useRef(noticeHistory(visitKey)),
    started = useRef(Date.now());
  const current = !front || motionPreference === null ? null : (queue[0] ?? null);
  const identity = current?.kind === "joined" ? identities[current.user_id] : undefined;
  const tier = identity?.user_id === current?.user_id ? (identity?.aristocracy ?? 0) : 0;
  const rank = nobilityRank(tier);
  const latest = useRef({ id: current?.id, reduced, rank });
  latest.current = { id: current?.id, reduced, rank };
  const playback = useRef<{ id: string; start: () => void; still: () => void; complete: () => void } | null>(
    null,
  );
  const active = entrancesEnabled && !current?.plain && arrival?.id === current?.id ? arrival : null;

  useEffect(() => {
    if (!front) {
      setQueue((previous) => (previous.length ? [] : previous));
      setArrival(null);
      // Do not steal shared visit notices before the foreground stage claims them.
      if (!hidden) return;
    }
    // Wait for the server visit boundary. Loading mustn't discard the viewer's own arrival.
    if (startedAt === null) return;
    const boundary = startedAt === undefined ? started.current - 1000 : Date.parse(startedAt);
    const fresh: QueuedNotice[] = [];
    for (const n of notices) {
      if (!seen.current.has(n.id) && Date.parse(n.created_at) >= boundary) fresh.push(n);
      seen.current.add(n.id);
    }
    while (seen.current.size > 256) seen.current.delete(seen.current.values().next().value!);
    if (hidden) return;
    if (fresh.length || !entrancesEnabled)
      setQueue((previous) => {
        if (!fresh.length && !previous.some((n) => n.kind === "joined" && !n.plain)) return previous;
        // Discard queued joins for people who have left, including when both
        // events arrive in one server snapshot or the user immediately rejoins.
        const entries = [...previous, ...fresh];
        const latestPresence = new Map<string, RoomNotice>();
        for (const n of entries) {
          if (n.kind !== "joined" && n.kind !== "left") continue;
          const last = latestPresence.get(n.user_id);
          if (!last || Date.parse(last.created_at) <= Date.parse(n.created_at))
            latestPresence.set(n.user_id, n);
        }
        return entries
          .filter((n) => (n.kind !== "joined" && n.kind !== "left") || latestPresence.get(n.user_id) === n)
          .slice(0, 8)
          // Remember the choice at arrival, including waiting joins. Re-enabling
          // effects should never trigger a backlog or hide moderation notices.
          .map((n) => !entrancesEnabled && n.kind === "joined" && !n.plain ? { ...n, plain: true } : n);
      });
  }, [notices, startedAt, hidden, front, entrancesEnabled]);

  const finish = useCallback(() => {
    const id = current?.id;
    if (!id || latest.current.id !== id) return;
    playback.current = null;
    setArrival((previous) => (previous?.id === id ? null : previous));
    setQueue((previous) => (previous[0]?.id === id ? previous.slice(1) : previous));
  }, [current?.id]);

  const startedPlaying = useCallback(() => {
    const player = playback.current;
    if (player && player.id === current?.id) player.start();
  }, [current?.id]);
  const completed = useCallback(() => {
    const player = playback.current;
    if (player && player.id === current?.id) player.complete();
  }, [current?.id]);
  const artFailed = useCallback(() => {
    const player = playback.current;
    if (player && player.id === current?.id) player.still();
  }, [current?.id]);

  useEffect(() => {
    if (!current) return;
    const id = current.id;
    let live = true,
      resolved = false,
      startedArt = false,
      fallback = false;
    let item: Equipped | undefined;
    let deadline: ReturnType<typeof setTimeout>;
    const valid = () => live && latest.current.id === id && playback.current?.id === id;
    const show = (phase: Arrival["phase"], duration: number, timeout = duration) => {
      if (!valid()) return;
      clearTimeout(deadline);
      // A late texture load cannot extend a temporary entitlement.
      const remaining = item ? item.expiresAt - Date.now() : Infinity;
      if (remaining <= 0) {
        finish();
        return;
      }
      setArrival({ id, phase, item, duration });
      deadline = setTimeout(finish, Math.min(timeout, remaining));
    };
    const still = () => {
      if (!valid() || fallback || !resolved) return;
      fallback = true;
      show("still", compactDuration);
    };
    const start = () => {
      if (!valid() || startedArt || !item?.variant || fallback) return;
      if (latest.current.reduced) {
        still();
        return;
      }
      startedArt = true;
      const duration = entranceDurationMs(item.variant);
      show("playing", duration, duration + 750);
    };
    // An image failure calls both onError and onComplete. Let the fallback keep its own deadline.
    playback.current = {
      id,
      start,
      still,
      complete: () => {
        if (!fallback && valid()) finish();
      },
    };
    if (current.kind !== "joined" || current.plain) {
      deadline = setTimeout(finish, noticeDuration);
    } else {
      const settle = (entry?: Equipped) => {
        if (!valid() || resolved) return;
        resolved = true;
        item = entry;
        if (!item && !latest.current.rank) {
          show("still", noticeDuration);
          return;
        }
        if (latest.current.reduced || (item && !item.variant)) {
          still();
          return;
        }
        if (!item) {
          show("rank", noticeDuration);
          return;
        }
        // The nameplate is available immediately. Start its movement together
        // with the first authored frame, after the separate asset load budget.
        show("loading", entranceDurationMs(item.variant), 5000);
      };
      deadline = setTimeout(() => {
        if (latest.current.rank) settle();
        else finish();
      }, 3000);
      void (async () => {
        try {
          const preference = latest.current.reduced ? null : readEntranceStyle(current.user_id);
          const { data, error } = await supabase.rpc("room_member_art", {
            p_room_id: roomId, p_members: [current.user_id],
          });
          if (!valid()) return;
          const style = !error && data?.length ? await preference : null;
          if (valid())
            settle(error ? undefined : equippedEntrance(data ?? [], current.user_id, style ?? "ride"));
        } catch {
          settle();
        }
      })();
    }
    return () => {
      live = false;
      clearTimeout(deadline);
      if (playback.current?.id === id) playback.current = null;
    };
  }, [current, finish, roomId]);

  useEffect(() => {
    if (reduced) artFailed();
  }, [reduced, artFailed]);

  const item = active?.item;
  const playing = active?.phase === "playing";
  // Share the banner's native clock. The seats stay mounted and retain their
  // layout while their names and frames dissolve behind the arriving member.
  const showArt = !reduced && (playing || active?.phase === "loading");
  const mode = showArt ? (item?.style ?? "ride") : "ride";
  const banner = mode === "banner";
  const cinema = mode === "cinematic";
  const sceneId = playing && !reduced && !banner ? active.id : null;
  const scene = React.useMemo(() => {
    if (!sceneId) return null;
    const phase = new Animated.Value(0);
    const seats = phase.interpolate({ inputRange: [0, 0.06, 0.92, 1], outputRange: [1, 0, 0, 1] });
    return { phase, seats };
  }, [sceneId]);

  const overlay =
    current && active && children && item ? (
      <View
        testID="room-entrance-overlay"
        pointerEvents="none"
        style={{
          position: "absolute",
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
          zIndex: 4,
          overflow: "hidden",
        }}
      >
        <View style={showArt ? { flex: 1 } : { position: "absolute", bottom: 0, left: 10, right: 10 }}>
          <RoomEntranceBanner
            key={current.id}
            name={current.display_name}
            uri={avatarFor?.(current.user_id)}
            mode={mode}
            frameSku={item.frameSku}
            entranceName={item.name}
            variant={item.variant}
            sku={item.sku}
            scenePhase={scene?.phase}
            tier={tier}
            durationMs={active.duration}
            reducedMotion={reduced || active.phase === "still"}
            progress={active.phase === "loading" ? 0 : undefined}
          >
            {showArt && item.variant ? (
              <AnimatedEntranceSequence
                variant={item.variant}
                cinematic
                compact={false}
                loop={false}
                onStart={startedPlaying}
                onComplete={completed}
                onError={artFailed}
              />
            ) : null}
          </RoomEntranceBanner>
        </View>
      </View>
    ) : null;
  const ribbon = current?.kind === "joined" && !current.plain && entrancesEnabled
    ? arrivalRibbon?.(current.user_id, current.display_name) : null;
  const actions = (
    <>
      {current ? (
        <Pressable
          style={{ flexShrink: 1 }}
          accessibilityRole="button"
          accessibilityLabel={"View " + current.display_name}
          onPress={() => onPerson(current.user_id)}
          hitSlop={{ top: 8, bottom: 8 }}
        >
          {ribbon ?? (active && (item || rank) ? (
            <View
              style={{
                backgroundColor: tone.panel,
                borderRadius: 13,
                paddingHorizontal: 12,
                height: 26,
                justifyContent: "center",
              }}
            >
              <Text numberOfLines={1} style={{ color: tone.accent, fontSize: 12, fontWeight: "600" }}>
                View profile
              </Text>
            </View>
          ) : (
            <Text numberOfLines={1} style={{ color: tone.muted, fontSize: 11 }}>
              <Text style={{ color: tone.accent }}>{current.display_name}</Text>{" "}
              {suffix[current.kind] ?? "updated their room status"}
            </Text>
          ))}
        </Pressable>
      ) : null}
      {current && item && showArt && children ? (
        <Pressable
          testID="dismiss-entrance"
          accessibilityRole="button"
          accessibilityLabel="Skip entrance"
          onPress={finish}
          hitSlop={{ top: 9, bottom: 9, left: 4, right: 4 }}
          style={{
            marginLeft: "auto",
            paddingHorizontal: 13,
            justifyContent: "center",
            height: 26,
            borderRadius: 13,
            backgroundColor: tone.panel,
          }}
        >
          <Text style={{ color: tone.light, fontSize: 12, fontWeight: "700" }}>Skip</Text>
        </Pressable>
      ) : null}
    </>
  );
  return (
    <>
      <View testID="room-stage-surface" style={{ position: "relative", flexShrink: 1, width: "100%" }}>
        <Animated.View
          style={{ flexShrink: 1, opacity: scene?.seats ?? 1 }}
          pointerEvents={scene ? "none" : "auto"}
          accessibilityElementsHidden={!!scene}
          importantForAccessibility={scene ? "no-hide-descendants" : "auto"}
        >
          {children}
        </Animated.View>
        {mode === "ride" && overlay}
        {current && active && children && !item && rank ? (
          <NobilityArrival
            key={current.id}
            name={current.display_name}
            tier={tier}
            durationMs={active.duration}
            reducedMotion={reduced || active.phase === "still"}
          />
        ) : null}
      </View>

      {banner && current ? (
        <View
          testID="room-banner-lane"
          style={{ height: ribbon ? 102 : 76, flexShrink: 0, justifyContent: "center", paddingHorizontal: 6 }}
        >
          <View style={{ position: "absolute", left: 4, right: 48, top: 0, bottom: ribbon ? 26 : 0 }}>{overlay}</View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={"View " + current.display_name}
            onPress={() => onPerson(current.user_id)}
            style={{ position: "absolute", top: 0, left: 0, right: 52, bottom: 0, justifyContent: "flex-end", alignItems:"center" }}
          >{ribbon}</Pressable>
          <Pressable
            testID="dismiss-entrance"
            accessibilityRole="button"
            accessibilityLabel="Skip entrance"
            onPress={finish}
            style={{
              alignSelf: "flex-end",
              width: 44,
              height: 48,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <View
              style={{
                borderRadius: 18,
                backgroundColor: tone.panel,
                width: 36,
                height: 36,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontWeight: "600", color: tone.light, fontSize: 11 }}>Skip</Text>
            </View>
          </Pressable>
        </View>
      ) : (
        <View
          pointerEvents="box-none"
          style={{ height: 27, alignItems: "center", flexDirection: "row", paddingHorizontal: 16, zIndex: 8 }}
        >
          {!cinema && (current ? actions : !hidden && idleBanner)}
        </View>
      )}
      {cinema && (
        <View
          testID="room-cinematic-surface"
          pointerEvents="box-none"
          style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, zIndex: 16 }}
        >
          {playing && (
            <View
              pointerEvents="auto"
              style={{ position: "absolute", top: "12%", bottom: "18%", left: 0, right: 0 }}
            />
          )}
          {overlay}
          <View
            pointerEvents="box-none"
            style={{
              position: "absolute",
              left: 22,
              right: 22,
              bottom: "21%",
              zIndex: 8,
              flexDirection: "row",
              alignItems: "center",
            }}
          >
            {actions}
          </View>
        </View>
      )}
    </>
  );
}
