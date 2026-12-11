import React, { useState, useRef } from "react";
import { Alert, Linking } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/RootNavigator";
import { Button, Field, Notice, Page } from "../components/ScreenKit";
import { useAuth } from "../context/AuthContext";
import { deleteMyAccount, requiresAppleDeletionAuthorization } from "../services/deleteAccount";
export function DeleteAccountScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, "DeleteAccount">) {
  const { signOut, session } = useAuth();
  const appleAccount = session?.user ? requiresAppleDeletionAuthorization(session.user) : false;
  const [confirmation, setConfirmation] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const inFlight=useRef(false);
  const remove = async () => {
    if(inFlight.current)return;
    inFlight.current=true;
    setBusy(true);
    setError("");
    try {
      if (await deleteMyAccount(confirmation)) await signOut();
    } catch (e: any) {
      setError(e?.message || "Account deletion could not finish. Contact support for help.");
    } finally {
      inFlight.current=false;
      setBusy(false);
    }
  };
  return (
    <Page title="Delete account" onBack={() => navigation.goBack()}>
      <Notice text="This permanently deletes your profile, owned media, and account access. You will lose remaining virtual items and balances. Required transaction and safety records may be retained under the privacy policy. Cancel store subscriptions separately in your store account." />
      <Notice text={appleAccount
        ? "You’ll confirm with the Apple account linked to Snugglee. Canceling Apple confirmation keeps your account. If you cannot use that Apple account, contact support for deletion help."
        : "For security, sign in again before deletion if your current sign-in is older than 15 minutes."} />
      <Field
        label="Type DELETE to confirm"
        value={confirmation}
        onChangeText={setConfirmation}
        maxLength={6}
      />
      <Button
        title="Permanently delete my account"
        danger
        busy={busy}
        disabled={confirmation !== "DELETE"}
        onPress={() =>
          Alert.alert(
            "Delete account permanently?",
            "This action cannot be undone.",
            [
              { text: "Keep account", style: "cancel" },
              {
                text: "Delete account",
                style: "destructive",
                onPress: () => void remove(),
              },
            ],
          )
        }
      />
      <Notice error text={error} />
      <Button title="Deletion help outside the app" onPress={()=>void Linking.openURL("https://snuggleeliveapp.com/delete-account").catch(()=>setError("Email support@snuggleeliveapp.com to request deletion."))}/>
      <Button
        title="Contact support"
        onPress={() => navigation.navigate("Support")}
      />
    </Page>
  );
}
