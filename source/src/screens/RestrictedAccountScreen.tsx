import React from "react";
import { useAccountStatus } from "../hooks/useAccountStatus";
import { Text } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { Button, Notice, Page } from "../components/ScreenKit";
import { useAuth } from "../context/AuthContext";
export function RestrictedAccountScreen() {
  const navigation = useNavigation<any>(),
    { signOut, session } = useAuth();
  const account = useAccountStatus(session?.user.id);
  return (
    <Page title="Account access" onBack={() => void signOut()}>
      <Notice
        text={
          account.status === "suspended"
            ? "Account temporarily suspended"
            : "Account access restricted"
        }
      />
      <Notice
        text={account.reason || "Support can review your account status."}
      />
      {account.startsAt ? (
        <Notice
          text={"Started " + new Date(account.startsAt).toLocaleString()}
        />
      ) : null}
      {account.expiresAt ? (
        <Notice
          text={
            "Access returns " + new Date(account.expiresAt).toLocaleString()
          }
        />
      ) : null}
      <Button
        title="Contact support"
        onPress={() => navigation.navigate("Support")}
      />
      <Button
        title="Continue account deletion"
        onPress={() => navigation.navigate("DeleteAccount")}
      />
      <Button title="Sign out" onPress={() => void signOut()} />
    </Page>
  );
}
