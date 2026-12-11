import React, { useState } from "react";
import { Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronLeft } from "lucide-react-native";
import { useAuth } from "../context/AuthContext";
import { Action, IconButton, ink, roomStyles as s } from "../room/RoomSurface";
import {
  ModerationDurationSheet,
  ModerationHistory,
  scopes,
} from "../room/ModerationSheet";
import { moderationAction } from "../room/api";
export function ModerationCenterScreen({ route, navigation }: any) {
  const { profile } = useAuth(),
    insets = useSafeAreaInsets(),
    [query, setQuery] = useState(""),
    [rows, setRows] = useState<any[]>([]),
    [target, setTarget] = useState<any>(null),
    [scope, setScope] = useState<string | null>(null),
    [note, setNote] = useState(""),
    [notes, setNotes] = useState<any[]>([]),
    [revision, setRevision] = useState(0);
  const staff = ["owner", "super_admin"].includes(profile?.role ?? "");
  const roomId = route.params?.roomId ?? null;
  return (
    <View
      style={{
        flex: 1,
        backgroundColor: ink.bg,
        paddingTop: insets.top,
        paddingBottom: insets.bottom,
      }}
    >
      <View style={[s.row, { padding: 8 }]}>
        <IconButton
          icon={ChevronLeft}
          label="Back"
          onPress={() => navigation.goBack()}
        />
        <Text style={s.title}>Moderation Control Center</Text>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 20 }}
        keyboardShouldPersistTaps="handled"
      >
        {!staff ? (
          <Text style={s.text}>Platform moderation access is required.</Text>
        ) : (
          <>
            <Text style={s.muted}>
              Search accounts, review active restrictions and apply scoped
              moderation.
            </Text>
            <TextInput
              accessibilityLabel="Search ID, username or display name"
              placeholder="User ID, username or display name"
              placeholderTextColor={ink.muted}
              value={query}
              onChangeText={setQuery}
              style={s.field}
            />
            <Action
              label="Search accounts"
              disabled={query.trim().length < 2}
              onPress={async () => {
                setRows(await moderationAction(null, "search", { query }));
                setTarget(null);
                setScope(null);
              }}
            />
            {rows.map((r) => (
              <Pressable
                key={r.id}
                accessibilityRole="button"
                onPress={() => {
                  setTarget(r);
                  setScope(null);
                  setNotes([]);
                }}
                style={{
                  padding: 14,
                  borderBottomWidth: 1,
                  borderColor: ink.line,
                  backgroundColor:
                    target?.id === r.id ? ink.surface : "transparent",
                }}
              >
                <Text style={s.text}>{r.display_name}</Text>
                <Text style={s.muted}>
                  @{r.username} · ID {r.public_id} · {r.role}
                </Text>
              </Pressable>
            ))}
            {target ? (
              <View style={{ marginTop: 24 }}>
                <Text style={s.title}>{target.display_name}</Text>
                {["owner", "super_admin"].includes(target.role) ? (
                  <Text style={[s.muted, { marginVertical: 12 }]}>
                    Protected platform account. Restrictions cannot be applied.
                  </Text>
                ) : scope ? (
                  <ModerationDurationSheet
                    key={scope + target.id}
                    roomId={scope.startsWith("GLOBAL_") ? null : roomId}
                    userId={target.id}
                    name={target.display_name}
                    scope={scope}
                    permanent
                    onSaved={() => {
                      setScope(null);
                      setRevision((v) => v + 1);
                    }}
                  />
                ) : (
                  <>
                    {Object.entries(scopes)
                      .filter(([key]) => roomId || key.startsWith("GLOBAL_"))
                      .map(([key, label]) => (
                        <Action
                          key={key}
                          label={label}
                          onPress={() => setScope(key)}
                        />
                      ))}
                  </>
                )}
                <Text style={s.section}>HISTORY & ACTIVE RESTRICTIONS</Text>
                <ModerationHistory
                  key={target.id + revision}
                  roomId={null}
                  userId={target.id}
                />
                <Text style={s.section}>INTERNAL MODERATION NOTES</Text>
                <TextInput
                  accessibilityLabel="Internal moderation note"
                  placeholder="Add context for the moderation team"
                  placeholderTextColor={ink.muted}
                  value={note}
                  onChangeText={setNote}
                  multiline
                  maxLength={1000}
                  style={s.field}
                />
                <Action
                  label="Save note"
                  disabled={!note.trim()}
                  onPress={async () => {
                    await moderationAction(roomId, "note", {
                      userId: target.id,
                      note,
                    });
                    setNote("");
                    setNotes(
                      await moderationAction(null, "notes", {
                        userId: target.id,
                      }),
                    );
                  }}
                />
                <Action
                  label="View notes"
                  onPress={async () =>
                    setNotes(
                      await moderationAction(null, "notes", {
                        userId: target.id,
                      }),
                    )
                  }
                />
                {notes.map((n) => (
                  <View
                    key={n.id}
                    style={{
                      paddingVertical: 12,
                      borderBottomWidth: 1,
                      borderColor: ink.line,
                    }}
                  >
                    <Text style={s.text}>{n.body}</Text>
                    <Text style={s.muted}>
                      {n.moderator_name} ·{" "}
                      {new Date(n.created_at).toLocaleString()}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  );
}
