import React, { useCallback, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/RootNavigator";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../services/supabase";
import { Button, Notice, Page, useScreenStyles } from "../components/ScreenKit";
export function NotificationsScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, "Notifications">) {
  const ui = useScreenStyles();

  const { session } = useAuth();
  const [statuses, setStatuses] = useState<Record<string, string>>({});
  const [items, setItems] = useState<any[]>([]),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!session?.user) return;
    const { data, error } = await supabase
      .from("notifications")
      .select("id,type,title,body,data,read_at,created_at")
      .eq("user_id", session.user.id)
      .neq("type", "direct_message")
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    setItems(data || []);
    const ids = (data || []).filter((n:any) => n.type === 'room_invite' && n.data?.inviteId).map((n:any) => n.data.inviteId);
    if (ids.length) {
      const {data:statusRows,error:statusError} = await supabase.rpc('room_invite_status', {p_ids:ids});
      if (!statusError) setStatuses(Object.fromEntries((statusRows || []).map((x:any) => [x.id,x.status])));
    }
  }, [session?.user.id]);
  useFocusEffect(
    useCallback(() => {
      void load().catch((e) => setError(e.message));
    }, [load]),
  );
  useEffect(() => {
    if (!session?.user.id) return;
    const channel = supabase.channel(`room-invitations:${session.user.id}`).on('postgres_changes', {event:'*',schema:'public',table:'notifications',filter:`user_id=eq.${session.user.id}`}, () => {void load().catch(() => setError('Could not refresh invitations.'));}).subscribe();
    const timer = setInterval(() => {void load().catch(() => {});}, 30000);
    return () => {clearInterval(timer);void supabase.removeChannel(channel);};
  }, [load,session?.user.id]);
  const mark = async (id?: string) => {
    if (!session?.user || busy) return;
    setBusy(true);
    setError("");
    try {
      let query = supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("user_id", session.user.id)
        .neq("type", "direct_message")
        .is("read_at", null);
      if (id) query = query.eq("id", id);
      const { error } = await query;
      if (error) throw error;
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page title="Snugglee Team" onBack={() => navigation.goBack()}>
      <Button title="Mark all read" busy={busy} onPress={() => void mark()} />
      <Notice error text={error} />
      {items.length ? (
        items.map((item) => (
          <View key={item.id} style={ui.card}>
            <Text style={ui.heading}>
              {!item.read_at ? "• " : ""}
              {item.title}
            </Text>
            <Text style={ui.text}>{item.body}</Text>
            <Text style={ui.text}>
              {new Date(item.created_at).toLocaleString()}
            </Text>
            {item.type === 'room_invite' && statuses[item.data?.inviteId] ? <Text style={ui.text}>Invitation {statuses[item.data.inviteId]}</Text> : null}
            {item.type === "room_invite" &&
            /^[0-9a-f-]{36}$/i.test(item.data?.roomId || "") ? (
              <Button
                title={statuses[item.data.inviteId] === "expired" || new Date(item.data.expiresAt || 0).getTime() && new Date(item.data.expiresAt).getTime() <= Date.now() ? "Invitation expired · view room" : "Join Room"}
                onPress={() => {
                  void mark(item.id);
                  if (/^[1-9][0-9]{0,15}$/.test(String(item.data.publicRoomId || ''))) navigation.navigate('SharedRoom', {publicId:String(item.data.publicRoomId)});
                  else navigation.navigate("Room", { roomId: item.data.roomId });
                }}
              />
            ) : item.type.startsWith("event_") ? (
              <Button
                title="View events"
                onPress={() => {
                  void mark(item.id);
                  navigation.navigate("Events");
                }}
              />
            ) : !item.read_at ? (
              <Button
                title="Mark read"
                disabled={busy}
                onPress={() => void mark(item.id)}
              />
            ) : null}
          </View>
        ))
      ) : (
        <Notice text="You're all caught up. Room invitations and other updates appear here." />
      )}
    </Page>
  );
}
