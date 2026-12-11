import { useEffect, useState } from "react";
import { AppState } from "react-native";
import { supabase } from "../services/supabase";
import {checkedRpc} from "../room/api";
export function useAccountStatus(userId?: string) {
  const [state, setState] = useState<{ status: string; reason?: string; startsAt?:string; expiresAt?:string }>({
    status: "active",
  });
  useEffect(() => {
    let live = true;
    setState({ status: "active" });
    if (!userId) return;
    const load = async () => {
      try {
        const next = await checkedRpc("live_account_state",{});
        if (live) setState(next);
      } catch {}
    };
    void load();
    const channel=supabase.channel("account-state:"+userId).on("postgres_changes",{event:"*",schema:"public",table:"live_account_versions",filter:"user_id=eq."+userId},()=>void load()).subscribe();
    const timer = setInterval(() => {
      if (AppState.currentState === "active") void load();
    }, 15000);
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void load();
    });
    return () => {
      live = false;
      clearInterval(timer);
      sub.remove();void supabase.removeChannel(channel);
    };
  }, [userId]);
  return state;
}
