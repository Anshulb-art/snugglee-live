import React, { useState } from "react";
import { Image, View } from "react-native";
import { roomKind } from "../services/discovery";
import { RoomCoverArt } from "./RoomCoverArt";

type RoomPhotoProps = {
  uri?: string | null;
  category?: string | null;
  size: number;
  borderRadius?: number;
};

/** The saved room picture, shared by its header and discovery cards. */
export function RoomPhoto({ uri, category, size, borderRadius = size * .22 }: RoomPhotoProps) {
  const photoUri = typeof uri === "string" ? uri.trim() : "";
  return <View accessible={false} testID="room-photo"
    style={{ width: size, height: size, borderRadius, overflow: "hidden" }}>
    <RoomPhotoContent key={photoUri} uri={photoUri} category={category} size={size} />
  </View>;
}

function RoomPhotoContent({ uri, category, size }: Omit<RoomPhotoProps, "borderRadius">) {
  const [failed, setFailed] = useState(false);
  // A new saved URL mounts fresh image state. A late error from the previous
  // picture therefore cannot hide its replacement.
  return uri && !failed
    ? <Image accessible={false} source={{ uri }} resizeMode="cover"
      style={{ width: size, height: size }} onError={() => setFailed(true)} />
    : <RoomCoverArt kind={roomKind(category ?? undefined)} size={size} />;
}
