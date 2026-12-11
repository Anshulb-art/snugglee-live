import { supabase } from "./supabase";

export type MicAction =
  | "request"
  | "cancel"
  | "accept"
  | "reject"
  | "remove_mic"
  | "leave_mic"
  | "self_mute";

export async function controlRoomMic(payload: {
  roomId: string;
  action: MicAction;
  targetUserId?: string;
  preferredSeat?: number;
  seatNumber?: number;
  muted?: boolean;
}) {
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 15000);
  try {
    const { data, error } = await supabase
      .rpc("room_mic_action", {
        p_room: payload.roomId,
        p_action: payload.action,
        p_payload: payload,
      })
      .abortSignal(controller.signal);
    if (error) throw new Error(error.message);
    if (payload.action === "self_mute") {
      const sync = await supabase.functions.invoke("apply-room-moderation", {
        body: {},
        timeout: 25000,
      });
      if (sync.error)
        throw new Error(
          "Your microphone preference was saved. Voice permissions are still synchronizing; try again shortly.",
        );
    } else
      void supabase.functions
        .invoke("apply-room-moderation", { body: {}, timeout: 12000 })
        .catch(() => {});
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export async function controlRoomSeat(payload: {
  roomId: string;
  action: "mute" | "unmute" | "lock" | "unlock" | "lock_empty" | "unlock_empty";
  seatNumber?: number;
  targetUserId?: string | null;
}) {
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 15000);
  try {
    const { data, error } = await supabase
      .rpc("room_seat_control", {
        p_room: payload.roomId,
        p_action: payload.action,
        p_seat: payload.seatNumber ?? null,
        p_target: payload.targetUserId ?? null,
      })
      .abortSignal(controller.signal);
    if (error) throw new Error(error.message);
    void supabase.functions
      .invoke("apply-room-moderation", { body: {}, timeout: 12000 })
      .catch(() => {});
    return data;
  } finally {
    clearTimeout(timer);
  }
}

export async function setRoomAdmin(
  roomId: string,
  targetUserId: string,
  enabled: boolean,
) {
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 15000);
  try {
    const { data, error } = await supabase
      .rpc("room_admin", {
        p_room: roomId,
        p_target: targetUserId,
        p_enabled: enabled,
      })
      .abortSignal(controller.signal);
    if (error) throw new Error(error.message);
    void supabase.functions
      .invoke("apply-room-moderation", { body: {}, timeout: 12000 })
      .catch(() => {});
    return data;
  } finally {
    clearTimeout(timer);
  }
}
