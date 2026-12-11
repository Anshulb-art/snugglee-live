import { supabase } from "../services/supabase";
export type RoomPerson = {
  user_id: string;
  room_role: string;
  seat_number: number | null;
  mic_muted: boolean;
  moderation_muted?: boolean;
  last_seen_at?: string;
  profiles: {
    id?: string;
    display_name: string;
    username?: string;
    public_id?: number;
    avatar_url?: string | null;
    country_code?: string;
    gender?: string | null;
    level?: number;
    role?: any;
    verified?: boolean;
  };
};
export type RoomSnapshot = {
  room: any;
  settings: any;
  me: {
    roomRole: string;
    canPublish: boolean;
    micMuted: boolean;
    moderationMuted: boolean;
    micRestricted: boolean;
    chatRestricted: boolean;
  };
  members: RoomPerson[];
  admins?: RoomPerson[];
  seats: {
    seat_number: number;
    locked: boolean;
    muted_by_host: boolean;
    reserved_for?: string;
  }[];
  requests: { id: string; user_id: string; preferred_seat: number | null }[];
  invites: {
    id: string;
    user_id: string;
    invited_by: string;
    seat_number: number;
    expires_at: string;
  }[];
};
export async function checkedRpc<T = any>(
  name: string,
  args: Record<string, unknown>,
): Promise<T> {
  const abort = new AbortController(),
    timer = setTimeout(() => abort.abort(), 15000);
  try {
    const { data, error } = await supabase
      .rpc(name, args)
      .abortSignal(abort.signal);
    if (error)
      throw new Error(
        error.code === "PGRST202"
          ? "This room update is not yet available on the server. Please try again later."
          : error.message,
      );
    if (
      ["live_moderation", "live_room"].includes(name) &&
      !["snapshot", "search", "history", "notes"].includes(
        String(args.p_action),
      )
    )
      void supabase.functions
        .invoke("apply-room-moderation", { body: {}, timeout: 12000 })
        .catch(() => {});
    return data as T;
  } finally {
    clearTimeout(timer);
  }
}
export const liveAction = (
  room: string,
  action: string,
  payload: Record<string, unknown> = {},
) =>
  checkedRpc("live_room", {
    p_room: room,
    p_action: action,
    p_payload: payload,
  });
export const moderationAction = (
  room: string | null,
  action: string,
  payload: Record<string, unknown> = {},
) =>
  checkedRpc("live_moderation", {
    p_room: room,
    p_action: action,
    p_payload: payload,
  });
