import { supabase } from "./supabase";
import type { ModerationAction } from "../components/RoomMemberActions";
async function request(name: string, payload: Record<string, unknown>) {
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 15000);
  try {
    const { error } = await supabase
      .rpc(name, payload)
      .abortSignal(controller.signal);
    if (error)
      throw new Error(
        controller.signal.aborted
          ? "The request timed out. Refresh the member profile to check its status before retrying."
          : error.message,
      );
  } finally {
    clearTimeout(timer);
  }
}
export function applyRoomModeration(
  roomId: string,
  userId: string,
  action: ModerationAction,
  minutes?: number,
) {
  return request("moderate_room_member", {
    p_room_id: roomId,
    p_target_id: userId,
    p_action: action,
    p_minutes: minutes ?? null,
    p_reason: null,
  });
}
export function setPersonalBlock(userId: string, blocked: boolean) {
  return request("release_action", {
    p_action: "block",
    p_payload: { userId, blocked },
  });
}
