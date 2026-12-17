import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Image, Text, View } from "react-native";
import * as Crypto from "expo-crypto";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/RootNavigator";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../services/supabase";
import { Button, Notice, Page, useScreenStyles } from "../components/ScreenKit";
export function SharedRoomScreen({
  route,
  navigation,
}: NativeStackScreenProps<RootStackParamList, "SharedRoom">) {
  const ui = useScreenStyles();

  const { session } = useAuth();
  const key = useMemo(
    () => route.params.openKey || Crypto.randomUUID(),
    [route.params.publicId, route.params.openKey],
  );
  const [info, setInfo] = useState<any>(null),
    [error, setError] = useState(""),
    [retry, setRetry] = useState(0),
    [busy, setBusy] = useState(true),
    [followed, setFollowed] = useState(false);
  useEffect(() => {
    let active = true;
    const abort = new AbortController(),
      timer = setTimeout(() => abort.abort(), 15000);
    setBusy(true);
    setError("");
    setInfo(null);
    setFollowed(false);
    void (async () => {
      try {
        const { data, error } = await supabase
          .rpc("resolve_room_link", {
            p_public_id: route.params.publicId,
            p_open_key: key,
          })
          .abortSignal(abort.signal);
        if (error) throw error;
        if (!active) return;
        if (data.live && data.roomId)
          navigation.replace("Room", {
            roomId: data.roomId,
            shareOpenKey: key,
          });
        else setInfo(data);
      } catch {
        if (active)
          setError(
            "Could not open this room. Check your connection and try again.",
          );
      } finally {
        clearTimeout(timer);
        if (active) setBusy(false);
      }
    })();
    return () => {
      active = false;
      clearTimeout(timer);
      abort.abort();
    };
  }, [route.params.publicId, key, retry, navigation]);
  const follow = async () => {
    if (!info?.hostId || busy) return;
    setBusy(true);
    setError("");
    try {
      const { error } = await supabase
        .from("follows")
        .insert({ follower_id: session?.user.id, following_id: info.hostId });
      if (error && error.code !== "23505") throw error;
      setFollowed(true);
    } catch {
      setError("Could not follow this host. Please try again.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page title="Snugglee Live" onBack={() => navigation.navigate("Main")}>
      {busy ? (
        <ActivityIndicator accessibilityLabel="Opening shared room" />
      ) : null}
      {info ? (
        <View style={ui.card}>
          {info.coverUrl ? (
            <Image
              source={{ uri: info.coverUrl }}
              style={{ width: "100%", height: 180, borderRadius: 16 }}
            />
          ) : null}
          <Text style={ui.heading}>
            {info.state === "blocked"
              ? "You cannot currently join this room."
              : info.state === "unavailable"
                ? "This room is no longer available."
                : "This room isn’t live right now."}
          </Text>
          {info.name ? <Text style={ui.heading}>{info.name}</Text> : null}
          {info.hostName ? (
            <Text style={ui.text}>Hosted by {info.hostName}</Text>
          ) : null}
          {info.hostId ? (
            <>
              <Button
                title={followed ? "Following host" : "Follow host"}
                disabled={followed || busy}
                onPress={() => void follow()}
              />
              <Button
                title="View host"
                onPress={() =>
                  navigation.navigate("MemberProfile", { userId: info.hostId })
                }
              />
            </>
          ) : null}
        </View>
      ) : null}
      <Notice error text={error} />
      {error || info?.state === "offline" ? (
        <Button
          title="Try again"
          disabled={busy}
          onPress={() => setRetry((x) => x + 1)}
        />
      ) : null}
      <Button
        title="Explore live rooms"
        onPress={() => navigation.navigate("Main")}
      />
    </Page>
  );
}
