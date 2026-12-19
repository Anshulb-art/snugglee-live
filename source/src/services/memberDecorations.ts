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
export function useMemberDecorations(ids: (string | undefined | null)[], scope = "") {
  const key = Array.from(new Set(ids.filter(Boolean)))
    .sort()
    .join(",");
  const [result, setResult] = useState<{scope: string; rows: DecorationOwnership[]}>({scope, rows: []}),
    [clock, setClock] = useState(Date.now());
  const rows = result.scope === scope ? result.rows : [];
  const [error, setError] = useState(false);
  useFocusEffect(
    useCallback(() => {
      if (!key) {
        setResult({scope, rows: []});
        return;
      }
      let live = true;
      let pending: AbortController | null = null;
      const users = key.split(",");
      const fetchRows = async () => {
        if (pending || !live || AppState.currentState !== "active") return;
        const controller = new AbortController();
        pending = controller;
        const deadline = setTimeout(() => controller.abort(), 12000);
        try {
          const { data, error: failure } = await supabase
            .from("user_membership_decorations")
            .select(
              "user_id,decoration_id,equipped,expires_at,settings,membership_decorations(id,kind,tier,category,name,duration_days)",
            )
            .in("user_id", users)
            .eq("equipped", true)
            .gt("expires_at", new Date().toISOString())
            .abortSignal(controller.signal);
          if (!live || controller !== pending) return;
          if (failure) {
            setError(true);
            setResult({scope, rows: []});
            return;
          }
          setClock(Date.now());
          setResult({scope, rows:
            (data || [])
              .map((x: any) => ({
                ...x,
                membership_decorations: Array.isArray(x.membership_decorations)
                  ? x.membership_decorations[0]
                  : x.membership_decorations,
              }))
              .filter((x) => {
                const d = x.membership_decorations;
                return d && d.id === x.decoration_id && x.equipped === true &&
                  users.includes(x.user_id) && (d.kind === "vip" || d.kind === "aristocracy") &&
                  Number.isInteger(d.tier) && d.tier >= 1 && d.tier <= 8 && Date.parse(x.expires_at) > Date.now();
              }),
          });
          setError(false);
        } catch {
          if (live && controller === pending) {
            setError(true);
            setResult({scope, rows: []});
          }
        } finally {
          clearTimeout(deadline);
          if (controller === pending) pending = null;
        }
      };
      void fetchRows();
      const refresh = setInterval(() => {
        if (AppState.currentState === "active") void fetchRows();
      }, 15000);
      const listener = AppState.addEventListener("change", (state) => {
        if (state === "active") {
          setClock(Date.now());
          void fetchRows();
        } else {
          pending?.abort();
          pending = null;
        }
      });
      return () => {
        live = false;
        pending?.abort();
        clearInterval(refresh);
        listener.remove();
      };
    }, [key, scope]),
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
          Date.parse(r.expires_at) > Math.max(clock, Date.now()),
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
  // Only render this member's own uploaded cover, never an arbitrary URL or
  // another member's storage path supplied as a decoration setting.
  return row && typeof path === "string" && /^[a-z0-9-]+\/membership-[a-zA-Z0-9-]+\.(jpg|png|webp)$/.test(path) &&
    path.split("/")[0] === row.user_id
    ? supabase.storage.from("covers").getPublicUrl(path).data.publicUrl
    : null;
}
