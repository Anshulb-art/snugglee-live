import { supabase } from "./supabase";
export type RoomSessionResult = {
  ok?: boolean;
  code?: string;
  error?: string;
  [key: string]: any;
};
export async function roomAction(
  roomId: string | null,
  action: string,
  payload: Record<string, unknown> = {},
): Promise<RoomSessionResult> {
  const controller = new AbortController(),
    timer = setTimeout(() => controller.abort(), 15000);
  try {
    const { data, error } = await supabase
      .rpc("room_session", {
        p_room_id: roomId,
        p_action: action,
        p_payload: payload,
      })
      .abortSignal(controller.signal);
    if (error)
      throw Object.assign(
        new Error(
          error.code === "PGRST202"
            ? "Rooms are temporarily unavailable while Snugglee is being updated."
            : error.message,
        ),
        {
          code:
            error.code === "PGRST202"
              ? "server_update"
              : error.code || "network",
        },
      );
    return data;
  } finally {
    clearTimeout(timer);
  }
}
