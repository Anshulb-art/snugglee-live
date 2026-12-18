import React, { useEffect, useState } from "react";
import {
  Alert,
  FlatList,
  Pressable,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import { Avatar } from "../components/Avatar";
import { RoomStylePicker } from "./RoomStylePicker";
import { RoomThemePicker } from "../components/RoomThemePicker";
import { getRoomThemeKey } from "../components/LiveRoomBackdrop";
import { saveBuiltInRoomBackground } from "../services/roomBackgrounds";
import { useAuth } from "../context/AuthContext";
import { controlRoomMic, controlRoomSeat } from "../services/mic";
import { supabase } from "../services/supabase";
import { moderationRank } from "../services/roomModeration";
import { useLiveRoom, useRoomVoice } from "./LiveRoomProvider";
import { checkedRpc, liveAction, RoomPerson } from "./api";
import { Action, ink, roomStyles as s, Sheet } from "./RoomSurface";
import { microphoneLabel } from "./microphoneLabels";
export function AudiencePanel({
  onPerson,
  tab: initial = "Audience",
}: {
  onPerson: (p: RoomPerson) => void;
  tab?: string;
}) {
  const { snapshot } = useLiveRoom(),
    [tab, setTab] = useState(initial),
    [search, setSearch] = useState("");
  const members =
    (tab === "Admins"
      ? (snapshot?.admins ?? snapshot?.members)
      : snapshot?.members
    )?.filter(
      (m) =>
        (tab === "Audience" ||
          (tab === "On mic" && m.seat_number !== null) ||
          (tab === "Admins" &&
            ["host", "cohost", "moderator"].includes(m.room_role))) &&
        m.profiles.display_name.toLowerCase().includes(search.toLowerCase()),
    ) ?? [];
  return (
    <View>
      <View style={[s.row, { gap: 6 }]}>
        {["Audience", "On mic", "Admins"].map((t) => (
          <Pressable
            accessibilityRole="tab"
            accessibilityState={{ selected: t === tab }}
            key={t}
            onPress={() => setTab(t)}
            style={{
              padding: 12,
              borderRadius: 12,
              backgroundColor: tab === t ? ink.raised : "transparent",
            }}
          >
            <Text
              style={{ color: tab === t ? ink.text : ink.muted, fontSize: 13 }}
            >
              {t}
            </Text>
          </Pressable>
        ))}
      </View>
      <TextInput
        accessibilityLabel="Search room members"
        placeholder="Search members"
        placeholderTextColor={ink.muted}
        value={search}
        onChangeText={setSearch}
        style={s.field}
      />
      <FlatList
        style={{ maxHeight: 390 }}
        data={members}
        keyExtractor={(m) => m.user_id}
        initialNumToRender={12}
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Open ${item.profiles.display_name}`}
            onPress={() => onPerson(item)}
            style={[
              s.row,
              {
                paddingVertical: 10,
                borderBottomWidth: 1,
                borderColor: ink.line,
              },
            ]}
          >
            <Avatar
              name={item.profiles.display_name}
              uri={item.profiles.avatar_url}
              size={32}
            />
            <View style={{ flex: 1 }}>
              <Text style={s.text}>{item.profiles.display_name}</Text>
              <Text style={s.muted}>
                ID {item.profiles.public_id} ·{" "}
                {item.room_role === "cohost" ? "Admin" : item.room_role}
                {item.profiles.gender ? " · " + item.profiles.gender : ""}
              </Text>
            </View>
            <View
              accessibilityLabel={
                item.last_seen_at &&
                Date.now() - Date.parse(item.last_seen_at) < 25000
                  ? "Online"
                  : "Away"
              }
              style={{
                height: 7,
                width: 7,
                borderRadius: 4,
                backgroundColor:
                  item.last_seen_at &&
                  Date.now() - Date.parse(item.last_seen_at) < 25000
                    ? ink.teal
                    : ink.muted,
              }}
            />
          </Pressable>
        )}
      />
    </View>
  );
}
export function MicRequestPanel({
  onPerson,
}: {
  onPerson: (p: RoomPerson) => void;
}) {
  const live = useLiveRoom(),
    snap = live.snapshot!;
  return (
    <View>
      {snap.requests.length ? (
        <Text style={s.muted}>{snap.requests.length} waiting to speak</Text>
      ) : (
        <Text style={s.muted}>No microphone requests.</Text>
      )}
      {snap.requests.map((req) => {
        const person = snap.members.find((m) => m.user_id === req.user_id);
        return (
          <View
            key={req.id}
            style={{
              paddingVertical: 10,
              borderBottomWidth: 1,
              borderColor: ink.line,
            }}
          >
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                if (person) onPerson(person);
              }}
            >
              <Text style={s.text}>
                {person?.profiles.display_name ?? "Room member"}
                {req.preferred_seat ? ` · ${microphoneLabel(req.preferred_seat)}` : ""}
              </Text>
            </Pressable>
            <View style={s.row}>
              <View style={{ flex: 1 }}>
                <Action
                  label="Accept request"
                  onPress={async () => {
                    await controlRoomMic({
                      roomId: snap.room.id,
                      action: "accept",
                      targetUserId: req.user_id,
                      preferredSeat: req.preferred_seat ?? undefined,
                    });
                    await live.refresh();
                  }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Action
                  label="Decline request"
                  onPress={async () => {
                    await controlRoomMic({
                      roomId: snap.room.id,
                      action: "reject",
                      targetUserId: req.user_id,
                    });
                    await live.refresh();
                  }}
                />
              </View>
            </View>
          </View>
        );
      })}
    </View>
  );
}
export function SeatPanel({
  number,
  onClose,
  onPerson,
}: {
  number: number;
  onClose: () => void;
  onPerson: (p: RoomPerson) => void;
}) {
  const live = useLiveRoom(),
    snap = live.snapshot!,
    { profile } = useAuth(),
    own = snap.members.find((m) => m.user_id === profile?.id),
    person = snap.members.find((m) => m.seat_number === number),
    state = snap.seats.find((s) => s.seat_number === number),
    rank = moderationRank(
      {
        id: profile?.id ?? "",
        platformRole: profile?.role,
        roomRole: own?.room_role,
      },
      snap.room.created_by,
    );
  return (
    <Sheet title={microphoneLabel(number, person?.user_id === snap.room.created_by)} visible onClose={onClose}>
      {person ? (
        <Action
          label={"View " + person.profiles.display_name}
          onPress={() => {
            onClose();
            onPerson(person);
          }}
        />
      ) : null}
      {!person && !state?.locked && (number !== 1 || profile?.id === snap.room.created_by) ? (
        <Action
          label={
            snap.settings?.free_mic_join || rank >= 2
              ? "Join microphone"
              : "Request microphone"
          }
          disabled={!!own?.seat_number || snap.me.micRestricted}
          onPress={async () => {
            if (snap.settings?.free_mic_join || rank >= 2)
              await liveAction(snap.room.id, "join_mic", { seat: number });
            else
              await controlRoomMic({
                roomId: snap.room.id,
                action: "request",
                preferredSeat: number,
              });
            await live.refresh();
            onClose();
          }}
        />
      ) : null}
      {rank >= 2 && number !== 1 && person?.user_id !== snap.room.created_by ? (
        <Action
          label={state?.locked ? "Unlock seat" : "Lock seat"}
          onPress={async () => {
            await controlRoomSeat({
              roomId: snap.room.id,
              action: state?.locked ? "unlock" : "lock",
              seatNumber: number,
              targetUserId: person?.user_id,
            });
            await live.refresh();
          }}
        />
      ) : null}
      {state?.locked ? (
        <Text style={s.muted}>This microphone is locked.</Text>
      ) : null}
    </Sheet>
  );
}
export function RoomSettingsSheet({
  onAccess,
  onCover,
  onShare,
}: {
  onAccess: () => void;
  onCover: () => void;
  onShare: () => void;
}) {
  const live = useLiveRoom(),
    snap = live.snapshot!,
    { profile } = useAuth();
  const [name, setName] = useState(snap.room.name),
    [description, setDescription] = useState(snap.room.description ?? ""),
    [announcement, setAnnouncement] = useState(
      snap.settings?.announcement ?? "",
    ),
    [language, setLanguage] = useState(snap.room.language_code ?? "en"),
    [category, setCategory] = useState(snap.room.category ?? "Social");
  const values = [
    ["requests", "Mic requests", snap.settings?.allow_raise_hand !== false],
    ["freeMic", "Free microphone joining", !!snap.settings?.free_mic_join],
    ["reactions", "Reactions", snap.settings?.allow_reactions !== false],
    ["gifts", "Gifts", snap.room.gifts_enabled !== false],
    ["games", "Games", snap.room.games_enabled !== false],
    ["music", "Room music", !!snap.settings?.music_enabled],
    ["chat", "Room chat", snap.settings?.chat_enabled !== false],
  ] as const;
  const [toggles, setToggles] = useState<Record<string, boolean>>(
    Object.fromEntries(values.map(([k, , v]) => [k, v])),
  );
  const save = async () => {
    await liveAction(snap.room.id, "settings", {
      name,
      description,
      announcement,
      language,
      category,
      ...toggles,
    });
    await live.refresh();
  };
  const background = async () => {
    const selected = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      quality: 0.85,
    });
    if (selected.canceled) return false;
    const photo = selected.assets[0],
      type = photo.mimeType ?? "image/jpeg";
    if (!["image/jpeg", "image/png", "image/webp"].includes(type))
      throw new Error("Choose a JPG, PNG or WebP image.");
    const response = await fetch(photo.uri),
      bytes = await response.arrayBuffer();
    if (bytes.byteLength > 6 * 1024 * 1024)
      throw new Error("Choose a photo under 6 MB.");
    const path = `${profile!.id}/${snap.room.id}/background-${Date.now()}.${type.split("/")[1]}`;
    const { error } = await supabase.storage
      .from("room-backgrounds")
      .upload(path, bytes, { contentType: type });
    if (error) throw error;
    const url = supabase.storage.from("room-backgrounds").getPublicUrl(path)
      .data.publicUrl;
    // A timeout can arrive after the room has saved this URL. Retain the
    // uploaded photo so an uncertain response cannot break a committed room.
    await liveAction(snap.room.id, "settings", { background: url });
    await live.refresh();
  };
  const scene = async (themeKey: string) => {
    // Use the canonical preset directly on an upgraded room. A background
    // change must not equip another seat or charge the host.
    if (snap.room.style_key && snap.room.seat_style && ["peachfm", "pavilion", "slipstream"].includes(themeKey)) {
      await checkedRpc("set_live_room_style", {
        p_room: snap.room.id, p_style: snap.room.style_key, p_seat: snap.room.seat_style, p_background: themeKey,
      });
      await live.refresh();
      return;
    }
    await saveBuiltInRoomBackground({
      roomId: snap.room.id,
      userId: profile!.id,
      themeKey,
      persist: async (url) => { await liveAction(snap.room.id, "settings", { background: url }); },
    });
    await live.refresh();
  };
  return (
    <View>
      <RoomStylePicker room={snap.room} refresh={live.refresh} />
      <Text style={[s.section, { marginTop: 0 }]}>ROOM BACKGROUND</Text>
      <RoomThemePicker
        key={snap.room.id}
        roomId={snap.room.id}
        hostId={snap.room.created_by}
        value={getRoomThemeKey(snap.room.theme_key, snap.room.background_url)}
        backgroundUrl={snap.room.background_url}
        onChange={scene}
        onCustom={background}
      />
      {[
        [name, setName, "Room name", 60],
        [description, setDescription, "Description", 300],
        [announcement, setAnnouncement, "Announcement", 500],
        [category, setCategory, "Category", 40],
        [language, setLanguage, "Language code", 12],
      ].map(([v, set, label, max]) => (
        <View key={String(label)}>
          <Text style={s.muted}>{label as string}</Text>
          <TextInput
            accessibilityLabel={label as string}
            value={v as string}
            onChangeText={set as any}
            maxLength={max as number}
            style={s.field}
          />
        </View>
      ))}
      {values.map(([key, label]) => (
        <View
          key={key}
          style={[s.row, { justifyContent: "space-between", minHeight: 54 }]}
        >
          <Text style={s.text}>{label}</Text>
          <Switch
            accessibilityLabel={label}
            value={toggles[key]}
            onValueChange={(v) => setToggles((t) => ({ ...t, [key]: v }))}
            trackColor={{ false: ink.raised, true: "#456E63" }}
          />
        </View>
      ))}
      <Action label="Save room settings" onPress={save} />
      <Action label="Room picture" onPress={onCover} />
      {snap.room.background_url ? <Action
        label="Return to the room theme"
        onPress={async () => {
          await liveAction(snap.room.id, "settings", { background: "" });
          await live.refresh();
        }}
      /> : null}
      <Action label="Privacy, password & invitations" onPress={onAccess} />
      <Action label="Share & Invite" onPress={onShare} />
    </View>
  );
}
export function RoomMusicPanel() {
  const { snapshot, refresh } = useLiveRoom(),
    voice = useRoomVoice(),
    { profile } = useAuth(),
    [title, setTitle] = useState(""),
    [volume, setVolume] = useState(60),
    snap = snapshot!;
  useEffect(() => {
    let active = true;
    void supabase
      .from("room_music_queue")
      .select("title")
      .eq("room_id", snap.room.id)
      .in("status", ["playing", "paused"])
      .order("created_at", { ascending: false })
      .limit(1)
      .then(({ data, error }) => {
        if (active && !error) setTitle(data?.[0]?.title ?? "");
      });
    return () => {
      active = false;
    };
  }, [snap.room.id, voice.musicMixing]);
  const persist = async (status: string) => {
    const { error } = await supabase
      .from("room_music_queue")
      .update({ status })
      .eq("room_id", snap.room.id)
      .eq("requested_by", profile!.id)
      .in("status", ["playing", "paused"]);
    if (error) throw error;
  };
  const pick = async () => {
    if (!voice.isPublisher || voice.muted)
      throw new Error(
        "Join a microphone and unmute before broadcasting room music.",
      );
    const selected = await DocumentPicker.getDocumentAsync({
      type: "audio/*",
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (selected.canceled) return;
    const file = selected.assets[0];
    if ((file.size ?? 0) > 30 * 1024 * 1024)
      throw new Error("Choose an audio file under 30 MB.");
    const data = await (await fetch(file.uri)).arrayBuffer();
    if (data.byteLength > 30 * 1024 * 1024)
      throw new Error("Choose an audio file under 30 MB.");
    const path = `${profile!.id}/${snap.room.id}/${Date.now()}-${file.name.replace(/[^A-Za-z0-9._-]/g, "_").slice(-100)}`;
    const { error } = await supabase.storage
      .from("room-music")
      .upload(path, data, { contentType: file.mimeType ?? "audio/mpeg" });
    if (error) throw error;
    await persist("played");
    const { data: row, error: insert } = await supabase
      .from("room_music_queue")
      .insert({
        room_id: snap.room.id,
        requested_by: profile!.id,
        title: file.name,
        storage_path: path,
        sort_order: 0,
        status: "paused",
      })
      .select("id")
      .single();
    if (insert) {
      await supabase.storage.from("room-music").remove([path]);
      throw insert;
    }
    try {
      await voice.startMusic(file.uri, volume);
      const update = await supabase
        .from("room_music_queue")
        .update({ status: "playing" })
        .eq("id", row.id);
      if (update.error) throw update.error;
      setTitle(file.name);
      await refresh();
    } catch (e) {
      await voice.stopMusic();
      throw e;
    }
  };
  return (
    <View>
      <Text style={s.muted}>
        Broadcast music you have permission to share from your microphone.
        Muting your mic stops the broadcast.
      </Text>
      <Text style={[s.text, { marginVertical: 15 }]}>
        {title || "Room music"} · {voice.musicMixing}
      </Text>
      {snap.room.created_by === profile?.id ? (
        <>
          <Action
            label="Choose audio file"
            disabled={!snap.settings?.music_enabled}
            onPress={pick}
          />
          {voice.musicMixing === "playing" ? (
            <Action
              label="Pause music"
              onPress={async () => {
                await voice.pauseMusic();
                await persist("paused");
              }}
            />
          ) : voice.musicMixing === "paused" ? (
            <Action
              label="Resume music"
              onPress={async () => {
                await voice.resumeMusic();
                await persist("playing");
              }}
            />
          ) : null}
          <Action
            label="Stop music"
            onPress={async () => {
              await voice.stopMusic();
              await persist("played");
              setTitle("");
            }}
          />
          <View style={s.row}>
            {[20, 40, 60, 80].map((v) => (
              <Action
                key={v}
                label={`${v}%`}
                onPress={async () => {
                  await voice.setMusicVolume(v);
                  setVolume(v);
                }}
              />
            ))}
          </View>
        </>
      ) : null}
      <Action
        label={voice.speakerphone ? "Use earpiece" : "Use speaker"}
        onPress={() => voice.setSpeakerphone(!voice.speakerphone)}
      />
    </View>
  );
}
