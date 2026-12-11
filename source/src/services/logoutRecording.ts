import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { collectLoginPayload } from './loginRecording';

// Called by the explicit sign-out action, outside the Auth event callback.
// Keep the existing global scope. The server confirms revocation before it logs
// the event; an unavailable history service never prevents ordinary sign-out.
export async function signOutWithRecording(session: Session | null): Promise<void> {
  let confirmed = false;
  if (session?.access_token) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const { data, error } = await supabase.functions.invoke('record-logout', {
        method: 'POST', body: collectLoginPayload(),
        headers: { Authorization: `Bearer ${session.access_token}` }, signal: controller.signal,
      });
      confirmed = !error && data?.signed_out === true;
    } catch { /* Use the ordinary Auth sign-out below. */ }
    finally { clearTimeout(timeout); }
  }
  // Also clear this client's persisted session and emit SIGNED_OUT. The SDK
  // treats a session already revoked by the server as signed out.
  const { error } = await supabase.auth.signOut({ scope: 'global' });
  if (error && !confirmed) throw error;
}
