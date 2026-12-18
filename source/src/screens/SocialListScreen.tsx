import { useAppTheme } from "../theme/appearance";
import React, { useCallback, useState } from "react";
import { ActivityIndicator, Pressable, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/RootNavigator";
import { AIContactRow, useAIContacts } from "../friend/FriendContacts";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../services/supabase";
import { Avatar } from "../components/Avatar";
import { Page, Button, Notice } from "../components/ScreenKit";
import { OnlineDot } from "../components/OnlineDot";
import { OfficialTag, isOfficialIdentity } from "../components/OfficialTag";
import { useOnlineUsers } from "../hooks/useOnlineUsers";
import { ProfileVisitor as Person, readVisitorPage } from "../services/profileRequests";
export function SocialListScreen({
  route,
  navigation,
}: NativeStackScreenProps<RootStackParamList, "SocialList">) {
  const { clean } = useAppTheme();

  const { session } = useAuth(),
    uid = session?.user.id,
    kind = route.params.kind;
  const [people, setPeople] = useState<Person[]>([]),
    [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [locked, setLocked] = useState(false),
    [pagination, setPagination] = useState({ key: "", page: 0 }),
    [more, setMore] = useState(false),
    [retry, setRetry] = useState(0);
  const listKey = `${uid ?? ""}:${kind}`;
  const page = pagination.key === listKey ? pagination.page : 0;
  const setPage = (change: (value: number) => number) => setPagination((current) => ({ key: listKey, page: change(current.key === listKey ? current.page : 0) }));
  const { saved } = useAIContacts(kind === "friends" && page === 0 ? uid : undefined);
  const online=useOnlineUsers(people.map(p=>p.id));
  useFocusEffect(
    useCallback(() => {
      let active = true;
      setBusy(true);
      setError("");
      setPeople([]);
      setLocked(false);
      setMore(false);
      setPagination((current) => current.key === listKey ? current : { key: listKey, page: 0 });
      void (async () => {
        if (!uid) throw new Error("Sign in required");
        let rows: Person[] = [];
        let hasMore = false;
        if (kind === "visitors") {
          const { data, error } = await supabase.rpc("profile_visitors", {
            p_action: "list",
            p_target: null,
            p_page: page,
          });
          if (error) throw error;
          const result = readVisitorPage(data);
          if (active) setLocked(result.locked);
          rows = result.people;
          hasMore = rows.length === 25;
        } else {
          const query =
            kind === "friends"
              ? supabase
                  .from("friendships")
                  .select("user_a,user_b")
                  .eq("status", "accepted")
                  .or(`user_a.eq.${uid},user_b.eq.${uid}`)
                  .order("created_at", { ascending: false })
              : supabase
                  .from("follows")
                  .select("follower_id,following_id")
                  .eq(
                    kind === "followers" ? "following_id" : "follower_id",
                    uid,
                  )
                  .order("created_at", { ascending: false });
          const { data, error } = await query.range(page * 25, page * 25 + 24);
          if (error) throw error;
          const ids = (data || []).map((r: any) =>
            kind === "friends"
              ? r.user_a === uid
                ? r.user_b
                : r.user_a
              : kind === "followers"
                ? r.follower_id
                : r.following_id,
          );
          hasMore = ids.length === 25;
          if (ids.length) {
            const { data: members, error: failure } = await supabase
              .from("profiles")
              .select("id,display_name,avatar_url,username,public_id,verified,role")
              .in("id", ids);
            if (failure) throw failure;
            rows = ids
              .map((id) => members?.find((p) => p.id === id))
              .filter(Boolean) as Person[];
          }
        }
        if (active) {
          setPeople(rows);
          setMore(hasMore);
        }
      })()
        .catch(() => {
          if (active) setError(!uid ? "Sign in to view your list." : kind === "visitors" ? "Could not load your visitors. Please try again." : "Could not load this list. Please try again.");
        })
        .finally(() => {
          if (active) setBusy(false);
        });
      return () => {
        active = false;
      };
    }, [uid, kind, page, retry]),
  );
  return (
    <Page
      title={kind[0].toUpperCase() + kind.slice(1)}
      onBack={() => navigation.goBack()}
    >
      {kind === "visitors" ? (
        <Text style={{ color: clean.text3, marginBottom: 16 }}>
          Recent profile visitors. Opening another member’s profile can appear
          in their visitor list.
        </Text>
      ) : null}
      {uid && saved.map((friend) => (
        <AIContactRow
          key={friend}
          owner={uid}
          friend={friend}
          onOpen={() => navigation.navigate("PrivateFriend", { friend })}
        />
      ))}
      {busy ? (
        <ActivityIndicator color={clean.purple} />
      ) : error ? (
        <>
          <Notice error text={error} />
          <Button title="Retry" onPress={() => setRetry((n) => n + 1)} />
        </>
      ) : locked ? (
        <>
          <Notice text="See who visited your profile with VIP III or Aristocracy III and above." />
          <Button
            title="Explore VIP"
            onPress={() => navigation.navigate("VIP")}
          />
          <Button
            title="Explore Aristocracy"
            onPress={() => navigation.navigate("Aristocracy")}
          />
        </>
      ) : (
        <>
          <Button title="Refresh" onPress={() => setRetry((n) => n + 1)} />
          {people.length === 0 ? (
            <Notice
              text={
                kind === "visitors"
                  ? "No recent visitors yet."
                  : saved.length ? "No other friends yet." : "Nobody here yet."
              }
            />
          ) : (
            people.map((p) => (
              <Pressable
                key={p.id}
                accessibilityLabel={"View " + p.display_name + " profile"}
                onPress={() =>
                  navigation.navigate("MemberProfile", { userId: p.id })
                }
                style={{
                  flexDirection: "row",
                  gap: 14,
                  alignItems: "center",
                  paddingVertical: 16,
                  borderBottomWidth: 1,
                  borderColor: clean.line,
                }}
              >
                <View style={{position:"relative"}}><Avatar name={p.display_name} uri={p.avatar_url} size={52} verified={p.verified}/><OnlineDot online={online.has(p.id)}/></View>
                <View style={{ flex: 1 }}>
                  <View style={{flexDirection:'row',alignItems:'center',gap:6}}><Text
                    style={{
                      fontSize: 16,
                      fontWeight: "700",
                      color: clean.text,
                    }}
                  >
                    {p.display_name}
                  </Text>{isOfficialIdentity(p)?<OfficialTag compact/>:null}</View>
                  <Text style={{ color: clean.text3, marginTop: 4 }}>
                    @{p.username} · {p.public_id}
                  </Text>
                  {p.visited_at ? (
                    <Text style={{ color: clean.text3, marginTop: 4 }}>
                      {new Date(p.visited_at).toLocaleString()} · {p.visit_count??1} visit{(p.visit_count??1)===1?"":"s"}
                    </Text>
                  ) : online.has(p.id) ? <Text style={{color:"#22C55E",marginTop:4}}>Online now</Text> : null}
                </View>
                <Text style={{ fontSize: 24, color: clean.purple }}>›</Text>
              </Pressable>
            ))
          )}
          {page > 0 ? (
            <Button title="Previous" onPress={() => setPage((n) => n - 1)} />
          ) : null}
          {more ? (
            <Button title="Next" onPress={() => setPage((n) => n + 1)} />
          ) : null}
        </>
      )}
    </Page>
  );
}
