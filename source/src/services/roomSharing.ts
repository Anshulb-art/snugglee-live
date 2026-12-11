import { supabase } from "./supabase";
export type ShareRoom = {
  publicId: string;
  name: string;
  hostName: string;
  coverUrl?: string;
  live: boolean;
  private: boolean;
  canViewAnalytics: boolean;
};
export type ShareRecipient = {
  id: string;
  public_id: string;
  display_name: string;
  avatar_url?: string;
  friend: boolean;
};
export async function roomShare<T = any>(
  roomId: string | null,
  action: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 15000);
  try {
    const { data, error } = await supabase
      .rpc("room_share", {
        p_room_id: roomId,
        p_action: action,
        p_payload: payload,
      })
      .abortSignal(controller.signal);
    if (error)
      throw new Error(
        error.code === "PGRST202"
          ? "Room sharing needs the latest server update."
          : error.message,
      );
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}
