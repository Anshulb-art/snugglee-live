import { requestUser, readBody } from "../_shared/http.ts";
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization,x-client-info,apikey,content-type",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Content-Type": "application/json",
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST")
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers,
    });
  try {
    const { client } = await requestUser(req),
      body = await readBody(req, 4096);
    if (
      !["badge", "cosmetic"].includes(String(body.kind)) ||
      !["equip", "unequip"].includes(String(body.action)) ||
      typeof body.itemId !== "string"
    )
      return new Response(
        JSON.stringify({ error: "Choose a valid style and action" }),
        { status: 400, headers },
      );
    const { data, error } = await client.rpc("equip_member_style", {
      p_kind: body.kind,
      p_item: body.itemId,
      p_equip: body.action === "equip",
    });
    if (error)
      return new Response(
        JSON.stringify({
          error:
            "This style could not be equipped. Check ownership and expiry.",
        }),
        { status: 400, headers },
      );
    return new Response(JSON.stringify(data), { headers });
  } catch {
    return new Response(
      JSON.stringify({ error: "Sign in again or retry shortly." }),
      { status: 400, headers },
    );
  }
});

