import assert from "node:assert/strict";
import { enforceRoomAudio } from "../_shared/room-audio-enforcement.ts";
const job = {
  room_id: "32000000-0000-4000-8000-000000000001",
  user_id: "12000000-0000-4000-8000-000000000001",
  version: 4,
  lease_token: "22000000-0000-4000-8000-000000000001",
  uid: 100001,
  join_rule: 11,
  publish_rule: null,
  block_join: false,
  block_publish: true,
};
async function fixture(
  fail: boolean,
  empty: boolean,
  work: (calls: any[]) => Promise<void>,
) {
  const names = [
      "SUPABASE_URL",
      "SUPABASE_SERVICE_ROLE_KEY",
      "AGORA_APP_ID",
      "AGORA_CUSTOMER_ID",
      "AGORA_CUSTOMER_SECRET",
    ],
    old = names.map((n) => Deno.env.get(n)),
    original = globalThis.fetch,
    calls: any[] = [];
  names.forEach((n) =>
    Deno.env.set(
      n,
      n === "SUPABASE_URL" ? "https://example.supabase.co" : "test-only",
    ),
  );
  globalThis.fetch = async (input: any, init: any) => {
    const url = String(input),
      body = JSON.parse(init?.body ?? "{}");
    calls.push({ url, method: init?.method, body });
    if (url.includes("claim_room_audio_jobs"))
      return Response.json(empty ? [] : [job]);
    if (url.includes("pending_room_audio_jobs"))
      return Response.json(fail || empty ? 1 : 0);
    if (url.includes("finish_room_audio_job"))
      return new Response(null, { status: 204 });
    if (url.includes("kicking-rule"))
      return init.method === "DELETE"
        ? new Response(null, { status: 404 })
        : fail
          ? Response.json({ error: "rate limited" }, { status: 429 })
          : Response.json({ status: "success", id: 23 });
    throw Error("Unexpected request");
  };
  try {
    await work(calls);
  } finally {
    globalThis.fetch = original;
    names.forEach((n, i) =>
      old[i] === undefined ? Deno.env.delete(n) : Deno.env.set(n, old[i]!),
    );
  }
}
Deno.test(
  "provider rules use the exact room and authoritative UID, checkpoint leases and remove stale bans",
  () =>
    fixture(false, false, async (calls) => {
      assert.deepEqual(await enforceRoomAudio("actor"), {
        applied: 1,
        pending: 0,
      });
      const post = calls.find(
        (c) => c.url.includes("kicking-rule") && c.method === "POST",
      );
      assert.equal(post.body.uid, 100001);
      assert.equal(
        post.body.cname,
        "snugglee_32000000000040008000000000000001",
      );
      assert.deepEqual(post.body.privileges, ["publish_audio"]);
      const finished = calls.filter((c) =>
        c.url.includes("finish_room_audio_job"),
      );
      assert.ok(finished.every((c) => c.body.p_lease === job.lease_token));
      assert.equal(finished.at(-1).body.p_success, true);
    }),
);
Deno.test("provider failure remains pending for durable retry", () =>
  fixture(true, false, async (calls) => {
    assert.deepEqual(await enforceRoomAudio(), { applied: 0, pending: 1 });
    assert.equal(
      calls.filter((c) => c.url.includes("finish_room_audio_job")).at(-1).body
        .p_success,
      false,
    );
  }),
);
Deno.test("an already leased pending job cannot appear synchronized", () =>
  fixture(false, true, async () => {
    assert.equal((await enforceRoomAudio("actor", "target")).pending, 1);
  }),
);
