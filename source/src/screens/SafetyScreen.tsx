import React, { useEffect, useRef, useState } from "react";
import { Text, View, Pressable } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { Button, Field, Notice, Page, useScreenStyles } from "../components/ScreenKit";
import { useAppTheme } from "../theme/appearance";
import { useAuth } from "../context/AuthContext";
import { contactExplanation, usePersonalBlock } from "../hooks/usePersonalBlock";
import { submitSafetyReport } from "../services/moderation";
import { supabase } from "../services/supabase";
import { CheckCircle2 } from "lucide-react-native";

const reasons = {
  harassment: "Harassment",
  hate: "Hate speech",
  sexual: "Sexual content",
  child_safety: "Child safety",
  privacy: "Privacy",
  impersonation: "Impersonation",
  scam: "Scam",
  spam: "Spam",
  other: "Other",
};
type Reason = keyof typeof reasons;
type Props = NativeStackScreenProps<RootStackParamList, "Safety">;

export function SafetyScreen(props: Props) {
  const { session } = useAuth();
  const uid = session?.user.id ?? "";
  const { userId, roomId, messageId, momentId } = props.route.params;
  // Never reuse another account or content item's draft, confirmation or receipt.
  return <ReportForm {...props} key={JSON.stringify([uid, userId, roomId, messageId, momentId])} uid={uid} />;
}

function SecondaryAction({
  title,
  onPress,
  disabled,
}: {
  title: string;
  onPress: () => void;
  disabled: boolean;
}) {
  const ui = useScreenStyles();
  const { clean } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        ui.button,
        { backgroundColor: clean.purpleSoft, opacity: disabled ? 0.5 : pressed ? 0.7 : 1 },
      ]}
    >
      <Text style={[ui.buttonText, { color: clean.purple2 }]}>{title}</Text>
    </Pressable>
  );
}

function ReportForm({ navigation, route, uid }: Props & { uid: string }) {
  const ui = useScreenStyles();
  const { clean } = useAppTheme();
  const { userId, roomId, messageId, momentId } = route.params;
  const block = usePersonalBlock(uid, userId);
  const [name, setName] = useState("");
  const [category, setCategory] = useState<Reason | null>(null);
  const [note, setNote] = useState("");
  const [step, setStep] = useState<"edit" | "review" | "sent">("edit");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const inFlight = useRef(false);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    void (async () => {
      try {
        const { data } = await supabase
          .from("profiles")
          .select("display_name,public_id")
          .eq("id", userId)
          .maybeSingle();
        if (active && data?.display_name)
          setName(data.display_name + (data.public_id ? " · ID " + data.public_id : ""));
      } catch {
        /* The report must remain available if a profile is unavailable. */
      }
    })();
    return () => {
      active = false;
    };
  }, [userId]);

  const submit = async () => {
    if (inFlight.current || step !== "review" || !category) return;
    inFlight.current = true;
    setBusy(true);
    setError("");
    try {
      await submitSafetyReport({ userId, roomId, messageId, momentId, category, note: note.trim() });
      setStep("sent");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The report could not be submitted. Try again.");
      inFlight.current = false;
    } finally {
      setBusy(false);
    }
  };

  const subject = messageId ? "Room message" : momentId ? "Moment" : userId ? "Member" : "Room";
  const attached = !!messageId || !!momentId;
  const limit = attached ? 650 : 1000;
  return (
    <Page
      title={
        step === "review"
          ? "Review report"
          : step === "sent"
            ? "Report sent"
            : "Report a " + subject.toLowerCase()
      }
      onBack={() => navigation.goBack()}
    >
      {!!name && <Text style={ui.label}>{name}</Text>}
      {step === "sent" ? (
        <>
          <Notice text="Your report was submitted for review." />
          <Button title="Done" onPress={() => navigation.goBack()} />
        </>
      ) : step === "review" && category ? (
        <>
          <View style={ui.card}>
            <Text style={ui.label}>{reasons[category]}</Text>
            <Text style={ui.text}>{note.trim() || "No additional details"}</Text>
          </View>
          <Text style={ui.text}>
            Your account and the {subject.toLowerCase()} you selected are linked to this report.{" "}
            {attached
              ? "The review team will also receive an excerpt of the content."
              : roomId
                ? "This includes the room ID. This form does not attach room audio."
                : ""}
          </Text>
          <Notice text={error} error />
          <Button title="Submit report" busy={busy} onPress={() => void submit()} />
          <SecondaryAction
            title="Edit report"
            disabled={busy}
            onPress={() => {
              setStep("edit");
              setError("");
            }}
          />
        </>
      ) : (
        <>
          <Text style={[ui.text, { marginBottom: 14 }]}>
            Choose the reason that best describes what happened.
          </Text>
          <View accessibilityRole="radiogroup" accessibilityLabel="Report reason" style={ui.row}>
            {(Object.keys(reasons) as Reason[]).map((c) => {
              const selected = c === category;
              return (
                <Pressable
                  key={c}
                  accessibilityRole="radio"
                  accessibilityLabel={reasons[c]}
                  accessibilityState={{ checked: selected }}
                  onPress={() => setCategory(c)}
                  style={({ pressed }) => [
                    ui.card,
                    {
                      minHeight: 46,
                      marginVertical: 0,
                      paddingVertical: 11,
                      paddingHorizontal: 13,
                      borderRadius: 14,
                      flexDirection: "row",
                      alignItems: "center",
                      gap: 6,
                      opacity: pressed ? 0.7 : 1,
                    },
                    selected && { borderColor: clean.purple2, backgroundColor: clean.purpleSoft },
                  ]}
                >
                  {selected && <CheckCircle2 size={16} color={clean.purple2} />}
                  <Text style={[ui.text, selected && { color: clean.purple2, fontWeight: "700" }]}>
                    {reasons[c]}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {category === "child_safety" && (
            <Notice text="For child-safety reports, describe the account or content. Do not upload or forward suspected illegal images. In immediate danger, contact local emergency services." />
          )}
          <Field label="Details (optional)" value={note} onChangeText={setNote} multiline maxLength={limit} />
          <Text style={[ui.text, { textAlign: "right" }]}>
            {note.length}/{limit}
          </Text>
          <Button
            title="Review report"
            disabled={!category}
            onPress={() => {
              if (category) {
                block.cancel();
                setStep("review");
              }
            }}
          />
        </>
      )}
      {block.available && step !== "review" && (
        <View style={ui.card}>
          <Text style={ui.label}>Personal contact</Text>
          {block.requested !== null ? (
            <>
              <Text style={ui.text}>{contactExplanation(block.requested)}</Text>
              <Button
                title={block.requested ? "Confirm block" : "Confirm unblock"}
                danger={block.requested}
                busy={block.saving}
                onPress={() => void block.confirm()}
              />
              <SecondaryAction title="Cancel" disabled={block.saving} onPress={block.cancel} />
            </>
          ) : (
            <>
              <Text style={ui.text}>
                {block.blocked
                  ? "You’ve blocked direct messages with this account."
                  : "Blocking direct messages is separate from reporting."}
              </Text>
              <Button
                title={block.blocked ? "Unblock this account" : "Block this account"}
                danger={!block.blocked}
                busy={block.loading}
                onPress={block.request}
              />
            </>
          )}
          <Notice text={block.error} error />
          {!!block.error && (
            <SecondaryAction title="Check block status again" disabled={block.saving} onPress={block.retry} />
          )}
        </View>
      )}
    </Page>
  );
}
