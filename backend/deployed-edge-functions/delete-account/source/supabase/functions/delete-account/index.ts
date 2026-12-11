import {
  headers,
  json,
  requestUser,
  readBody,
  serviceClient,
} from "../_shared/http.ts";
import { AccountDeletionError, assertAppleRevocationConfigured, requiresAppleRevocation, revokeAppleAccountAuthorization } from "../_shared/apple-revocation.ts";
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const { user, client, token } = await requestUser(req, true),
      body = await readBody(req);
    const appleRequired = requiresAppleRevocation(user);
    const db = serviceClient();
    if (body.action === "prepare-apple-deletion") {
      if (!appleRequired) throw new AccountDeletionError("This account does not require Apple confirmation.");
      await assertAppleDeletionEligible(db, user.id);
      assertAppleRevocationConfigured();
      return json({ ready: true, appleRequired: true });
    }
    if (body.confirmation !== "DELETE")
      throw new AccountDeletionError("Type DELETE to confirm.");
    if (body.appleAuthorization && (!appleRequired || body.expectedUserId !== user.id))
      throw new AccountDeletionError("The signed-in account changed. Review the current account before requesting deletion again.");
    if (appleRequired) {
      await assertAppleDeletionEligible(db, user.id);
      // Fresh Apple authorization is the reauthentication for this deletion.
      // Do not change the Supabase identity or mutate account data before revoke.
      await revokeAppleAccountAuthorization(user, body.appleAuthorization);
    } else if (
      !user.last_sign_in_at || !Number.isFinite(Date.parse(user.last_sign_in_at)) ||
      Date.now() - Date.parse(user.last_sign_in_at) > 15 * 60 * 1000 ||
      Date.parse(user.last_sign_in_at) > Date.now() + 30000
    )
      throw new AccountDeletionError(
        "Sign out and sign in again, then retry deletion within 15 minutes.",
      );
    const requested = await client.rpc("release_action", {
      p_action: "deletion_request",
      p_payload: { confirmation: "DELETE" },
    });
    if (requested.error) throw requested.error;
    const prefix = user.id;
    // Restrict cleanup to this authenticated user's directories; never accept paths from the client.
    for (const bucket of [
      "avatars",
      "covers",
      "moment-media",
      "message-media",
      "room-backgrounds",
      "room-covers",
      "room-music",
    ]) {
      const pending = [prefix];
      let examined = 0;
      while (pending.length) {
        const folder = pending.pop()!;
        for (;;) {
          const { data, error } = await db.storage
            .from(bucket)
            .list(folder, {
              limit: 100,
              offset: 0,
              sortBy: { column: "name", order: "asc" },
            });
          if (error) {
            if (error.message.toLowerCase().includes("bucket not found")) break;
            throw error;
          }
          if (!data?.length) break;
          const files = data
              .filter((f) => f.id)
              .map((f) => folder + "/" + f.name),
            folders = data
              .filter((f) => !f.id)
              .map((f) => folder + "/" + f.name);
          examined += data.length;
          if (examined > 10000)
            throw new AccountDeletionError(
              "Deletion is pending. Contact support to finish a large media cleanup.",
            );
          if (files.length) {
            const removed = await db.storage.from(bucket).remove(files);
            if (removed.error) throw removed.error;
          }
          // Folder entries are virtual. Finish this page before recursively clearing subdirectories.
          if (folders.length) {
            pending.push(folder, ...folders);
            break;
          }
          if (data.length < 100) break;
        }
      }
    }
    const prepared = await db.rpc("prepare_account_erasure", {
      p_user: user.id,
    });
    if (prepared.error) throw prepared.error;
    const revoked = await db.auth.admin.signOut(token.slice(7), "global");
    if (revoked.error) throw revoked.error;
    const deleted = await db.auth.admin.deleteUser(user.id);
    if (deleted.error) throw deleted.error;
    return json({ deleted: true });
  } catch (e) {
    return json(
      {
        error:
          e instanceof AccountDeletionError || (e instanceof Error && e.message === "Sign in to continue")
            ? e.message
            : "Deletion is pending. Contact support before retrying.",
      },
      400,
    );
  }
});

async function assertAppleDeletionEligible(db: ReturnType<typeof serviceClient>, userId: string) {
  // Check protected accounts before contacting Apple. The existing deletion RPC
  // repeats these checks before marking the account for deletion.
  const { data: profile, error } = await db.from("profiles").select("role").eq("id", userId).single();
  if (error || !profile) throw new AccountDeletionError("Account deletion could not be verified. Contact support for help.");
  if (profile.role === "owner" || profile.role === "super_admin")
    throw new AccountDeletionError("Transfer platform ownership through support before deleting this account.");
  const payouts = await db.from("payout_requests").select("id").eq("user_id", userId).in("status", ["pending", "approved"]).limit(1);
  if (payouts.error) throw new AccountDeletionError("Account deletion could not be verified. Contact support for help.");
  if (payouts.data?.length) throw new AccountDeletionError("Resolve your pending payout before deleting the account.");
}

