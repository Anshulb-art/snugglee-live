import type { User } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { edgeAction } from "./release";
import { authorizeAppleAccountDeletion } from "./appleAccountDeletion";

export function requiresAppleDeletionAuthorization(user: Pick<User, "identities" | "app_metadata">): boolean {
  return Boolean(user.identities?.some(identity => identity.provider === "apple") ||
    user.app_metadata?.provider === "apple" ||
    (Array.isArray(user.app_metadata?.providers) && user.app_metadata.providers.includes("apple")));
}

/** false means the user canceled Apple's confirmation; only true permits local sign-out. */
export async function deleteMyAccount(confirmation: string): Promise<boolean> {
  if (confirmation !== "DELETE") throw new Error("Type DELETE to confirm.");
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error("Sign in again before deleting your account.");
  let appleAuthorization;
  if (requiresAppleDeletionAuthorization(data.user)) {
    // No DELETE confirmation on this read-only preflight: an older server must
    // reject it rather than accidentally process it as a deletion request.
    const readiness = await edgeAction("delete-account", { action: "prepare-apple-deletion" });
    if (readiness?.ready !== true || readiness?.appleRequired !== true)
      throw new Error("Apple account deletion could not be prepared. Contact support for help.");
    const subjects = data.user.identities?.filter(identity => identity.provider === "apple")
      .map(identity => identity.identity_data?.sub)
      .filter((subject): subject is string => typeof subject === "string" && subject.length > 0) ?? [];
    appleAuthorization = await authorizeAppleAccountDeletion(subjects);
    if (!appleAuthorization) return false;
  }
  const result = await edgeAction("delete-account", {
    confirmation,
    ...(appleAuthorization ? { appleAuthorization, expectedUserId: data.user.id } : {}),
  });
  if (result?.deleted !== true)
    throw new Error("Account deletion has not finished. Contact support before retrying.");
  return true;
}
