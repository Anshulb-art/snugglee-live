import React, { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/RootNavigator";
import { Button, Field, Notice, Page, useScreenStyles } from "../components/ScreenKit";
import { releaseAction } from "../services/release";
import {useAuth} from '../context/AuthContext';
import {SupportDevicePanel} from '../components/SupportDevicePanel';
export function SupportScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, "Support">) {
  const ui = useScreenStyles();

  const {session}=useAuth();
  const [subject, setSubject] = useState(""),
    [message, setMessage] = useState(""),
    [tickets, setTickets] = useState<any[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const load = async () => {
    try {
      setTickets(await releaseAction("support_list"));
    } catch (e: any) {
      setError(e.message);
    }
  };
  useEffect(() => {
    void load();
  }, []);
  const send = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await releaseAction("support_create", { subject, message });
      setSubject("");
      setMessage("");
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Page title="Support" onBack={() => navigation.goBack()}>
      <Notice text="Send a question or describe a problem. Do not include passwords, OTP codes, bank details, or identity documents." />
      <Field
        label="Subject"
        value={subject}
        onChangeText={setSubject}
        maxLength={100}
      />
      <Field
        label="How can we help?"
        value={message}
        onChangeText={setMessage}
        multiline
      />
      <Button
        title="Send to support"
        onPress={() => void send()}
        busy={busy}
        disabled={subject.trim().length < 3 || message.trim().length < 5}
      />
      <Notice error text={error} />
      {session?.user.id ? <SupportDevicePanel key={session.user.id} userId={session.user.id} hasOpenRequest={tickets.some(t=>t.status==='open')}/>:null}
      <Text style={ui.heading}>Your requests</Text>
      {tickets.map((t) => (
        <View key={t.id} style={ui.card}>
          <Text style={ui.label}>
            {t.subject} · {t.status}
          </Text>
          <Text style={ui.text}>{t.message}</Text>
          {t.reply ? <Notice text={t.reply} /> : null}
        </View>
      ))}
    </Page>
  );
}
