import { AssistPlans, useAssistStatus } from "./AssistMembership";
import { useAppTheme } from "../theme/appearance";
import React, { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { useNavigation, type NavigationProp } from "@react-navigation/native";
import type { RootStackParamList } from "../navigation/RootNavigator";
import { Sparkles } from "./VoiceIcons";
import type { DirectMessage } from "../services/messaging";
import { supabase } from "../services/supabase";

type Task = "reply" | "rewrite" | "summarize";
type Result = { label: string; text: string };
type Preview = {
  approved: boolean;
  ready: boolean;
  expiresAt: string | null;
  fingerprint: string;
  lines: { speaker: "me" | "them"; text: string }[];
};
type Props = {
  conversationId: string;
  uid: string;
  onDismiss?: () => void;
  draft: string;
  messages: DirectMessage[];
  onUse: (draft: string) => void;
};

const tasks = { reply: "Reply", rewrite: "Rewrite", summarize: "Summarize" } as const;

export function MessageAssist(props: Props) {
  return <AssistSession key={props.uid + "/" + props.conversationId} {...props} />;
}

function AssistSession(props: Props) {
  const { dark, colors } = useAppTheme();
  const s = React.useMemo(() => makeStyles(colors), [colors]);
  const navigation = useNavigation<NavigationProp<RootStackParamList>>();
  const openPrivacy = () => {
    props.onDismiss?.();
    navigation.navigate("Privacy");
  };
  const status = useAssistStatus(props.uid);
  const premium = status.plan?.pro === true && status.plan.enabled;
  const paid = premium || (status.plan?.tier === "assist" && status.plan.enabled);
  const canAsk = status.plan?.enabled === true && status.plan.remaining > 0;
  const [task, setTask] = useState<Task>(props.draft.trim() ? "rewrite" : "reply");
  const [notes, setNotes] = useState("");
  const [tone, setTone] = useState("Natural");
  useEffect(() => {
    if ((!paid && ["Warm", "Direct"].includes(tone)) || (!premium && ["Witty", "Concise"].includes(tone)))
      setTone("Natural");
  }, [premium, paid, tone]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [checking, setChecking] = useState(false);
  const [warning, setWarning] = useState("");
  const [retryWithdrawal, setRetryWithdrawal] = useState(false);
  const request = useRef(0);
  const lock = useRef(false);
  const recent = props.messages
    .filter((m) => m.conversation_id === props.conversationId && m.message_type === "text" && m.body?.trim())
    .slice(-12);
  const recentText = recent.map((m) => ({
    id: m.id,
    mine: m.sender_id === props.uid,
    text: Array.from(m.body!.trim()).slice(0, 400).join(""),
  }));
  const version = JSON.stringify(recentText);
  const draft = task === "summarize" ? "" : (task === "reply" ? notes : props.draft).trim();
  const reason =
    task === "rewrite" && !draft
      ? "Type a message first, then open Assist to rewrite it."
      : draft.length > 1500
        ? "Shorten your draft to 1,500 characters."
        : "";
  const selection = task !== "rewrite" && preview?.ready ? preview : null;

  useEffect(() => {
    setPreview(null);
    setChecking(false);
    setWarning("");
    setRetryWithdrawal(false);
    return () => {
      request.current++;
      lock.current = false;
    };
  }, [version]);

  useEffect(() => {
    if (!preview?.expiresAt) return;
    const timeout = setTimeout(
      () => {
        setPreview(null);
        setWarning("Permission expired. Review the messages again to continue.");
      },
      Math.max(0, Date.parse(preview.expiresAt) - Date.now()),
    );
    return () => clearTimeout(timeout);
  }, [preview]);

  async function permission(action: "preview" | "approve" | "revoke") {
    if (lock.current) return;
    lock.current = true;
    const seq = ++request.current;
    setChecking(true);
    setWarning("");
    setRetryWithdrawal(false);
    try {
      const { data, error } = await supabase.rpc("assist_chat", {
        p_action: action,
        p_conversation: props.conversationId,
        p_fingerprint: action === "approve" ? preview?.fingerprint : null,
      });
      if (request.current !== seq) return;
      if (error || !data) throw Error();
      if (action === "revoke") {
        setPreview(null);
        setWarning("Permission withdrawn. New requests can’t use these messages.");
      } else {
        if (!Array.isArray(data.lines) || !data.lines.length || !data.fingerprint) throw Error();
        setExpanded(false);
        setPreview(data);
      }
    } catch {
      if (request.current !== seq) return;
      setPreview(null);
      setRetryWithdrawal(action === "revoke");
      setWarning(
        action === "revoke"
          ? "Couldn’t confirm withdrawal. Try again."
          : "Couldn’t confirm this chat. Both people need an eligible adult account. You can still use the tools on this device.",
      );
    } finally {
      if (request.current === seq) {
        lock.current = false;
        setChecking(false);
      }
    }
  }

  return (
    <View>
      <AssistPlans uid={props.uid} status={status} onDismiss={props.onDismiss} />
      <View style={s.tabs}>
        {(Object.keys(tasks) as Task[]).map((t) => (
          <Pressable
            key={t}
            accessibilityRole="tab"
            accessibilityState={{ selected: task === t }}
            onPress={() => setTask(t)}
            style={[s.tab, task === t && s.active]}
          >
            <Text style={[s.tabText, task === t && s.activeText]}>{tasks[t]}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.card}>
        {task === "summarize" ? (
          <>
            <Text style={s.label}>ON THIS DEVICE</Text>
            <Text style={s.heading}>Recent highlights</Text>
            {!recentText.length && <Text style={s.copy}>No text messages yet.</Text>}
            {highlights(recentText).map((m) => (
              <View key={m.id} style={s.message}>
                <Text style={s.speaker}>{m.mine ? "You" : "Them"}</Text>
                <Text style={s.copy}>{m.text}</Text>
              </View>
            ))}
            {!!recentText.length && (
              <Text style={s.note}>
                Selected lines from this chat. For a written summary with decisions and open questions, review
                the texts together below.
              </Text>
            )}
          </>
        ) : (
          <>
            {task === "rewrite" ? (
              <>
                <Text style={s.label}>YOUR DRAFT</Text>
                {!reason && <Text style={s.copy}>{draft}</Text>}
              </>
            ) : (
              <>
                <Text style={s.heading}>What do you want to say?</Text>
                <TextInput
                  accessibilityLabel="Reply notes"
                  multiline
                  maxLength={1500}
                  style={s.input}
                  value={notes}
                  onChangeText={setNotes}
                  placeholder="After dinner works. Ask which room."
                  placeholderTextColor={colors.muted}
                  keyboardAppearance={dark ? "dark" : "light"}
                />
                <Text style={s.note}>
                  Jot down the gist in your own words. Leave it blank for an idea based on the chat.
                </Text>
              </>
            )}
            {(!!draft || !!selection) && !reason && (
              <View style={s.tones}>
                {[
                  "Natural",
                  "Playful",
                  "Polite",
                  ...(paid ? ["Warm", "Direct"] : []),
                  ...(premium ? ["Witty", "Concise"] : []),
                ].map((item) => (
                  <Pressable
                    key={item}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: tone === item }}
                    accessibilityLabel={item + " tone"}
                    onPress={() => setTone(item)}
                    style={[s.tab, s.tone, tone === item && s.chosen]}
                  >
                    <Text style={[s.tabText, tone === item && s.selected]}>{item}</Text>
                  </Pressable>
                ))}
              </View>
            )}
          </>
        )}
        {task !== "rewrite" && recentText.length > 0 && (
          <View style={s.sharing}>
            {!preview ? (
              <Pressable
                accessibilityRole="button"
                disabled={checking}
                style={s.review}
                onPress={() => void permission("preview")}
              >
                <Text style={s.link}>{checking ? "Checking…" : "Review texts for Assist"}</Text>
              </Pressable>
            ) : (
              <>
                {preview.approved && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ expanded }}
                    style={s.review}
                    onPress={() => setExpanded(!expanded)}
                  >
                    <Text style={s.link}>{expanded ? "Hide approved texts" : "Show approved texts"}</Text>
                  </Pressable>
                )}
                {(!preview.approved || expanded) && (
                  <>
                    <Text style={s.label}>TEXT PREVIEW</Text>
                    <Text style={s.note}>
                      Only these excerpts are included. No media or account IDs. Check for sensitive details.
                    </Text>
                    {preview.lines.map((line, i) => (
                      <Text style={s.excerpt} key={i}>
                        <Text style={s.speaker}>{line.speaker === "me" ? "You  " : "Them  "}</Text>
                        {line.text}
                      </Text>
                    ))}
                  </>
                )}
                {preview.approved ? (
                  <>
                    <Text style={s.note}>
                      {preview.ready
                        ? "You both approved these lines."
                        : "Waiting for the other person. They can open Assist in this chat and approve the same preview."}
                      {preview.expiresAt
                        ? " Permission ends by " + new Date(preview.expiresAt).toLocaleTimeString() + "."
                        : ""}
                    </Text>
                    {!preview.ready && (
                      <Pressable
                        accessibilityRole="button"
                        disabled={checking}
                        style={s.review}
                        onPress={() => void permission("preview")}
                      >
                        <Text style={s.link}>Check permission</Text>
                      </Pressable>
                    )}
                  </>
                ) : (
                  <>
                    <Text style={s.note}>
                      For 10 minutes, either person can share these exact texts with our external AI service
                      for private replies and summaries if you both agree. The service may keep them briefly
                      for safety. You can withdraw permission here.
                    </Text>
                    <PrivacyLink onPress={openPrivacy} />
                    <Pressable
                      accessibilityRole="button"
                      disabled={checking}
                      style={s.review}
                      onPress={() => void permission("approve")}
                    >
                      <Text style={s.link}>Allow these texts for 10 minutes</Text>
                    </Pressable>
                  </>
                )}
                <Pressable
                  accessibilityRole="button"
                  disabled={checking}
                  style={s.basic}
                  onPress={() => (preview.approved ? void permission("revoke") : setPreview(null))}
                >
                  <Text style={s.subtle}>
                    {preview.approved ? "Withdraw permission" : "Close without sharing"}
                  </Text>
                </Pressable>
              </>
            )}
            {!!warning && (
              <Text accessibilityLiveRegion="polite" style={s.feedback}>
                {warning}
              </Text>
            )}
            {!preview && retryWithdrawal && (
              <Pressable
                accessibilityRole="button"
                disabled={checking}
                style={s.basic}
                onPress={() => void permission("revoke")}
              >
                <Text style={s.subtle}>Withdraw permission</Text>
              </Pressable>
            )}
          </View>
        )}
        {reason ? (
          <Text style={s.note}>{reason}</Text>
        ) : !checking && (task !== "summarize" || selection) ? (
          <Actions
            key={JSON.stringify([task, draft, tone, version, selection?.fingerprint])}
            onPrivacy={openPrivacy}
            canAsk={canAsk}
            refreshPlan={status.refresh}
            tone={tone}
            task={task}
            conversationId={props.conversationId}
            draft={draft}
            selection={selection}
            onExpired={() => {
              setPreview(null);
              setWarning("The chat or permissions changed. Review the latest texts.");
            }}
            hasDraft={!!props.draft.trim()}
            recent={recentText}
            onUse={props.onUse}
          />
        ) : null}
      </View>
    </View>
  );
}

function PrivacyLink({ onPress }: { onPress: () => void }) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="Who processes your text? Read the Privacy Policy"
      style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start" }}
      onPress={onPress}
    >
      <Text style={{ color: colors.accent, fontSize: 14, fontWeight: "600" }}>Who processes your text?</Text>
    </Pressable>
  );
}

function highlights<T extends { text: string }>(lines: T[]) {
  // Keep the latest word on a decision even if it is a one-word change of plan.
  const relevant = lines.filter((m) =>
    /[?？؟]|\d|\b(today|tomorrow|tonight|morgen|kal|room|game|cancel|instead|aaj|baad)\b/i.test(m.text),
  );
  const tail = lines.slice(-1);
  return [...new Set([...(relevant.length ? relevant : lines), ...tail])].slice(-3);
}

function localReply(latest: string, tone: string) {
  const playful = tone === "Playful",
    polite = tone === "Polite";
  if (/\b(shukriya|dhanyavaad)\b/i.test(latest)) return "Arey, koi baat nahi";
  if (/\b(kheloge|khelna|khele|aaoge|kab|aaj|kal)\b/i.test(latest)) return "Kis time ka plan hai?";
  if (/\b(danke|dankeschön)\b/i.test(latest)) return "Gerne!";
  if (/\b(spielen|spielst|kommst)\b/i.test(latest)) return "Wann wollt ihr loslegen?";
  if (/\b(thanks?|thank you)\b/i.test(latest)) return polite ? "You're very welcome." : "Anytime!";
  if (/\b(room|play|game|join|ludo|carrom)\b/i.test(latest)) {
    if (/\d|tonight|later/i.test(latest)) return "Which room should I join?";
    return playful
      ? "Who else is playing? 👀"
      : polite
        ? "What time were you thinking?"
        : "Which room should I join?";
  }
  if (/\b(hi|hey|hello|hallo|salam)\b/i.test(latest)) return "Hey, how’s it going?";
  return "What did you have in mind?";
}

// A changed draft, conversation or selection unmounts this action and invalidates
// the response. No prompt or result is persisted, and this component cannot send.
function Actions({
  onPrivacy,
  canAsk,
  refreshPlan,
  tone,
  task,
  conversationId,
  draft,
  recent,
  hasDraft,
  selection,
  onExpired,
  onUse,
}: {
  onPrivacy: () => void;
  canAsk: boolean;
  refreshPlan: () => void;
  tone: string;
  task: Task;
  selection: Preview | null;
  onExpired: () => void;
  conversationId: string;
  draft: string;
  onUse: Props["onUse"];
  hasDraft: boolean;
  recent: { id: string; mine: boolean; text: string }[];
}) {
  const { colors } = useAppTheme();
  const s = React.useMemo(() => makeStyles(colors), [colors]);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const inflight = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      inflight.current?.abort();
      inflight.current = null;
    },
    [],
  );

  function basic(reason = "") {
    setError(reason);
    if (task === "summarize") return;
    if (task === "rewrite" || draft) {
      const cleaned = draft.replace(/[ \t]+/g, " ").replace(/ +([?!,.])/g, "$1");
      setResult({
        label: task === "reply" ? "Basic · Tidied notes" : "Basic · Tidied draft",
        text: cleaned.replace(/^[a-z]/, (c) => c.toUpperCase()),
      });
    } else {
      const latest = [...recent].reverse().find((m) => !m.mine)?.text || "";
      const text = localReply(latest, tone);
      setResult({ label: "Basic · Reply idea", text });
    }
  }

  async function ask() {
    if (!canAsk || (!draft && !selection) || inflight.current) return;
    const controller = new AbortController();
    inflight.current = controller;
    setBusy(true);
    setResult(null);
    setError("");
    try {
      const { data, error: failure } = await supabase.functions.invoke("assist-message", {
        body: {
          task,
          tone,
          conversationId,
          draft,
          ...(selection
            ? { consent: "google-gemini-excerpts-once-v2", fingerprint: selection.fingerprint }
            : { consent: "google-gemini-once-v1" }),
        },
        signal: controller.signal,
        timeout: 20000,
      });
      if (inflight.current !== controller) return;
      if (failure || data?.error) {
        const status = failure?.context?.status;
        if (status === 409) {
          onExpired();
          return;
        }
        setError(
          status === 429
            ? "You’ve used your AI requests. On-device tools are still available."
            : status === 403
              ? "Check your plan, age eligibility and conversation access."
              : status === 422
                ? "No complete suggestion was available. Try different wording."
                : "Assist couldn’t connect. Try again or use the basic option.",
        );
      } else if (data?.provider === "basic") {
        basic(
          (data.reason === "disabled" ? "Online Assist is off. " : "Online Assist was unavailable. ") +
            (task === "summarize"
              ? "Your local highlights are still available above."
              : "This result was made on your device."),
        );
      } else if (data?.provider === "gemini" && typeof data.text === "string" && data.text.trim()) {
        setResult({
          label: task === "summarize" ? "Assist · Summary" : "Assist · " + tasks[task],
          text: data.text.trim(),
        });
      } else {
        setError("No suggestion was returned. Please try again.");
      }
    } catch {
      if (inflight.current === controller)
        setError("Couldn’t connect. Check your connection or use basic tools.");
    } finally {
      if (inflight.current === controller) {
        inflight.current = null;
        setBusy(false);
        refreshPlan();
      }
    }
  }

  return (
    <>
      {(canAsk || busy) && (draft || selection) ? (
        <>
          <Text style={s.note}>
            {selection
              ? "Our external AI service will receive the approved texts" +
                (draft ? " and your notes" : "") +
                ". "
              : "Our external AI service will receive only your " +
                (task === "rewrite" ? "draft" : "notes") +
                " and tone. "}
            The service may keep inputs and replies briefly for safety. Leave out private details.
          </Text>
          <PrivacyLink onPress={onPrivacy} />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              task === "summarize" ? "Allow once and summarize with Assist" : "Allow once and ask Assist"
            }
            disabled={busy}
            accessibilityState={{ disabled: busy, busy }}
            onPress={ask}
            style={s.ask}
          >
            {busy ? <ActivityIndicator color="#211414" /> : <Sparkles color="#211414" size={16} />}
            <Text style={s.action}>
              {busy
                ? "Working…"
                : task === "summarize"
                  ? "Allow once & summarize"
                  : "Allow once & ask Assist"}
            </Text>
          </Pressable>
        </>
      ) : null}
      {task !== "summarize" && (
        <Pressable accessibilityRole="button" disabled={busy} style={s.basic} onPress={() => basic()}>
          <Text style={s.link}>Use basic tools on this device</Text>
        </Pressable>
      )}
      {error ? (
        <Text accessibilityLiveRegion="polite" style={s.feedback}>
          {error}
        </Text>
      ) : null}
      {result && (
        <View style={s.result} accessibilityLiveRegion="polite">
          <Text style={s.label}>{result.label}</Text>
          <Text selectable style={s.copy}>
            {result.text}
          </Text>
          {task !== "summarize" ? (
            <>
              <Pressable accessibilityRole="button" onPress={() => onUse(result.text)} style={s.ask}>
                <Text style={s.action}>{hasDraft ? "Replace my draft" : "Use as draft"}</Text>
              </Pressable>
              <Text style={s.note}>Review and edit before sending.</Text>
            </>
          ) : (
            <Text style={s.note}>Private recap. Check the original texts for details.</Text>
          )}
        </View>
      )}
    </>
  );
}

const makeStyles = (colors: ReturnType<typeof useAppTheme>["colors"]) =>
  StyleSheet.create({
    tabs: {
      flexDirection: "row",
      flexWrap: "wrap",
      backgroundColor: colors.background,
      borderRadius: 17,
      padding: 4,
      gap: 3,
    },
    tab: {
      flexGrow: 1,
      minHeight: 44,
      paddingHorizontal: 7,
      paddingVertical: 8,
      alignItems: "center",
      justifyContent: "center",
      borderRadius: 13,
    },
    active: { backgroundColor: colors.raised },
    tabText: { color: colors.muted, fontSize: 14, fontWeight: "600" },
    activeText: { color: colors.text },
    card: { paddingTop: 16, paddingHorizontal: 2 },
    input: {
      color: colors.text,
      marginTop: 10,
      padding: 14,
      backgroundColor: colors.background,
      borderWidth: 1,
      borderColor: colors.line,
      borderRadius: 16,
      minHeight: 86,
      maxHeight: 150,
      fontSize: 16,
      lineHeight: 23,
      textAlignVertical: "top",
    },
    heading: {
      color: colors.text,
      fontWeight: "700",
      fontSize: 18,
      lineHeight: 23,
      letterSpacing: -0.3,
      marginTop: 3,
    },
    tones: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 14 },
    tone: { backgroundColor: colors.surface, borderRadius: 24, borderWidth: 1, borderColor: colors.line },
    chosen: { backgroundColor: colors.tint, borderColor: colors.accent },
    selected: { color: colors.accent },
    note: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 8 },
    feedback: { color: colors.gold, fontSize: 14, lineHeight: 20, marginVertical: 6 },
    message: {
      marginTop: 11,
      paddingLeft: 12,
      borderLeftWidth: 2,
      borderColor: colors.accent,
      minHeight: 44,
    },
    label: { color: colors.accent, fontSize: 12, fontWeight: "700", letterSpacing: 1.15 },
    speaker: { color: colors.accent, fontSize: 13, fontWeight: "700" },
    copy: { color: colors.text, fontSize: 16, marginTop: 5, lineHeight: 23 },
    ask: {
      paddingVertical: 12,
      paddingHorizontal: 10,
      minHeight: 50,
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: "#FF8066",
      gap: 9,
      borderRadius: 16,
      justifyContent: "center",
      marginTop: 14,
    },
    action: { fontSize: 15, color: "#211414", fontWeight: "700", flexShrink: 1, textAlign: "center" },
    basic: { minHeight: 44, alignItems: "center", justifyContent: "center", marginTop: 4 },
    link: { fontSize: 15, color: colors.accent, fontWeight: "600", textAlign: "center" },
    subtle: { fontSize: 14, color: colors.muted, fontWeight: "600", textAlign: "center" },
    result: {
      padding: 16,
      backgroundColor: colors.raised,
      borderRadius: 19,
      marginVertical: 12,
      borderWidth: 1,
      borderColor: colors.line,
    },
    sharing: { marginTop: 12 },
    review: {
      minHeight: 46,
      padding: 10,
      borderRadius: 14,
      backgroundColor: colors.tint,
      alignItems: "center",
      justifyContent: "center",
      marginTop: 6,
      marginBottom: 4,
    },
    excerpt: { paddingVertical: 7, fontSize: 15, lineHeight: 22, color: colors.text },
  });
