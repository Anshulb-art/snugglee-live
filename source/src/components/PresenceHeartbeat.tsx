import { useEffect } from "react";
import { AppState } from "react-native";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../services/supabase";
import * as Application from "expo-application";
export function PresenceHeartbeat() {
  const { session } = useAuth();
  useEffect(() => {
    if (!session?.user.id) return;
    let active = true;
    const version = Application.nativeApplicationVersion;
    if (version)
      void supabase.rpc("register_app_version", { p_version: version });
    const touch = () => {
      if (active && AppState.currentState === "active")
        void supabase.rpc("touch_user_presence").then(({ error }) => {
          if (error) console.warn("Presence heartbeat failed:", error.message);
        });
    };
    touch();
    const timer = setInterval(touch, 45000);
    const sub = AppState.addEventListener("change", touch);
    return () => {
      active = false;
      clearInterval(timer);
      sub.remove();
    };
  }, [session?.user.id]);
  return null;
}
