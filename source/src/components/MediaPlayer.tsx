import React, { useEffect, useState } from "react";
import { Modal, Platform, Pressable, Text, View, Image } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { useIsFocused } from "@react-navigation/native";
import { Notice, Button } from "./ScreenKit";
import { useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { PhotoLightbox } from "./PhotoLightbox";
import { useLiveRoom } from "../room/LiveRoomProvider";
import { useGameVoiceAudioActive } from "../gaming/useGameVoice";
export function MediaPlayer({ uri }: { uri: string }) {
  const focused = useIsFocused();
  const room = useLiveRoom();
  const gameVoiceActive = useGameVoiceAudioActive();
  const deferred = Platform.OS === "ios" && (!!room.active || gameVoiceActive);
  const [resumeRequired, setResumeRequired] = useState(true);
  useEffect(() => { setResumeRequired(true); }, [uri]);
  useEffect(() => {
    if (deferred || (Platform.OS === "ios" && !focused)) setResumeRequired(true);
  }, [deferred, focused]);
  // SDK57 Expo Video always sets iOS AVAudioSession to playback/moviePlayback,
  // even when muted or mixing. Do not construct it while Agora owns the session.
  // This protects membership and capture rather than silently leaving the room.
  if (Platform.OS === "ios" && !focused) return null;
  if (deferred) return <View style={{ paddingVertical: 16, gap: 6 }}>
    <Text accessibilityRole="header" style={{ color: "#DCE3EB", fontWeight: "600" }}>Voice chat is active</Text>
    <Text accessibilityLiveRegion="polite" style={{ color: "#ADB9C9", fontSize: 13, lineHeight: 19 }}>{room.active
      ? "Leave the live room to watch this video. You stay connected while browsing messages."
      : "Turn off game voice to watch this video. You can keep playing."}</Text>
  </View>;
  if (resumeRequired) return <Button title="Play video" onPress={() => setResumeRequired(false)} />;
  return <VideoPlayback key={uri} uri={uri} />;
}
function VideoPlayback({ uri }: { uri: string }) {
  const [error, setError] = useState("");
  const focused = useIsFocused();
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
  });
  useEffect(() => {
    if (!focused) player.pause();
  }, [focused, player]);
  useEffect(() => {
    const sub = player.addListener("statusChange", (s) =>
      setError(
        s.status === "error"
          ? "This video could not load. Refresh and try again."
          : "",
      ),
    );
    return () => sub.remove();
  }, [player]);
  return (
    <View style={{ marginVertical: 10 }}>
      <VideoView
        player={player}
        nativeControls
        style={{ width: "100%", height: 240, borderRadius: 16 }}
        contentFit="contain"
      />
      {error ? <Notice text={error} error /> : null}
    </View>
  );
}
export function PhotoViewer({ uri }: { uri: string }) {
  const [open, setOpen] = useState(false),
    [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [uri]);
  return (
    <>
      <Pressable accessibilityLabel="Open photo" onPress={() => setOpen(true)}>
        <Image
          source={{ uri }}
          style={{ width: "100%", height: 240, borderRadius: 16 }}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
        {failed ? (
          <Notice error text="Photo could not load. Please refresh." />
        ) : null}
      </Pressable>
      <PhotoLightbox uri={open ? uri : null} onClose={() => setOpen(false)}/>
    </>
  );
}
export function AudioPlayer({ uri }: { uri: string }) {
  // A voice note may be played while a persistent Agora room is active.
  // Pause/completion must release only this transport, not the shared session.
  const player = useAudioPlayer(uri, { keepAudioSessionActive: true }),
    status = useAudioPlayerStatus(player),
    focused = useIsFocused();
  useEffect(() => {
    if (!focused) player.pause();
  }, [focused, player]);
  const toggle = () => {
    if (status.playing) player.pause();
    else {
      if (status.didJustFinish) void player.seekTo(0);
      player.play();
    }
  };
  return (
    <View style={{ minWidth: 220 }}>
      <Button
        title={status.playing ? "Pause audio" : "Play audio"}
        onPress={toggle}
      />
      <Text style={{ color: "#806AB5" }}>
        {Math.floor(status.currentTime || 0)}s /{" "}
        {Math.floor(status.duration || 0)}s
      </Text>
    </View>
  );
}
