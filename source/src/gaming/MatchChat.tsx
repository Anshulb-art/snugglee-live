import React, { memo, useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { MessageCircle, Send } from "lucide-react-native";
type Message = { id: string; senderId: string; senderName: string; body: string; createdAt: string };
export const MatchChat = memo(function MatchChat({ messages, uid, disabled, onSend }: { messages: Message[]; uid: string; disabled: boolean; onSend: (text: string) => Promise<void> }) {
  const [text, setText] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [expanded, setExpanded] = useState(false);
  const pending = useRef(false), scroll = useRef<ScrollView>(null);
  const send = async () => {
    if (!text.trim() || pending.current || disabled) return;
    pending.current = true; setBusy(true); setError("");
    const draft = text;
    try { await onSend(draft.trim()); setText(current => current === draft ? "" : current); setExpanded(true); }
    catch (e) { setError((e as Error).message); }
    finally { pending.current = false; setBusy(false); }
  };
  return <View style={s.root}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} accessibilityLabel="Table conversation" onPress={() => setExpanded(!expanded)} style={s.header}><MessageCircle size={16} color="#9DB6B0"/><Text style={s.label}>Table conversation</Text><Text style={s.count}>{messages.length}</Text></Pressable>
    {expanded && <ScrollView ref={scroll} style={{ maxHeight: 155 }} contentContainerStyle={{ gap: 7, paddingBottom: 12 }} onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} keyboardShouldPersistTaps="handled">{messages.length ? messages.map(message => <Text key={message.id} style={s.message}><Text style={{ color: message.senderId === uid ? "#BBDAC7" : "#DCC697", fontWeight: "600" }}>{message.senderName}{message.senderId === uid ? " (you)" : ""}: </Text>{message.body}</Text>) : <Text style={s.hint}>Say hello to your table.</Text>}</ScrollView>}
    <View style={s.composer}><TextInput accessibilityLabel="Message your game table" editable={!disabled} value={text} onChangeText={setText} placeholder="Message the table…" placeholderTextColor="#879D98" maxLength={500} multiline style={s.input}/><Pressable accessibilityRole="button" accessibilityLabel="Send table message" disabled={disabled || busy || !text.trim()} onPress={() => void send()} style={s.send}>{busy ? <ActivityIndicator color="#ABD2BE"/> : <Send size={19} color={disabled || !text.trim() ? "#53655F" : "#ABD2BE"}/>}</Pressable></View>
    {!!error && <Text accessibilityRole="alert" style={s.error}>{error}</Text>}
  </View>;
});
const s = StyleSheet.create({ root: { marginTop: 15, borderTopWidth: 1, borderColor: "#30443C" }, header: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }, label: { fontSize: 12, color: "#B1C6BE", flex: 1 }, count: { color: "#80968C", fontSize: 11 }, message: { color: "#D0DCD5", fontSize: 12, lineHeight: 19 }, hint: { color: "#82988F", fontSize: 12 }, composer: { flexDirection: "row", alignItems: "center", borderRadius: 15, backgroundColor: "#20382F", paddingLeft: 12 }, input: { color: "#E7EBE5", fontSize: 13, minHeight: 46, maxHeight: 100, flex: 1, paddingVertical: 12 }, send: { minHeight: 46, width: 46, alignItems: "center", justifyContent: "center" }, error: { fontSize: 11, color: "#E7ADB5", marginTop: 6 } });
