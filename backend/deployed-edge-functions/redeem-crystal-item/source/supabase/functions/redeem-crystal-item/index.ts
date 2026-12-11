import {
  headers,
  json,
  requestUser,
  readBody,
  serviceClient,
} from "../_shared/http.ts";
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const { user } = await requestUser(req),
      body = await readBody(req);
    if (
      typeof body.itemId !== "string" ||
      !/^[0-9a-f-]{36}$/i.test(body.itemId)
    )
      throw new Error("Valid item required");
    const { data, error } = await serviceClient().rpc(
      "process_crystal_redemption",
      { p_user: user.id, p_item: body.itemId },
    );
    if (error) throw error;
    return json({ ok: true, ...data });
  } catch (e) {
    return json(
      { error: e instanceof Error ? e.message : "Redemption failed" },
      400,
    );
  }
});

