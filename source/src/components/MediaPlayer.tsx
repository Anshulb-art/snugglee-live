import React, { useEffect, useRef, useState } from "react";
import { Modal, Platform, Pressable, Text, View, Image } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";
import { useIsFocused } from "@react-navigation/native";
import { Notice, Button } from "./ScreenKit";
import { PhotoLightbox } from "./PhotoLightbox";
import { useLiveRoom } from "../room/LiveRoomProvider";
import { useGameVoiceAudioActive } from "../gaming/useGameVoice";
export function MediaPlayer({
  uri,
  startRequested = false,
  onRetry,
}: {
  uri: string;
  startRequested?: boolean;
  onRetry?: () => void;
}) {
  const focused = useIsFocused();
  const room = useLiveRoom();
  const gameVoiceActive = useGameVoiceAudioActive();
  const deferred = Platform.OS === "ios" && (!!room.active || gameVoiceActive);
  const [resumeRequired, setResumeRequired] = useState(!startRequested);
  useEffect(() => {
    setResumeRequired(!startRequested);
  }, [uri, startRequested]);
  useEffect(() => {
    if (deferred || (Platform.OS === "ios" && !focused)) setResumeRequired(true);
  }, [deferred, focused]);
  // SDK57 Expo Video always sets iOS AVAudioSession to playback/moviePlayback,
  // even when muted or mixing. Do not construct it while Agora owns the session.
  // This protects membership and capture rather than silently leaving the room.
  if (Platform.OS === "ios" && !focused) return null;
  if (deferred)
    return (
      <View style={{ paddingVertical: 16, gap: 6 }}>
        <Text accessibilityRole="header" style={{ color: "#DCE3EB", fontWeight: "600" }}>
          Voice chat is active
        </Text>
        <Text accessibilityLiveRegion="polite" style={{ color: "#ADB9C9", fontSize: 13, lineHeight: 19 }}>
          {room.active
            ? "Leave the live room to watch this video. You stay connected while browsing messages."
            : "Turn off game voice to watch this video. You can keep playing."}
        </Text>
      </View>
    );
  if (resumeRequired) return <Button title="Play video" onPress={() => setResumeRequired(false)} />;
  return <VideoPlayback key={uri} uri={uri} onRetry={onRetry} />;
}
function VideoPlayback({ uri, onRetry }: { uri: string; onRetry?: () => void }) {
  const [error, setError] = useState("");
  const focused = useIsFocused();
  const player = useVideoPlayer(uri, (p) => {
    p.loop = false;
  });
  const startPending = useRef(true);
  const failure = "This video could not load. Refresh and try again.";
  // Subscribe before play() so a synchronous source failure is recoverable.
  useEffect(() => {
    const sub = player.addListener("statusChange", (s) => {
      if (s.status === "error") setError(failure);
      if (s.status === "readyToPlay") setError("");
    });
    return () => sub.remove();
  }, [player]);
  useEffect(() => {
    const shouldStart = startPending.current;
    startPending.current = false;
    try {
      if (!focused) player.pause();
      else if (shouldStart) {
        if (player.status === "error") setError(failure);
        else player.play?.();
      }
    } catch {
      setError(failure);
    }
  }, [focused, player]);
  return (
    <View style={{ marginVertical: 10 }}>
      <VideoView
        player={player}
        nativeControls
        style={{ width: "100%", height: 240, borderRadius: 16 }}
        contentFit="contain"
      />
      {error ? (
        onRetry ? (
          <Button title="Reload video" onPress={onRetry} />
        ) : (
          <Notice text={error} error />
        )
      ) : null}
    </View>
  );
}
export function PhotoViewer({ uri, onRetry }: { uri: string; onRetry?: () => void }) {
  const [open, setOpen] = useState(false),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    setFailed(false);
  }, [uri]);
  if (failed && onRetry) return <Button title="Reload photo" onPress={onRetry} />;
  return (
    <>
      <Pressable accessibilityLabel="Open photo" onPress={() => setOpen(true)}>
        <Image
          source={{ uri }}
          style={{ width: "100%", height: 240, borderRadius: 16 }}
          resizeMode="cover"
          onError={() => setFailed(true)}
        />
        {failed ? <Notice error text="Photo could not load. Please refresh." /> : null}
      </Pressable>
      <PhotoLightbox uri={open ? uri : null} onClose={() => setOpen(false)} />
    </>
  );
}
