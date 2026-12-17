import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { Sparkles } from "lucide-react-native";
import type { DirectMessage } from "../services/messaging";
import { supabase } from "../services/supabase";
import { colors } from "../theme/tokens";

type Task = "reply" | "rewrite" | "summarize";
type Result = { label: string; text: string };
type Props = {
  conversationId: string;
  uid: string;
  draft: string;
  messages: DirectMessage[];
  onUse: (draft: string) => void;
};

const tasks = { reply: "Reply", rewrite: "Rewrite", summarize: "Highlights" } as const;

export function MessageAssist(props: Props) {
  const [task, setTask] = useState<Task>(props.draft.trim() ? "rewrite" : "reply");
  const [notes, setNotes] = useState("");
  const [tone, setTone] = useState("Natural");
  const recent = props.messages.filter(m =>
    m.conversation_id === props.conversationId && m.message_type === "text" && m.body?.trim()
  ).slice(task === "reply" ? -4 : -8);
  const recentText = recent.map(m => ({
    id: m.id, mine: m.sender_id === props.uid, text: Array.from(m.body!.trim()).slice(0, 500).join(""),
  }));
  const draft = (task === "reply" ? notes : props.draft).trim();
  const reason = task === "rewrite" && !draft ? "Type a message first, then open Assist to rewrite it."
    : draft.length > 1500 ? "Shorten your draft to 1,500 characters." : "";
  return (
    <View>
      <View style={s.tabs}>
        {(Object.keys(tasks) as Task[]).map(t => (
          <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: task === t }}
            onPress={() => setTask(t)} style={[s.tab, task === t && s.active]}>
            <Text style={[s.tabText, task === t && s.activeText]}>{tasks[t]}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.card}>
        {task === "summarize" ? <>
          <Text style={s.heading}>Recent highlights · On device</Text>
          <Text style={s.note}>Recent questions and plans, or the latest lines if none stand out. Only you see this recap.</Text>
          {!recentText.length && <Text style={s.copy}>No text messages yet.</Text>}
          {highlights(recentText).map(m => (
            <View key={m.id} style={s.message}>
              <Text style={s.label}>{m.mine ? "You" : "Them"}</Text>
              <Text style={s.copy}>{m.text}</Text>
            </View>
          ))}
        </> : <>
          {task === "rewrite" ? <>
            <Text style={s.heading}>Your draft only</Text>
            {!reason && <Text style={s.copy}>{draft}</Text>}
          </> : <>
            <Text style={s.heading}>What would you like to say?</Text>
            <TextInput accessibilityLabel="Reply notes" multiline maxLength={1500}
              style={s.input} value={notes} onChangeText={setNotes}
              placeholder="I can play after dinner. Ask which room."
              placeholderTextColor="#C5BBD9" keyboardAppearance="dark" />
            <Text style={s.note}>Write your own notes in any language. Leave this blank for a basic suggestion based on this chat.</Text>
          </>}
          {!!draft && !reason && <View style={s.tabs}>
            {["Natural", "Playful", "Polite"].map(item => (
              <Pressable key={item} accessibilityRole="radio" accessibilityState={{ checked: tone === item }}
                accessibilityLabel={item + " tone"} onPress={() => setTone(item)}
                style={[s.tab, tone === item && s.active]}>
                <Text style={[s.tabText, tone === item && s.activeText]}>{item}</Text>
              </Pressable>
            ))}
          </View>}
          {reason ? <Text style={s.note}>{reason}</Text> : (
            <Actions key={JSON.stringify([props.uid, props.conversationId, task, draft, tone])} tone={tone}
              task={task} conversationId={props.conversationId} draft={draft}
              hasDraft={!!props.draft.trim()} recent={recentText} onUse={props.onUse} />
          )}
        </>}
      </View>
    </View>
  );
}

function highlights<T extends { text: string }>(lines: T[]) {
  const relevant = lines.filter(m => /[?？؟]|\d|\b(today|tomorrow|tonight|morgen|kal|room|game)\b/i.test(m.text));
  return (relevant.length ? relevant : lines).slice(-3);
}

// A changed draft, conversation or selection unmounts this action and invalidates
// the response. No prompt or result is persisted, and this component cannot send.
function Actions({ tone, task, conversationId, draft, recent, hasDraft, onUse }: {
  tone: string; task: Exclude<Task, "summarize">; conversationId: string; draft: string; onUse: Props["onUse"];
  hasDraft: boolean; recent: { id: string; mine: boolean; text: string }[];
}) {
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inflight = useRef<AbortController | null>(null);
  useEffect(() => () => {
    inflight.current?.abort();
    inflight.current = null;
  }, []);

  function basic(reason = "") {
    setError(reason);
    if (task === "rewrite" || draft) {
      const cleaned = draft.replace(/[ \t]+/g, " ").replace(/ +([?!,.])/g, "$1");
      setResult({ label: task === "reply" ? "Basic · Tidied notes" : "Basic · Tidied draft", text: cleaned.replace(/^[a-z]/, c => c.toUpperCase()) });
    } else {
      const latest = [...recent].reverse().find(m => !m.mine)?.text || "";
      const text = /\b(thanks?|danke|shukriya)\b/i.test(latest) ? "You’re welcome! 😊"
        : /\b(hi|hey|hello|hallo|salam)\b/i.test(latest) ? "Hey! How’s it going?"
        : /\b(room|play|game|join)\b/i.test(latest) ? "Which room should I join?"
        : "Tell me a little more?";
      setResult({ label: "Basic · Reply idea", text });
    }
  }

  async function ask() {
    if (!draft || inflight.current) return;
    const controller = new AbortController();
    inflight.current = controller;
    setBusy(true);
    setResult(null);
    setError("");
    try {
      const { data, error: failure } = await supabase.functions.invoke("assist-message", {
        body: {
          task, tone, conversationId, consent: "google-gemini-once-v1",
          draft,
        },
        signal: controller.signal, timeout: 20000,
      });
      if (inflight.current !== controller) return;
      if (failure || data?.error) {
        const status = failure?.context?.status;
        setError(status === 429 ? "The daily limit was reached. Basic tools are still available."
          : status === 403 ? "Gemini requires an adult account with access to this chat."
          : status === 422 ? "No complete suggestion was available. Try different wording."
          : "Gemini couldn’t connect. Try again or use the basic option.");
      } else if (data?.provider === "basic") {
        basic(data.reason === "disabled" ? "Gemini is off. This result was made on your device."
          : "Gemini was unavailable. This result was made on your device.");
      } else if (data?.provider === "gemini" && typeof data.text === "string" && data.text.trim()) {
        setResult({ label: "Gemini · " + tasks[task], text: data.text.trim() });
      } else {
        setError("No suggestion was returned. Please try again.");
      }
    } catch {
      if (inflight.current === controller) setError("Couldn’t connect. Check your connection or use basic tools.");
    } finally {
      if (inflight.current === controller) {
        inflight.current = null;
        setBusy(false);
      }
    }
  }

  return <>
    {draft ? <>
    <Text style={s.note}>Google Gemini will process your {task === "rewrite" ? "draft" : "notes"} and chosen tone. Chat history stays out of the request. Google may keep inputs and replies briefly for safety. Leave out private details.</Text>
    <Pressable accessibilityRole="button" accessibilityLabel="Allow once and ask Gemini"
      disabled={busy} accessibilityState={{ disabled: busy, busy }} onPress={ask} style={s.ask}>
      {busy ? <ActivityIndicator color="white" /> : <Sparkles color="white" size={16} />}
      <Text style={s.action}>{busy ? "Working…" : "Allow once & ask Gemini"}</Text>
    </Pressable>
    </> : null}
    <Pressable accessibilityRole="button" disabled={busy} style={s.basic} onPress={() => basic()}>
      <Text style={s.link}>Use basic tools on this device</Text>
    </Pressable>
    {error ? <Text accessibilityLiveRegion="polite" style={s.feedback}>{error}</Text> : null}
    {result && <View style={s.result} accessibilityLiveRegion="polite">
      <Text style={s.label}>{result.label}</Text>
      <Text selectable style={s.copy}>{result.text}</Text>
      <Pressable accessibilityRole="button" onPress={() => onUse(result.text)} style={s.ask}>
        <Text style={s.action}>{hasDraft ? "Replace my draft" : "Use as draft"}</Text>
      </Pressable>
      <Text style={s.note}>Review and edit before sending.</Text>
    </View>}
  </>;
}

const s = StyleSheet.create({
  tabs: { flexDirection: "row", flexWrap: "wrap", marginTop: 10, gap: 5 },
  tab: { flexGrow: 1, minHeight: 44, padding: 8, alignItems: "center", justifyContent: "center", borderRadius: 16 },
  active: { backgroundColor: "#392960" },
  tabText: { color: colors.text2, fontSize: 14, fontWeight: "600" },
  activeText: { color: "#EEE7FF" },
  card: { marginTop: 10, padding: 14, borderRadius: 18, backgroundColor: "#22202E" },
  input: { color: "white", marginTop: 10, padding: 12, backgroundColor: "#302C43", borderRadius: 12, minHeight: 76, maxHeight: 150, fontSize: 15, textAlignVertical: "top" },
  heading: { color: "white", fontWeight: "700", fontSize: 16 },
  note: { color: "#CEC8DC", fontSize: 13, lineHeight: 19, marginTop: 9 },
  feedback: { color: "#FFE5AA", fontSize: 14, lineHeight: 20, marginVertical: 6 },
  message: { marginTop: 8, borderRadius: 12, padding: 10, backgroundColor: "#302C43", minHeight: 44 },
  label: { color: "#B5F8E3", fontSize: 13, fontWeight: "600" },
  copy: { color: "#FFFFFF", fontSize: 15, marginTop: 5, lineHeight: 21 },
  ask: { paddingVertical: 11, paddingHorizontal: 10, minHeight: 46, flexDirection: "row", alignItems: "center", backgroundColor: "#6543DE", gap: 8, borderRadius: 22, justifyContent: "center", marginTop: 13 },
  action: { fontSize: 15, color: "white", fontWeight: "700", flexShrink: 1, textAlign: "center" },
  basic: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 4 },
  link: { fontSize: 14, color: "#D8CAFF", fontWeight: "600", textAlign: "center" },
  result: { padding: 13, backgroundColor: "#131922", borderRadius: 15, marginTop: 8 },
});
