import React, { useCallback, useEffect, useRef, useState } from "react";
import { Alert, Modal, Pressable, Text, View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import * as Crypto from "expo-crypto";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/RootNavigator";
import { Avatar } from "../components/Avatar";
import { Button, Field, Notice, Page, useScreenStyles } from "../components/ScreenKit";
import { MediaPlayer, PhotoViewer } from "../components/MediaPlayer";
import { localMediaBytes } from "../services/media";
import { supabase } from "../services/supabase";
import { useAuth } from "../context/AuthContext";
import { MomentsFeed, Moment } from "../components/MomentsFeed";
import { GiftTray, CatalogGift } from "../components/GiftTray";
export function MomentsScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, "Moments">) {
  const ui = useScreenStyles();

  const { profile, wallet, refreshAccount } = useAuth(),
    uid = profile!.id;
  const [rows, setRows] = useState<Moment[]>([]),
    [loading, setLoading] = useState(true),
    [likes, setLikes] = useState<Set<string>>(new Set()),
    [urls, setUrls] = useState<Record<string, string>>({}),
    [filter, setFilter] = useState("all"),
    [limit, setLimit] = useState(20);
  const [body, setBody] = useState(""),
    [picked, setPicked] = useState<ImagePicker.ImagePickerAsset | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<Moment | null>(null),
    [comments, setComments] = useState<any[]>([]),
    [comment, setComment] = useState(""),
    [gifting, setGifting] = useState<Moment | null>(null),
    [gifts, setGifts] = useState<any[]>([]);
  const giftKey = useRef(Crypto.randomUUID()),
    giftSignature = useRef(""),
    mutationLock = useRef(false),
    loadGeneration = useRef(0);
  const load = useCallback(async () => {
    const generation = ++loadGeneration.current;
    setLoading(true);
    try {
      let query = supabase
        .from("moments")
        .select(
          "id,user_id,body,media_url,media_type,likes_count,comments_count,created_at,profiles!moments_user_id_fkey(display_name,avatar_url)",
        )
        .order("created_at", { ascending: false })
        .limit(limit);
      if (filter === "mine") query = query.eq("user_id", uid);
      else if (filter !== "all") query = query.eq("media_type", filter);
      const { data, error } = await query;
      if (error) throw error;
      const next = (data || []) as unknown as Moment[];
      const ids = next.map((x) => x.id);
      const [liked, media] = await Promise.all([
        ids.length
          ? supabase
              .from("moment_likes")
              .select("moment_id")
              .eq("user_id", uid)
              .in("moment_id", ids)
          : Promise.resolve({ data: [], error: null }),
        Promise.all(
          next
            .filter((x) => x.media_url)
            .map(async (x) => {
              const { data, error } = await supabase.storage
                .from("moment-media")
                .createSignedUrl(x.media_url!, 3600);
              return [x.id, error ? "" : data!.signedUrl] as const;
            }),
        ),
      ]);
      if (liked.error) throw liked.error;
      if (generation !== loadGeneration.current) return;
      setRows(next);
      setLikes(new Set(liked.data?.map((x) => x.moment_id)));
      setUrls(Object.fromEntries(media));
      setError("");
    } catch (e: any) {
      if (generation === loadGeneration.current) setError(e.message);
      return false;
    } finally { if (generation === loadGeneration.current) setLoading(false); }
  }, [uid, filter, limit]);
  useFocusEffect(
    useCallback(() => {
      void load();
      return () => {
        loadGeneration.current++;
      };
    }, [load]),
  );
  const mutate = async (fn: () => Promise<void>) => {
    if (mutationLock.current) return false;
    mutationLock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await fn();
      return true;
    } catch (e: any) {
      setError(e.message);
      return false;
    } finally {
      mutationLock.current = false;
      setBusy(false);
    }
  };
  const choose = async () => {
    try {
      const r = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images", "videos"],
        quality: 0.85,
      });
      if (!r.canceled) setPicked(r.assets[0]);
    } catch (e: any) {
      setError(e.message);
    }
  };
  const post = () =>
    mutate(async () => {
      let path: string | null = null,
        committed = false;
      try {
        if (picked) {
          const type = picked.type === "video" ? "video" : "image";
          const name = (
            picked.fileName ||
            Crypto.randomUUID() + "." + (type === "video" ? "mp4" : "jpg")
          ).replace(/[^a-z0-9._-]/gi, "_");
          path = uid + "/" + Crypto.randomUUID() + "-" + name;
          const bytes = await localMediaBytes(picked.uri, 20 * 1024 * 1024);
          const { error } = await supabase.storage
            .from("moment-media")
            .upload(path, bytes, {
              contentType:
                picked.mimeType ||
                (type === "video" ? "video/mp4" : "image/jpeg"),
              upsert: false,
            });
          if (error) throw error;
        }
        const { error } = await supabase
          .from("moments")
          .insert({
            user_id: uid,
            body: body.trim() || null,
            media_url: path,
            media_type: picked
              ? picked.type === "video"
                ? "video"
                : "image"
              : null,
            visibility: "public",
          });
        if (error) throw error;
        committed = true;
        setBody("");
        setPicked(null);
        setNotice("Moment posted.");
        await load();
      } catch (e) {
        if (path && !committed)
          await supabase.storage.from("moment-media").remove([path]);
        throw e;
      }
    });
  const like = (m: Moment) =>
    mutate(async () => {
      const r = likes.has(m.id)
        ? await supabase
            .from("moment_likes")
            .delete()
            .eq("moment_id", m.id)
            .eq("user_id", uid)
        : await supabase
            .from("moment_likes")
            .insert({ moment_id: m.id, user_id: uid });
      if (r.error) throw r.error;
      await load();
    });
  const loadComments = async (m: Moment) => {
    const { data, error } = await supabase
      .from("moment_comments")
      .select(
        "id,user_id,body,created_at,profiles!moment_comments_user_id_fkey(display_name)",
      )
      .eq("moment_id", m.id)
      .order("created_at")
      .limit(100);
    if (error) throw error;
    setComments(data || []);
  };
  const openComments = (m: Moment) =>
    mutate(async () => {
      await loadComments(m);
      setSelected(m);
      setComment("");
    });
  const addComment = () =>
    mutate(async () => {
      if (!selected || !comment.trim()) return;
      const { error } = await supabase
        .from("moment_comments")
        .insert({ moment_id: selected.id, user_id: uid, body: comment.trim() });
      if (error) throw error;
      setComment("");
      await loadComments(selected);
      await load();
    });
  const removeComment = (id: string) =>
    mutate(async () => {
      const { error } = await supabase
        .from("moment_comments")
        .delete()
        .eq("id", id)
        .eq("user_id", uid);
      if (error) throw error;
      if (selected) await loadComments(selected);
      await load();
    });
  const remove = (m: Moment) =>
    Alert.alert("Delete Moment?", "This removes the post and its comments.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () =>
          void mutate(async () => {
            const { error } = await supabase
              .from("moments")
              .delete()
              .eq("id", m.id)
              .eq("user_id", uid);
            if (error) throw error;
            if (m.media_url) {
              const cleanup = await supabase.storage
                .from("moment-media")
                .remove([m.media_url]);
              if (cleanup.error)
                setNotice("Post deleted. Media cleanup needs support.");
            }
            await load();
          }),
      },
    ]);
  const openGifts = (m: Moment) =>
    mutate(async () => {
      const { data, error } = await supabase
        .from("gift_catalog")
        .select("id,sku,name,coin_price,crystal_price,artwork_key,rarity,diamond_yield")
        .eq("active", true)
        .order("coin_price")
        .limit(200);
      if (error) throw error;
      setGifts((data || []) as CatalogGift[]);
      giftKey.current = Crypto.randomUUID();
      setGifting(m);
    });
  const gift = async (g: CatalogGift) => {
    if (!gifting || mutationLock.current) throw new Error("Please wait for the current action.");
    mutationLock.current = true;
    const signature = gifting.id + ":" + g.id;
    if (giftSignature.current !== signature) { giftSignature.current = signature; giftKey.current = Crypto.randomUUID(); }
    try {
      const { error } = await supabase.rpc("moment_gift", { p_moment: gifting.id, p_gift: g.id, p_request_key: giftKey.current });
      if (error) throw error;
      giftKey.current = Crypto.randomUUID();
      setGifting(null); setNotice("Gift sent.");
      await refreshAccount().catch(() => setNotice("Gift sent. Refresh your wallet to see its latest balance."));
    } finally { mutationLock.current = false; }
  };
  return <MomentsFeed rows={rows} uid={uid} name={profile?.display_name || "You"} avatar={profile?.avatar_url} urls={urls} likes={likes}
    loading={loading} busy={busy} error={error} notice={notice} filter={filter} onFilter={value => { if (value === filter) return; setRows([]); setLoading(true); setFilter(value); setLimit(20); }}
    body={body} onBody={setBody} picked={picked} onChoose={() => void choose()} onRemoveAttachment={() => setPicked(null)} onPost={post}
    onRefresh={() => void load()} onBack={() => navigation.goBack()} onLike={m => void like(m)} onComments={m => void openComments(m)}
    onGift={m => void openGifts(m)} onDelete={remove} onSafety={m => navigation.navigate("Safety", { userId: m.user_id, momentId: m.id })}
    onMore={rows.length === limit && limit < 100 ? () => setLimit(n => n + 20) : undefined} video={uri => <PlayableVideo uri={uri}/> }>
      <Modal
        visible={!!selected}
        onRequestClose={() => setSelected(null)}
        animationType="slide"
      >
        <Page title="Comments" onBack={() => setSelected(null)}>
          <Notice error text={error} />
          {comments.map((c) => (
            <View key={c.id} style={ui.card}>
              <Text style={ui.label}>
                {c.profiles?.display_name || "Member"}
              </Text>
              <Text style={ui.text}>{c.body}</Text>
              {c.user_id === uid ? (
                <Button
                  title="Delete comment"
                  disabled={busy}
                  danger
                  onPress={() => void removeComment(c.id)}
                />
              ) : null}
            </View>
          ))}
          <Field
            label="Add a comment"
            value={comment}
            onChangeText={setComment}
            multiline
            maxLength={500}
          />
          <Button
            title="Post comment"
            onPress={() => void addComment()}
            busy={busy}
            disabled={!comment.trim()}
          />
        </Page>
      </Modal>

    <GiftTray visible={Boolean(gifting)} catalog={gifts} loading={false} error="" recipients={gifting ? [{ id: gifting.user_id, name: (Array.isArray(gifting.profiles) ? gifting.profiles[0] : gifting.profiles)?.display_name || "Member" }] : []}
      initialRecipient={gifting?.user_id || null} balance={Number(wallet?.coins || 0)} crystalBalance={Number(wallet?.crystals || 0)} official={Boolean(profile?.unlimited_system_spend)} enabled singleGift
      onClose={() => setGifting(null)} onRetry={() => { if (gifting) void openGifts(gifting); }} onRecharge={() => { setGifting(null); navigation.navigate("Recharge"); }} onSend={gift}/>
  </MomentsFeed>;
}

function PlayableVideo({ uri }: { uri: string }) {
  const [playing, setPlaying] = useState(false);
  return playing ? (
    <MediaPlayer uri={uri} />
  ) : (
    <Button title="▶ Play video" onPress={() => setPlaying(true)} />
  );
}
