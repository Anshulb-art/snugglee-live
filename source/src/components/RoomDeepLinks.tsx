import React, { useEffect, useState } from "react";
import { Linking } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Crypto from "expo-crypto";
import { useNavigation } from "@react-navigation/native";
import { createPendingRoomLinkStore } from "../services/roomLinks";
export const pendingRoomLinks = createPendingRoomLinkStore(
  AsyncStorage,
  Crypto.randomUUID,
);
export function RoomLinkListener() {
  useEffect(() => {
    // Subscribe first so a warm link received during cold-start hydration wins.
    let received = false;
    const sub = Linking.addEventListener("url", ({ url }) => {
      if (pendingRoomLinks.capture(url)) received = true;
    });
    void pendingRoomLinks.restore();
    void Linking.getInitialURL()
      .then((url) => {
        if (url && !received) pendingRoomLinks.capture(url);
      })
      .catch(() => {});
    return () => sub.remove();
  }, []);
  return null;
}
// Mounted inside policy/device/account gates: never consumes the destination during login or onboarding.
export function RoomLinkResume() {
  const navigation = useNavigation<any>();
  const [pending, setPending] = useState(pendingRoomLinks.pending);
  useEffect(() => {
    setPending(pendingRoomLinks.pending);
    return pendingRoomLinks.subscribe(setPending);
  }, []);
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => {
      navigation.navigate("SharedRoom", {
        publicId: pending.publicId,
        openKey: pending.openKey,
      });
      void pendingRoomLinks.consume(pending.openKey).catch(() => {});
    }, 0);
    return () => clearTimeout(timer);
  }, [pending, navigation]);
  return null;
}
