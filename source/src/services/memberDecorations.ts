import { AppState } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
export type DecorationCategory =
  | "entrance_banner"
  | "profile_border"
  | "profile_cover"
  | "room_aura"
  | "custom_id"
  | "custom_theme"
  | "exclusive_banner";
export type Decoration = {
  id: string;
  kind: "vip" | "aristocracy";
  tier: number;
  category: DecorationCategory;
  name: string;
  duration_days: number;
};
export type DecorationOwnership = {
  user_id: string;
  decoration_id: string;
  equipped: boolean;
  expires_at: string;
  settings: { alias?: string; accent?: string; image_path?: string | null };
  membership_decorations: Decoration;
};
export const DECORATION_LABELS: Record<DecorationCategory, string> = {
  entrance_banner: "Arrival ribbons",
  profile_border: "Profile borders",
  profile_cover: "Profile covers",
  room_aura: "Room auras",
  custom_id: "Custom IDs",
  custom_theme: "Custom themes",
  exclusive_banner: "Exclusive banners",
};
export const DECORATION_DETAILS: Record<DecorationCategory, string> = {
  entrance_banner:
    "A signature announcement above your live-room entrance animation.",
  profile_border:
    "An ornamental border on your profile cover and your profile card in live rooms.",
  profile_cover:
    "A tier-coloured cover with your membership emblem on your profile and room profile card.",
  room_aura:
    "A soft, matching glow around the stage in rooms you host. It does not change anyone’s microphone permissions.",
  custom_id:
    "Choose a unique 3–12 character custom ID, starting with a letter. It appears as #yourid. Your permanent account number stays visible and unchanged.",
  custom_theme:
    "Choose an accent and upload your own image for your profile cover and the background of rooms you host. Your ordinary cover stays saved underneath.",
  exclusive_banner:
    "An exclusive identity banner on your profile and the stage of rooms you host. It does not purchase an advertisement or a homepage ranking.",
};
export async function updateDecoration(
  action: "claim" | "equip" | "unequip" | "customize",
  id: string,
  settings = {},
) {
  const { error } = await supabase.rpc("membership_decoration", {
    p_action: action,
    p_reward: id,
    p_settings: settings,
  });
  if (error) throw error;
}
export function useMemberDecorations(ids: (string | undefined | null)[]) {
  const key = Array.from(new Set(ids.filter(Boolean)))
    .sort()
    .join(",");
  const [rows, setRows] = useState<DecorationOwnership[]>([]),
    [clock, setClock] = useState(Date.now());
  const [error, setError] = useState(false);
  useFocusEffect(
    useCallback(() => {
      let live = true,
        pending = false;
      const controller = new AbortController();
      const fetchRows = async () => {
        if (pending || !key) return;
        pending = true;
        try {
          const { data, error: failure } = await supabase
            .from("user_membership_decorations")
            .select(
              "user_id,decoration_id,equipped,expires_at,settings,membership_decorations(id,kind,tier,category,name,duration_days)",
            )
            .in("user_id", key.split(","))
            .eq("equipped", true)
            .gt("expires_at", new Date().toISOString())
            .abortSignal(controller.signal);
          if (!live) return;
          if (failure) {
            setError(true);
            return;
          }
          setRows(
            (data || [])
              .map((x: any) => ({
                ...x,
                membership_decorations: Array.isArray(x.membership_decorations)
                  ? x.membership_decorations[0]
                  : x.membership_decorations,
              }))
              .filter((x) => x.membership_decorations),
          );
          setError(false);
        } catch {
          if (live) setError(true);
        } finally {
          pending = false;
        }
      };
      setRows([]);
      void fetchRows();
      const refresh = setInterval(() => {
        if (AppState.currentState === "active") void fetchRows();
      }, 15000);
      const listener = AppState.addEventListener("change", (state) => {
        if (state === "active") {
          setClock(Date.now());
          void fetchRows();
        }
      });
      return () => {
        live = false;
        controller.abort();
        clearInterval(refresh);
        listener.remove();
      };
    }, [key]),
  );
  useEffect(() => {
    const next = rows
      .map((r) => Date.parse(r.expires_at))
      .filter((t) => t > clock)
      .sort((a, b) => a - b)[0];
    if (!next) return;
    const timer = setTimeout(
      () => setClock(Date.now()),
      Math.min(86400000, Math.max(1, next - Date.now() + 1)),
    );
    return () => clearTimeout(timer);
  }, [rows, clock]);
  const active = useMemo(
    () =>
      rows.filter(
        (r) =>
          key.split(",").includes(r.user_id) &&
          Date.parse(r.expires_at) > clock,
      ),
    [rows, clock, key],
  );
  const forUser = useCallback(
    (id?: string | null) => active.filter((r) => r.user_id === id),
    [active],
  );
  return { rows: active, forUser, error };
}
export function decorationImage(row?: DecorationOwnership) {
  const path = row?.settings?.image_path;
  return path
    ? supabase.storage.from("covers").getPublicUrl(path).data.publicUrl
    : null;
}
