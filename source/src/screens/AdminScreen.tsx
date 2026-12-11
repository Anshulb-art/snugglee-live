import { SuperAdminSlots } from "../components/SuperAdminSlots";
import React, { useCallback, useState } from "react";
import { Alert, Text, View } from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { NativeStackScreenProps } from "@react-navigation/native-stack";
import { RootStackParamList } from "../navigation/RootNavigator";
import { Button, Field, Notice, Page, ui } from "../components/ScreenKit";
import { useAuth } from "../context/AuthContext";
import { releaseAction } from "../services/release";
export function AdminScreen({
  navigation,
}: NativeStackScreenProps<RootStackParamList, "Admin">) {
  const { profile } = useAuth(),
    allowed = ["owner", "super_admin", "admin"].includes(profile?.role || "");
  const [data, setData] = useState<any>({}),
    [query, setQuery] = useState(""),
    [people, setPeople] = useState<any[]>([]),
    [note, setNote] = useState(""),
    [paymentReference, setPaymentReference] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const load = useCallback(async () => {
    if (!allowed) return;
    try {
      setData(await releaseAction("admin_overview"));
      setError("");
    } catch (e: any) {
      setError(e.message);
    }
  }, [allowed]);
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );
  const act = (
    action: string,
    payload: Record<string, unknown>,
    label: string,
  ) => {
    if (note.trim().length < 3) {
      setError("Add a review reason before taking action.");
      return;
    }
    Alert.alert(
      label,
      "This action will be recorded with your account and review reason.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Confirm",
          onPress: () => {
            void (async () => {
              setBusy(true);
              setError("");
              try {
                await releaseAction("admin_action", {
                  ...payload,
                  action,
                  note,
                  paymentReference,
                });
                setNote("");
                setPaymentReference("");
                await load();
              } catch (e: any) {
                setError(e.message);
              } finally {
                setBusy(false);
              }
            })();
          },
        },
      ],
    );
  };
  const lookup = async () => {
    setBusy(true);
    setError("");
    try {
      setPeople(await releaseAction("admin_lookup", { query: query.trim() }));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const actionButton = (
    title: string,
    action: string,
    payload: Record<string, unknown>,
    danger = false,
  ) => (
    <Button
      key={action}
      title={title}
      busy={busy}
      danger={danger}
      onPress={() => act(action, payload, title + "?")}
    />
  );
  if (!allowed)
    return (
      <Page title="Admin" onBack={() => navigation.goBack()}>
        <Notice error text="Admin access is required." />
      </Page>
    );
  return (
    <Page title="Control center" onBack={() => navigation.goBack()}>
      <Notice error text={error} />
      {profile?.role === "owner" ? <SuperAdminSlots/> : null}
      <Field
        label="Review reason / support reply"
        value={note}
        onChangeText={setNote}
        multiline
        maxLength={1000}
      />
      {profile?.role === "owner" ? <Field
        label="Actual payment provider reference"
        value={paymentReference}
        onChangeText={setPaymentReference}
        maxLength={150}
      /> : null}
      <Button title="Refresh" onPress={() => void load()} disabled={busy} />
      <Text style={ui.heading}>Accounts</Text>
      {['owner','super_admin'].includes(profile?.role??'')?<Button title="Moderation Control Center" onPress={()=>navigation.navigate('ModerationCenter')}/>:null}
      <Field
        label="Public ID or exact username"
        value={query}
        onChangeText={setQuery}
        maxLength={60}
      />
      <Button title="Find account" onPress={() => void lookup()} busy={busy} />
      {people.map((p) => (
        <View key={p.id} style={ui.card}>
          <Text style={ui.label}>
            {p.display_name} · {p.public_id} · {p.role}
          </Text>
          {profile?.role==='owner'?<Button title="Account security details" disabled={busy} onPress={()=>navigation.navigate('AdminAccount',{userId:p.id})}/>:null}
          {profile?.role==='owner'?<Button title="Award anything" disabled={busy} onPress={()=>navigation.navigate('OwnerAward',{userId:p.id})}/>:null}
          {profile?.role==='owner'&&p.role!=='owner'?<Button title="ID & Official controls" disabled={busy} onPress={()=>navigation.navigate('OwnerIdentity',{userId:p.id})}/>:null}
          {['owner','super_admin'].includes(profile?.role??'')&&p.role==='user'?<Button title="Award this member" onPress={()=>navigation.navigate('StaffAward',{userId:p.id})}/>:null}
          {p.id!==profile?.id && p.role!=="owner" && (p.role!=="super_admin" || profile?.role==="owner") ? <>{actionButton("Suspend account", "suspend", { userId: p.id }, true)}{actionButton("Restore access", "restore", { userId: p.id })}</> : null}
        </View>
      ))}
      <Text style={ui.heading}>Reports ({data.reports?.length || 0})</Text>
      {data.reports?.map((r: any) => (
        <View key={r.id} style={ui.card}>
          <Text style={ui.label}>{r.category}</Text>
          <Text style={ui.text}>{r.details || "No details provided"}</Text>
          <Text selectable style={ui.text}>
            Account: {r.reported_user_id || "Room report"}
          </Text>
          {actionButton("Resolve report", "resolve_report", { id: r.id })}
          {actionButton("Dismiss report", "dismiss_report", { id: r.id })}
        </View>
      ))}
      <Text style={ui.heading}>Support ({data.support?.length || 0})</Text>
      {data.support?.map((r: any) => (
        <View key={r.id} style={ui.card}>
          <Text style={ui.label}>{r.subject}</Text>
          <Text style={ui.text}>{r.message}</Text>
          {profile?.role==='owner'?<Button title="Account security details" disabled={busy} onPress={()=>navigation.navigate('AdminAccount',{userId:r.user_id})}/>:null}
          {actionButton("Reply and resolve", "support_reply", { id: r.id })}
        </View>
      ))}
      <Text style={ui.heading}>
        Verification ({data.verification?.length || 0})
      </Text>
      {data.verification?.map((r: any) => (
        <View key={r.user_id} style={ui.card}>
          <Text style={ui.label}>
            {r.display_name} · {r.public_id}
          </Text>
          <Text style={ui.text}>
            {r.public_note || "Review supporting evidence before approval."}
          </Text>
          {actionButton("Approve reviewed account", "verify_approve", {
            userId: r.user_id,
          })}
          {actionButton("Request more information", "verify_needs_info", {
            userId: r.user_id,
          })}
          {actionButton(
            "Reject verification",
            "verify_reject",
            { userId: r.user_id },
            true,
          )}
        </View>
      ))}
      {profile?.role === "owner" ? <><Text style={ui.heading}>Withdrawals ({data.payouts?.length || 0})</Text>
      {data.payouts?.map((r: any) => (
        <View key={r.id} style={ui.card}>
          <Text style={ui.label}>
            {r.diamonds.toLocaleString()} diamonds · {r.status}
          </Text>
          <Text selectable style={ui.text}>
            {r.user_id}
          </Text>
          <Text style={ui.text}>{r.destination_reference}</Text>
          {r.quote_snapshot ? <Text style={ui.text}>Net: {r.quote_snapshot.currency} {(Number(r.quote_snapshot.net_minor) / 10 ** r.quote_snapshot.currency_decimals).toFixed(r.quote_snapshot.currency_decimals)} · fees {(Number(r.quote_snapshot.fee_minor) / 10 ** r.quote_snapshot.currency_decimals).toFixed(r.quote_snapshot.currency_decimals)} · terms {r.quote_snapshot.terms_version}</Text> : <Text style={ui.text}>Legacy request: review the agreed payout terms before payment.</Text>}
          {actionButton(
            r.status === "pending"
              ? "Approve for payment"
              : "Record completed payment",
            r.status === "pending" ? "payout_approve" : "payout_paid",
            { id: r.id },
          )}
          {actionButton(
            "Reject and return diamonds",
            "payout_reject",
            { id: r.id },
            true,
          )}
        </View>
      ))}
      </> : null}
      <Text style={ui.heading}>Live rooms ({data.rooms?.length || 0})</Text>
      {data.rooms?.map((r: any) => (
        <View key={r.id} style={ui.card}>
          <Text style={ui.label}>{r.name}</Text>
          <Button
            title="Visit room"
            disabled={busy}
            onPress={() => navigation.navigate("Room", { roomId: r.id })}
          />
          {actionButton("Close room", "close_room", { id: r.id }, true)}
        </View>
      ))}
      <Text style={ui.heading}>
        Content review ({data.moderation?.length || 0})
      </Text>
      {data.moderation?.map((r: any) => (
        <View key={r.id} style={ui.card}>
          <Text style={ui.label}>{r.category}</Text>
          <Text style={ui.text}>
            {r.preview || "Content no longer available"}
          </Text>
          <Text selectable style={ui.text}>
            {r.source_type} · {r.source_id}
          </Text>
          {r.user_id
            ? actionButton(
                "Suspend account",
                "suspend",
                { userId: r.user_id },
                true,
              )
            : null}
          {actionButton("Mark action taken", "resolve_moderation", {
            id: r.id,
          })}
          {actionButton("Clear flag", "dismiss_moderation", { id: r.id })}
        </View>
      ))}
      {data.workerFailures?.length ? (
        <Notice
          error
          text={
            data.workerFailures.length +
            " moderation jobs need operator attention. Check the server worker logs and retry configuration."
          }
        />
      ) : null}
      <Text style={ui.heading}>Recent audit trail</Text>
      {data.audit?.map((r: any) => (
        <View key={r.id} style={ui.card}>
          <Text style={ui.label}>{r.action}</Text>
          <Text style={ui.text}>{new Date(r.created_at).toLocaleString()}</Text>
          <Text style={ui.text}>{r.metadata?.reason || ""}</Text>
        </View>
      ))}
    </Page>
  );
}
