import React, { useEffect } from "react";
import { Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { CloudOff, LockKeyhole, Timer } from "lucide-react-native";
import { Button, Page } from "../components/ScreenKit";
import { useAuth } from "../context/AuthContext";
import type { AccessState } from "../hooks/useAccountStatus";
import { useLiveRoom } from "../room/LiveRoomProvider";
import { useAppTheme } from "../theme/appearance";

type Props = { account: AccessState & { retry: () => void } };

export function RestrictedAccountScreen({ account }: Props) {
  const navigation = useNavigation<any>();
  const { signOut } = useAuth();
  const { colors } = useAppTheme();
  const { leave } = useLiveRoom();
  // The provider outlives the stack, including when a call is minimized.
  useEffect(() => { leave(); }, [leave]);

  const unknown = account.status === "unavailable";
  const temporary = account.status === "suspended" && !!account.expiresAt;
  const Icon = unknown ? CloudOff : temporary ? Timer : LockKeyhole;
  const title = unknown ? "Can’t check account access"
    : temporary ? "Account temporarily suspended" : "Account access restricted";
  const body = unknown ? "Check your connection and try again. Your account status is unknown."
    : account.reason || "Contact support to ask why access is restricted or request a review.";
  return (
    <Page title="Account access" onBack={() => void signOut()}>
      <View style={{ padding: 20, marginVertical: 14, gap: 12, borderRadius: 22,
        backgroundColor: colors.surface, borderColor: colors.line, borderWidth: 1 }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: "center",
          justifyContent: "center", backgroundColor: colors.tint }}>
          <Icon color={colors.accent} size={26} />
        </View>
        <Text accessibilityRole="alert" style={{ fontSize: 22, fontWeight: "700", color: colors.text }}>{title}</Text>
        <Text selectable style={{ color: colors.text, fontSize: 16, lineHeight: 23 }}>{body}</Text>
        {account.startsAt && <Text style={{ color: colors.muted }}>Started {new Date(account.startsAt).toLocaleString()}</Text>}
        {account.expiresAt && <Text style={{ color: colors.muted }}>Scheduled end {new Date(account.expiresAt).toLocaleString()}</Text>}
      </View>
      <Button title={unknown ? "Try again" : "Check access again"} onPress={account.retry} />
      <Button title="Contact support" onPress={() => navigation.navigate("Support")} />
      <Button title="Continue account deletion" onPress={() => navigation.navigate("DeleteAccount")} />
      <Button title="Sign out" onPress={() => void signOut()} />
    </Page>
  );
}
