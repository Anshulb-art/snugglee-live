import { Asset } from "expo-asset";
import * as Crypto from "expo-crypto";
import { getBuiltinThemeFromUrl, getRoomSceneSource, isLiveThemeKey, isRoomPhoto } from "../room/roomThemes";
import { supabase } from "./supabase";

// room_session('create') reopens the host's primary room when one exists.
// Resolve an uploaded preset locally. Never hand a prior photo URL to the
// creation form, the image loader, or a new create request.
export async function savedRoomScene(owner: string, signal: AbortSignal) {
  const { data, error } = await supabase.from("rooms")
    .select("theme_key,background_url")
    .eq("created_by", owner)
    .eq("is_primary", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .abortSignal(signal)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const preset = getBuiltinThemeFromUrl(data.background_url);
  return {
    key: String(data.theme_key),
    displayedKey: preset ?? String(data.theme_key),
    photo: !!data.background_url && !preset,
  };
}

// The server recognizes 24 preset keys. Each bundled JPEG uses the existing host photo
// flow so earlier clients can also see it, with no change to the server list.
export async function saveBuiltInRoomBackground(
  options: Parameters<typeof uploadBuiltInRoomBackground>[0],
): Promise<void> {
  const { roomId, userId, themeKey } = options;
  if (!isLiveThemeKey(themeKey)) throw new Error("Choose a room background.");
  if (!roomId || !userId) throw new Error("Room access is unavailable.");
  if (themeKey === "skyloft" || themeKey === "lantern") {
    await uploadBuiltInRoomBackground(options);
    return;
  }
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 15000);
  try {
    const { data, error } = await supabase
      .rpc("set_live_room_theme", { p_room: roomId, p_theme: themeKey })
      .abortSignal(abort.signal);
    if (error?.code === "PGRST202") {
      await uploadBuiltInRoomBackground(options);
      return;
    }
    if (error || data !== themeKey)
      throw new Error("Could not save this theme. Check your connection and host access, then try again.");
  } finally {
    clearTimeout(timer);
  }
}

/** Uses the existing host-authorized background setting; no client table write or schema change. */
export async function uploadBuiltInRoomBackground({
  roomId,
  userId,
  themeKey,
  persist,
}: {
  roomId: string;
  userId: string;
  themeKey: string;
  persist: (url: string) => Promise<void>;
}): Promise<string> {
  if (!isLiveThemeKey(themeKey)) throw new Error("Choose a room background.");
  if (!/^[a-zA-Z0-9-]+$/.test(roomId) || !/^[a-zA-Z0-9-]+$/.test(userId))
    throw new Error("Room access is unavailable.");
  const asset = Asset.fromModule(getRoomSceneSource(themeKey));
  await asset.downloadAsync();
  const uri = asset.localUri || asset.uri;
  if (!uri) throw new Error("This background is unavailable. Try again.");
  const response = await fetch(uri);
  if (response.ok === false) throw new Error("The background could not be loaded. Try again.");
  const bytes = await response.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > 6 * 1024 * 1024)
    throw new Error("The room background must be under 6 MB.");
  const jpg = themeKey === "skyloft" || themeKey === "lantern";
  const path = `${userId}/${roomId}/builtin-v1-${themeKey}-${Crypto.randomUUID()}.${jpg ? "jpg" : "png"}`;
  const storage = supabase.storage.from("room-backgrounds");
  const { error } = await storage.upload(path, bytes, {
    contentType: jpg ? "image/jpeg" : "image/png",
    cacheControl: "31536000",
    upsert: false,
  });
  if (error) throw error;
  const url = storage.getPublicUrl(path).data.publicUrl;
  if (jpg && (!isRoomPhoto(url, roomId, userId) || getBuiltinThemeFromUrl(url) !== themeKey)) {
    throw new Error("Could not verify the room background. Please try again.");
  }
  // A network timeout can follow a committed RPC. Keep the uploaded file on
  // failure so a possibly committed room never points at a deleted image.
  await persist(url);
  return url;
}
