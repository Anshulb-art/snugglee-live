import { supabase } from "./supabase";
import type { ModerationAction } from "../components/RoomMemberActions";
async function request(name: string, payload: Record<string, unknown>) {
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 15000);
  try {
    const { data, error } = await supabase.rpc(name, payload).abortSignal(controller.signal);
    if (error)
      throw new Error(
        controller.signal.aborted
          ? payload.p_action === "report"
            ? "The request timed out. We couldn’t confirm whether your report arrived."
            : "The request timed out. Refresh the member profile to check its status before retrying."
          : error.message,
      );
    return data;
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
export async function setPersonalBlock(userId: string, blocked: boolean) {
  const result = await request("release_action", {
    p_action: "block",
    p_payload: { userId, blocked },
  });
  if (result?.ok !== true) throw new Error("Couldn’t confirm the change. Check your block list again.");
}

export async function submitSafetyReport(payload: {
  userId?: string;
  roomId?: string;
  momentId?: string;
  messageId?: string;
  category: string;
  note: string;
}) {
  const result = await request("release_action", { p_action: "report", p_payload: payload });
  if (!result?.id) throw new Error("We couldn’t confirm whether your report arrived.");
}

export async function readPersonalBlock(actor: string, userId: string): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const { data, error } = await supabase
      .from("user_blocks")
      .select("blocked_id")
      .eq("blocker_id", actor)
      .eq("blocked_id", userId)
      .abortSignal(controller.signal)
      .maybeSingle();
    if (error) throw new Error("Couldn’t load your block list.");
    return !!data;
  } finally {
    clearTimeout(timer);
  }
}
