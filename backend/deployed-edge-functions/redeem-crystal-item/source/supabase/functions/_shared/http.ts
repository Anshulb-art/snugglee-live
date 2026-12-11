import { createClient } from "npm:@supabase/supabase-js@2.116.0";
export const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization,apikey,content-type,x-client-info",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Content-Type": "application/json",
};
export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });
export function serviceClient() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false, autoRefreshToken: false } },
  );
}
export async function requestUser(req: Request, allowRestricted = false) {
  const token = req.headers.get("Authorization");
  if (!token?.startsWith("Bearer ")) throw new Error("Sign in to continue");
  const client = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    {
      global: { headers: { Authorization: token } },
      auth: { persistSession: false, autoRefreshToken: false },
    },
  );
  const { data, error } = await client.auth.getUser();
  if (error || !data.user) throw new Error("Sign in to continue");
  if (!allowRestricted) {
    const { data: state, error } = await client.rpc("release_action", {
      p_action: "account_status",
      p_payload: {},
    });
    if (error) throw new Error("Server update is not ready");
    if (state.status !== "active") throw new Error("Account access restricted");
  }
  return { user: data.user, client, token };
}
export async function readBody(req: Request, maxBytes = 32768) {
  if (Number(req.headers.get("Content-Length") || 0) > maxBytes)
    throw new Error("Request too large");
  if (!req.body) throw new Error("Request body required");
  const reader = req.body.getReader(),
    chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) {
        await reader.cancel();
        throw new Error("Request too large");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const all = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    all.set(c, offset);
    offset += c.length;
  }
  return JSON.parse(new TextDecoder().decode(all));
}
export async function sameSecret(
  actual: string | null,
  expected: string | undefined,
) {
  if (!actual || !expected) return false;
  const encode = new TextEncoder();
  const [a, b] = await Promise.all([
    crypto.subtle.digest("SHA-256", encode.encode(actual)),
    crypto.subtle.digest("SHA-256", encode.encode(expected)),
  ]);
  const aa = new Uint8Array(a),
    bb = new Uint8Array(b);
  let difference = 0;
  for (let i = 0; i < aa.length; i++) difference |= aa[i] ^ bb[i];
  return difference === 0;
}

