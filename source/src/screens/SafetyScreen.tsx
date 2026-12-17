import React, { useState, useRef } from "react";
import { Text, View, Pressable } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/RootNavigator";
import { Button, Field, Notice, Page, useScreenStyles } from "../components/ScreenKit";
import { releaseAction } from "../services/release";
export function SafetyScreen({
  navigation,
  route,
}: NativeStackScreenProps<RootStackParamList, "Safety">) {
  const ui = useScreenStyles();

  const [category, setCategory] = useState("harassment"),
    [note, setNote] = useState(""),
    [busy, setBusy] = useState(false),
    [status, setStatus] = useState(""),
    [error, setError] = useState("");
  const inFlight = useRef(false);
  const run = async (action: string, payload: Record<string, unknown>) => {
    if(inFlight.current)return;
    inFlight.current=true;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      await releaseAction(action, { ...route.params, ...payload });
      setStatus(
        action === "report"
          ? "Your report was submitted for review."
          : "Your block preference was saved.",
      );
    } catch (e: any) {
      setError(e.message);
    } finally {
      inFlight.current=false;
      setBusy(false);
    }
  };
  return (
    <Page title="Report & block" onBack={() => navigation.goBack()}>
      <Text style={ui.text}>Choose a reason for your report.</Text>
      <View style={ui.row}>
        {[
          "child_safety",
          "harassment",
          "hate",
          "sexual",
          "spam",
          "impersonation",
          "privacy",
          "scam",
          "other",
        ].map((c) => (
          <Pressable
            key={c}
            onPress={() => setCategory(c)}
            style={[ui.card, c === category && { borderColor: "#7854F6" }]}
          >
            <Text style={ui.text}>{c === "child_safety" ? "Child safety" : c}</Text>
          </Pressable>
        ))}
      </View>
      <Notice text="For child-safety reports, describe the account or content. Do not upload or forward suspected illegal images. In immediate danger, contact local emergency services." />
      <Field
        label="What happened?"
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={1000}
      />
      <Button
        title="Submit report"
        busy={busy}
        onPress={() => void run("report", { category, note })}
      />
      {route.params.userId ? (
        <>
          <Button
            title="Block this account"
            busy={busy}
            danger
            onPress={() => void run("block", { blocked: true })}
          />
          <Button
            title="Unblock this account"
            busy={busy}
            onPress={() => void run("block", { blocked: false })}
          />
        </>
      ) : null}
      <Notice text={status} />
      <Notice text={error} error />
    </Page>
  );
}
