import { requestUser, readBody, json, headers } from "../_shared/http.ts";
// User-scoped RPC owns the transaction and checks current roles. No service-role writes.
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const { client } = await requestUser(req);
    const body = await readBody(req, 4096);
    const { data, error } = await client.rpc("room_mic_action", {
      p_room: body.roomId, p_action: body.action, p_payload: body,
    });
    if (error) return json({ error: error.message }, 403);
    return json(data);
  } catch {
    return json({ error: "Mic controls are unavailable. Please sign in and try again." }, 400);
  }
});

