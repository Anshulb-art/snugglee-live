import React, { useCallback, useState } from "react";
import { Text } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/RootNavigator";
import { Button, Field, Notice, Page, useScreenStyles } from "../components/ScreenKit";
import { releaseAction } from "../services/release";
import { supabase } from "../services/supabase";
import { useAuth } from "../context/AuthContext";
export function VerificationScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, "Verification">) {
  const ui = useScreenStyles();

  const { session, profile } = useAuth();
  const [request, setRequest] = useState<any>(null),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("verification_requests")
      .select("*")
      .eq("user_id", session!.user.id)
      .maybeSingle();
    if (error) setError(error.message);
    else setRequest(data);
  }, [session?.user.id]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await releaseAction("verification_request", { note });
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page title="Account verification" onBack={() => navigation.goBack()}>
      <Text style={ui.heading}>
        {profile?.verified
          ? "Verified"
          : request?.status?.replace("_", " ") || "Not started"}
      </Text>
      <Notice text="Our team reviews verification requests. Describe your public account or host activity. Do not upload identity documents here." />
      {request?.public_note ? <Notice text={request.public_note} /> : null}
      {!profile?.verified && request?.status !== "pending" ? (
        <>
          <Field
            label="Information for the reviewer"
            value={note}
            onChangeText={setNote}
            multiline
            maxLength={300}
          />
          <Button
            title="Submit for review"
            busy={busy}
            disabled={note.trim().length < 5}
            onPress={() => void submit()}
          />
        </>
      ) : null}
      <Notice text={error} error />
      <Button
        title="Contact support"
        onPress={() => navigation.navigate("Support")}
      />
    </Page>
  );
}
