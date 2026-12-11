import React, { useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";

export function ProfileCover({
  uri,
  variant = "default",
}: {
  uri?: string | null;
  variant?: "default" | "premium";
}) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <View style={StyleSheet.absoluteFill}>
      <LinearGradient
        colors={
          variant === "premium"
            ? ["#284440", "#21323A", "#172128"]
            : ["#DDD4FF", "#F4DFF1", "#DDEFF6"]
        }
        style={StyleSheet.absoluteFill}
      />
      {uri && failed !== uri ? (
        <Image
          source={{ uri }}
          resizeMode="cover"
          onError={() => setFailed(uri)}
          style={{ width: "100%", height: "100%" }}
        />
      ) : null}
      {variant === "premium" ? (
        <LinearGradient
          colors={["rgba(13,20,25,.08)", "rgba(19,25,30,.2)", "#13191E"]}
          locations={[0, 0.45, 1]}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {uri && failed === uri && variant !== "premium" ? (
        <Text
          style={{
            position: "absolute",
            left: 16,
            bottom: 60,
            color: "#514665",
            fontSize: 12,
          }}
        >
          Cover could not load. Select the photo again.
        </Text>
      ) : null}
    </View>
  );
}
