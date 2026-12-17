import { supabase } from "../services/supabase";

export const styles = [
  { id: "ride", name: "Ride", detail: "Your entrance takes the stage beneath your name and portrait." },
  { id: "cinematic", name: "Full screen", detail: "A full-room reveal with a portrait close-up." },
  { id: "banner", name: "Banner", detail: "A moving ribbon below the microphones. Everyone stays visible." },
] as const;
export type EntranceStyle = (typeof styles)[number]["id"];

export function isEntranceStyle(value: unknown): value is EntranceStyle {
  return value === "ride" || value === "cinematic" || value === "banner";
}

// A slow, unavailable or older server must never delay an arrival indefinitely.
// This reads only the member's presentation choice. Ownership is checked separately.
export async function readEntranceStyle(userId: string, budget = 650): Promise<EntranceStyle | null> {
  if (!userId || !supabase.rpc) return null;
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    const response = await Promise.race([
      Promise.resolve(supabase.rpc("get_room_entrance_style", { p_user_id: userId })),
      new Promise<null>((resolve) => {
        timeout = setTimeout(() => resolve(null), budget);
      }),
    ]);
    return response && !response.error && isEntranceStyle(response.data) ? response.data : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

export async function saveEntranceStyle(style: EntranceStyle) {
  if (!isEntranceStyle(style)) return false;
  try {
    const response = await supabase.rpc("set_room_entrance_style", { p_style: style });
    return !response.error && response.data === style;
  } catch {
    return false;
  }
}
