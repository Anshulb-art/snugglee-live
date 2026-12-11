import { headers, json, requestUser, readBody } from "../_shared/http.ts";
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const { client } = await requestUser(req),
      body = await readBody(req);
    const { data, error } = await client.rpc("send_live_gift", {
      p_room: body.roomId,
      p_recipient: body.recipientId,
      p_gift: body.giftId,
      p_quantity: body.quantity ?? 1,
      p_request_key: body.requestKey,
    });
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true, ...data });
  } catch (e) {
    return json(
      { error: e instanceof Error ? e.message : "Unable to send gift" },
      400,
    );
  }
});

