import { Asset } from 'expo-asset';
import * as Crypto from 'expo-crypto';
import { getRoomSceneSource, isLiveThemeKey } from '../room/roomThemes';
import { supabase } from './supabase';

/** Uses the existing host-authorized background setting; no client table write or schema change. */
export async function uploadBuiltInRoomBackground({ roomId, userId, themeKey, persist }: {
  roomId: string;
  userId: string;
  themeKey: string;
  persist: (url: string) => Promise<void>;
}): Promise<string> {
  if (!isLiveThemeKey(themeKey)) throw new Error('Choose a room background.');
  if (!/^[a-zA-Z0-9-]+$/.test(roomId) || !/^[a-zA-Z0-9-]+$/.test(userId)) throw new Error('Room access is unavailable.');
  const asset = Asset.fromModule(getRoomSceneSource(themeKey));
  await asset.downloadAsync();
  const uri = asset.localUri || asset.uri;
  if (!uri) throw new Error('This background is unavailable. Try again.');
  const response = await fetch(uri);
  if (response.ok === false) throw new Error('The background could not be loaded. Try again.');
  const bytes = await response.arrayBuffer();
  if (!bytes.byteLength || bytes.byteLength > 6 * 1024 * 1024) throw new Error('The room background must be under 6 MB.');
  const path = `${userId}/${roomId}/builtin-v1-${themeKey}-${Crypto.randomUUID()}.png`;
  const storage = supabase.storage.from('room-backgrounds');
  const { error } = await storage.upload(path, bytes, { contentType: 'image/png', cacheControl: '31536000', upsert: false });
  if (error) throw error;
  const url = storage.getPublicUrl(path).data.publicUrl;
  // A network timeout can follow a committed RPC. Keep the uploaded file on
  // failure so a possibly committed room never points at a deleted image.
  await persist(url);
  return url;
}
