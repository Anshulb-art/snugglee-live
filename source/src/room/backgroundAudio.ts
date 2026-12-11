import { NativeEventEmitter, NativeModules, Platform } from "react-native";
const native =
  Platform.OS === "android" ? NativeModules.LiveRoomBackground : null;
export const backgroundAudio = {
  async start(title: string, id: string, microphone: boolean) {
    if (Platform.OS === "android") {
      if (!native)
        throw new Error(
          "Install the latest app build to keep room audio active in the background.",
        );
      await native.start(title, id, microphone);
    }
  },
  stop() {
    native?.stop();
  },
  confirm() {
    native?.confirmAlive();
  },
  onStopped(callback: () => void) {
    const sub = native
      ? new NativeEventEmitter(native).addListener("LiveRoomStopped", callback)
      : null;
    return () => sub?.remove();
  },
  onTick(callback: () => void) {
    const sub = native
      ? new NativeEventEmitter(native).addListener("LiveRoomTick", callback)
      : null;
    return () => sub?.remove();
  },
};
