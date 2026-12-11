import React, { useEffect } from "react";
import * as Notifications from "expo-notifications";
import { useNavigation } from "@react-navigation/native";
import { useAuth } from "../context/AuthContext";
import { registerNotifications } from "../services/notifications";
export function PushObserver() {
  const { session } = useAuth();
  const navigation = useNavigation<any>();
  useEffect(() => {
    if (!session?.user.id) return;
    void registerNotifications(session.user.id).catch(() => {});
    let handled: string | undefined;
    const open = (r: Notifications.NotificationResponse | null) => {
      if (!r || handled === r.notification.request.identifier) return;
      handled = r.notification.request.identifier;
      // Do not navigate to arbitrary URLs or trust notification content as authorization.
      const data = r.notification.request.content.data;
      if (data?.type === 'room_invite' && /^[1-9][0-9]{0,15}$/.test(String(data.publicRoomId || ''))) {
        navigation.navigate('SharedRoom', { publicId: String(data.publicRoomId) });
      } else navigation.navigate("Notifications");
    };
    const listener =
      Notifications.addNotificationResponseReceivedListener(open);
    void Notifications.getLastNotificationResponseAsync().then(open);
    return () => listener.remove();
  }, [session?.user.id, navigation]);
  return null;
}
