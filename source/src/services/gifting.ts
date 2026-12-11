import { supabase } from "./supabase";
import * as Crypto from "expo-crypto";
import AsyncStorage from "@react-native-async-storage/async-storage";
let pending = false;
export async function sendRoomGift(args: {
  roomId: string;
  recipientId: string;
  giftId: string;
  quantity?: number;
}) {
  if (pending) throw new Error("Please wait for the current gift.");
  pending = true;
  try {
    const { data: auth } = await supabase.auth.getSession();
    if (!auth.session) throw new Error("Sign in to send a gift.");
    const storageKey =
      "snugglee.gift.pending." +
      [
        auth.session.user.id,
        args.roomId,
        args.recipientId,
        args.giftId,
        args.quantity ?? 1,
      ].join(".");
    const requestKey =
      (await AsyncStorage.getItem(storageKey)) || Crypto.randomUUID();
    await AsyncStorage.setItem(storageKey, requestKey);
    const { data, error } = await supabase.functions.invoke("send-room-gift", {
      body: { ...args, quantity: args.quantity ?? 1, requestKey },
    });
    if (error) {
      let message = error.message;
      try {
        const response = (error as any).context;
        const body = await response?.json();
        if (body?.error) message = body.error;
        if (response?.status === 400) await AsyncStorage.removeItem(storageKey);
      } catch {}
      throw new Error(message);
    }
    if (data?.error) throw new Error(data.error);
    await AsyncStorage.removeItem(storageKey);
    return data;
  } finally {
    pending = false;
  }
}
