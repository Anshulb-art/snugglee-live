import { useRoomTone } from "./RoomTone";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import type { RoomIdentity, RoomNotice } from "../hooks/useRoomSocial";
import { supabase } from "../services/supabase";
import { AnimatedEntranceSequence, SequenceEntranceVariant } from "../components/AnimatedEntranceSequence";
import { resolveEntrance } from "../components/entranceCatalog";
import { entranceDurationMs } from "../components/entrancePlayback";
import { nobilityRank } from "../components/nobilityRanks";
import { NobilityArrival } from "./NobilityArrival";
import { ink } from "./RoomSurface";
const noIdentities: Record<string, RoomIdentity> = {};
const suffix: Record<string, string> = { joined: "joined the room", followed_host: "followed the host", left: "left the room", joined_mic: "joined the microphone", left_mic: "left the microphone", seat_moved: "moved microphone", admin_added: "is now a room admin", admin_removed: "is no longer a room admin" };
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
/** Bounded, one-shot room events. New arrivals never restart the active entrance. */
export function RoomJoinEvent({ notices,quiet=false, onPerson, children, startedAt, visitKey, identities = noIdentities }: { notices: RoomNotice[]; quiet?:boolean; identities?: Record<string, RoomIdentity>; onPerson: (id: string) => void; children?: React.ReactNode; startedAt?: string | null; visitKey?: string }) {
  const [queue, setQueue] = useState<Array<RoomNotice & { nobilityTier?: number }>>([]), [entrance, setEntrance] = useState<SequenceEntranceVariant | null>(null);
  const [entranceName, setEntranceName] = useState("");
  const playbackDeadline = useRef<{ id: string; start: () => void } | null>(null);
  const seen = useRef(noticeHistory(visitKey)), started = useRef(Date.now());
  const current = quiet ? null : queue[0] ?? null;
  const tier = current?.nobilityTier ?? 0;
  const rank = nobilityRank(tier);
  const activeId = useRef<string | null>(null), completed = useRef<string | null>(null);
  activeId.current = current?.id ?? null;
  useEffect(() => {
    // Wait for the server visit boundary. Initial room loading can take longer
    // than a second, so mount time would discard the viewer's own arrival.
    if (startedAt === null) return;
    const boundary = startedAt === undefined ? started.current - 1000 : Date.parse(startedAt);
    const fresh = notices.filter(n => !seen.current.has(n.id) && Date.parse(n.created_at) >= boundary);
    for (const n of notices) seen.current.add(n.id);
    while (seen.current.size > 256) seen.current.delete(seen.current.values().next().value!);
    if (quiet) {
      setQueue(previous => previous.length ? [] : previous);
      return;
    }
    if (fresh.length) {
      const entries = fresh.map(n => ({ ...n, nobilityTier: n.kind === "joined" ? identities[n.user_id]?.aristocracy : undefined }));
      setQueue(previous => [...previous, ...entries].slice(0, 8));
    }
  }, [identities, notices, startedAt, quiet]);
  const finish = useCallback(() => {
    const id = current?.id;
    if (!id || activeId.current !== id || completed.current === id) return;
    completed.current = id;
    setEntrance(null);
    setQueue(previous => previous[0]?.id === id ? previous.slice(1) : previous);
  }, [current?.id]);
  const startedPlaying = useCallback(() => {
    if (current?.id && activeId.current === current.id && playbackDeadline.current?.id === current.id) playbackDeadline.current.start();
  }, [current?.id]);
  useEffect(() => {
    setEntrance(null);
    setEntranceName("");
    if (!current) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let playing = false, duration = entranceDurationMs();
    // Bound the lookup separately. Once artwork starts, give it its entire
    // authored duration instead of spending the animation budget on a network call.
    const timeout = setTimeout(finish, current.kind === "joined" ? 3000 : 2400);
    playbackDeadline.current = { id: current.id, start: () => {
      if (!active || playing) return;
      playing = true;
      clearTimeout(timeout);
      clearTimeout(timer);
      timer = setTimeout(finish, duration + 750);
    } };
    if (current.kind === "joined") {
      void Promise.resolve(supabase.from("user_cosmetics").select("cosmetics(type,sku,name)").eq("user_id", current.user_id).eq("equipped", true).or("expires_at.is.null,expires_at.gt." + new Date().toISOString())).then(({ data, error }) => {
        if (!active) return;
        const entry = !error && (data ?? []).map((x: any) => Array.isArray(x.cosmetics) ? x.cosmetics[0] : x.cosmetics).find((x: any) => x?.type === "entrance");
        const variant = entry ? resolveEntrance(entry.sku, entry.name) : null;
        if (variant) {
          duration = entranceDurationMs(variant);
          clearTimeout(timeout);
          timer = setTimeout(finish, 5000);
          setEntranceName(entry.name || "Room entrance");
          setEntrance(variant);
        }
        else { clearTimeout(timeout); timer = setTimeout(finish, 2400); }
      }).catch(() => { if (active) { clearTimeout(timeout); timer = setTimeout(finish, 2400); } });
    }
    return () => { active = false; clearTimeout(timeout); clearTimeout(timer); if (playbackDeadline.current?.id === current.id) playbackDeadline.current = null; };
  }, [current?.id, finish]);
  const tone = useRoomTone();
  return <>
    <View testID="room-stage-surface" style={{ position: "relative", flexShrink: 1, width: "100%" }}>
      {children}
      {current && rank && children ? <NobilityArrival key={current.id} name={current.display_name} tier={tier} rank={rank}/> : null}
      {entrance && current && children ? <View testID="room-entrance-overlay" pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, zIndex: 4, overflow: "hidden" }}>
        <View style={{ position: "absolute", top: 0, bottom: 48, left: 0, right: 0 }}><AnimatedEntranceSequence key={current.id} variant={entrance} compact={false} loop={false} onStart={startedPlaying} onComplete={finish} onError={finish}/></View>
        <View testID="room-arrival-identity" accessible accessibilityLabel={`${current.display_name} arrived · ${entranceName}`} style={{ position: "absolute", bottom: 4, left: 20, right: 20, height: 40, alignItems: "center", justifyContent: "center", backgroundColor: "#101820EB", borderRadius: 12, borderWidth: 1, borderColor: "#D6BC8938", paddingHorizontal: 14 }}>
          <Text numberOfLines={1} style={{ color: tone.accent, fontSize: 13, fontWeight: "600", maxWidth: "100%" }}>{current.display_name}</Text>
          <Text numberOfLines={1} style={{ color: tone.muted, fontSize: 9, letterSpacing: .6, marginTop: 2, maxWidth: "100%" }}>{entranceName} · ARRIVED</Text>
        </View>
      </View> : null}
    </View>
    <View pointerEvents="box-none" style={{ height: 27, justifyContent: "center", paddingHorizontal: 16, zIndex: 8 }}>
    {current ? <Pressable accessibilityRole="button" accessibilityLabel={`View ${current.display_name}`} onPress={() => onPerson(current.user_id)} hitSlop={{ top: 8, bottom: 8 }}><Text numberOfLines={1} style={{ color: tone.muted, fontSize: 11 }}><Text style={{ color: tone.accent }}>{current.display_name}</Text> {suffix[current.kind] ?? "updated their room status"}</Text></Pressable> : null}
    </View>
  </>;
}
