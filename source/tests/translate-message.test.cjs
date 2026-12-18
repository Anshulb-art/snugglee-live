const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");

// Loads a server function with its HTTP helper, environment and network replaced.
function load(file, mocks, globals = {}) {
  const absolute = path.resolve(__dirname, "..", file);
  const js = ts.transpileModule(fs.readFileSync(absolute, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const exports = {};
  new Function("require", "exports", ...Object.keys(globals), js)(
    (id) => {
      if (Object.hasOwn(mocks, id)) return mocks[id];
      if (id.startsWith(".")) return load(path.relative(path.resolve(__dirname, ".."), path.resolve(path.dirname(absolute), id)), mocks, globals);
      return require(id);
    },
    exports,
    ...Object.values(globals),
  );
  return exports;
}
const shared = load("supabase/functions/_shared/translation.ts", {});

const message = { id: "11111111-1111-4111-8111-111111111111", body: "Wie geht es dir?" };
const good = { responseStatus: 200, responseData: { translatedText: "How are you?" } };
function edge(options = {}) {
  let serve;
  const fetched = [], saved = [], reservations = [], reads = [];
  const env = { ...options.env };
  const body = options.body ?? message.body;
  const client = {
    from(table) {
      reads.push(table);
      const query = {
        select: () => query,
        eq: () => query,
        single: async () => ({ data: { id: message.id, body } }),
        maybeSingle: async () => ({ data: options.cached === undefined ? null : { translated_body: options.cached } }),
      };
      return query;
    },
    rpc: async (...args) => {
      reservations.push(args);
      return { error: null };
    },
  };
  load(
    "supabase/functions/translate-message/index.ts",
    {
      "../_shared/http.ts": {
        headers: {},
        json: (value, status = 200) => Response.json(value, { status }),
        readBody: (r) => r.json(),
        requestUser: async () => ({ client }),
        serviceClient: () => ({
          from: (table) => ({
            upsert: async (row) => {
              saved.push({ table, ...row });
              return { error: null };
            },
          }),
        }),
      },
    },
    {
      Deno: { serve: (fn) => { serve = fn; }, env: { get: (k) => env[k] } },
      fetch: async (url, init) => {
        fetched.push({ url: String(url), init });
        return Response.json(options.reply ?? good, { status: options.status ?? 200 });
      },
    },
  );
  const send = async (request) => {
    const response = await serve(
      new Request("https://example.test", {
        method: "POST",
        body: JSON.stringify({ messageId: message.id, language: "en", ...request }),
      }),
    );
    return { status: response.status, ...(await response.json()) };
  };
  return { send, fetched, saved, reservations, reads };
}
const publicRooms = { TRANSLATION_PUBLIC_FALLBACK: "rooms" };

test("A private message is never sent to the keyless public translation service", async () => {
  for (const env of [{}, publicRooms]) {
    const { send, fetched, saved, reservations, reads } = edge({ env });
    const answer = await send({});
    assert.equal(answer.status, 400);
    assert.match(answer.error, /private messages is not available yet/);
    assert.deepEqual(fetched, [], "the text stayed on our servers");
    assert.deepEqual(saved, []);
    assert.deepEqual(reservations, [], "a refusal does not use up the member's translation allowance");
    assert.deepEqual(reads, ["direct_messages", "message_translations"]);
  }
});

test("Private messages are translated by a configured provider and cached under its name", async () => {
  const deepl = edge({ env: { DEEPL_API_KEY: "unit-test:fx" }, reply: { translations: [{ text: "How are you?" }] } });
  assert.deepEqual(await deepl.send({}), { status: 200, text: "How are you?" });
  assert.equal(deepl.fetched[0].url, "https://api-free.deepl.com/v2/translate");
  assert.equal(deepl.fetched[0].init.method, "POST");
  assert.deepEqual(JSON.parse(deepl.fetched[0].init.body), { text: [message.body], target_lang: "EN" });
  assert.deepEqual(deepl.saved, [
    { table: "message_translations", message_id: message.id, language_code: "en", translated_body: "How are you?", provider: "deepl" },
  ]);
  assert.equal(deepl.reservations.length, 1);

  const own = edge({ env: { TRANSLATION_API_URL: "https://translate.example.test/v1" }, reply: { translatedText: "How are you?" } });
  assert.equal((await own.send({})).text, "How are you?");
  assert.equal(own.fetched[0].url, "https://translate.example.test/v1");
  assert.equal(own.saved[0].provider, "configured");
});

test("Room chat uses the public service only when the operator has opted in", async () => {
  const off = edge({});
  const refused = await off.send({ scope: "room" });
  assert.equal(refused.status, 400);
  assert.match(refused.error, /Translation is not available yet/);
  assert.deepEqual(off.fetched, []);

  const on = edge({ env: publicRooms });
  assert.deepEqual(await on.send({ scope: "room", language: "fil" }), { status: 200, text: "How are you?" });
  assert.equal(on.fetched.length, 1);
  assert.match(on.fetched[0].url, /^https:\/\/api\.mymemory\.translated\.net\/get\?q=Wie%20geht%20es%20dir%3F&langpair=autodetect%7Ctl$/);
  assert.deepEqual(on.saved, [
    { table: "room_message_translations", message_id: message.id, language_code: "fil", translated_body: "How are you?", provider: "mymemory" },
  ]);
});

test("The public service's size limit is checked in bytes before anything is sent", async () => {
  const fits = edge({ env: publicRooms, body: "a".repeat(500) });
  assert.equal((await fits.send({ scope: "room" })).status, 200);
  for (const body of ["a".repeat(501), "ü".repeat(251), "🙂".repeat(126)]) {
    const { send, fetched, reservations } = edge({ env: publicRooms, body });
    const answer = await send({ scope: "room" });
    assert.equal(answer.status, 400);
    assert.match(answer.error, /too long to translate/);
    assert.deepEqual(fetched, []);
    assert.deepEqual(reservations, []);
  }
});

test("A provider notice is reported as a failure and never cached as a translation", async () => {
  const notices = [
    { responseStatus: 429, responseData: { translatedText: "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY. NEXT AVAILABLE IN 10 HOURS 20 MINUTES 05 SECONDS" } },
    { responseStatus: 200, responseData: { translatedText: "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY." } },
    { responseStatus: "403", responseData: { translatedText: "QUERY LENGTH LIMIT EXCEEDED. MAX ALLOWED QUERY : 500 CHARS" } },
    { responseStatus: 200, quotaFinished: true, responseData: { translatedText: "How are you?" } },
    { responseStatus: 200, responseData: { translatedText: "INVALID LANGUAGE PAIR SPECIFIED. EXAMPLE: LANGPAIR=EN|IT USING 2 LETTER ISO OR RFC3066 LIKE ZH-CN." } },
    { responseStatus: 200, responseData: { translatedText: "   " } },
    { responseStatus: 200, responseData: {} },
  ];
  for (const reply of notices) {
    const { send, saved, fetched } = edge({ env: publicRooms, reply });
    const answer = await send({ scope: "room" });
    assert.equal(answer.status, 400, JSON.stringify(reply));
    assert.doesNotMatch(answer.error, /MYMEMORY|QUERY LENGTH|INVALID LANGUAGE/);
    assert.equal(fetched.length, 1);
    assert.deepEqual(saved, [], "nothing was cached for " + JSON.stringify(reply));
  }
  // The accepted spellings of a successful reply.
  for (const reply of [good, { ...good, responseStatus: "200", quotaFinished: false }])
    assert.equal((await edge({ env: publicRooms, reply }).send({ scope: "room" })).text, "How are you?");
});

test("A notice cached by the earlier version is translated again instead of shown", async () => {
  const stale = edge({
    env: { DEEPL_API_KEY: "unit-test" },
    cached: "MYMEMORY WARNING: YOU USED ALL AVAILABLE FREE TRANSLATIONS FOR TODAY.",
    reply: { translations: [{ text: "How are you?" }] },
  });
  assert.deepEqual(await stale.send({}), { status: 200, text: "How are you?" });
  assert.equal(stale.fetched[0].url, "https://api.deepl.com/v2/translate");
  assert.equal(stale.saved[0].translated_body, "How are you?");

  const kept = edge({ env: { DEEPL_API_KEY: "unit-test" }, cached: "How are you?" });
  assert.deepEqual(await kept.send({}), { status: 200, text: "How are you?" });
  assert.deepEqual(kept.fetched, [], "a real cached translation is still served without a new request");
});

test("Provider choice keeps the existing precedence for configured services", () => {
  const choose = (scope, language, settings, text = "hello") => shared.chooseTranslationProvider(scope, language, text, settings);
  assert.equal(choose("direct", "DE", { deeplKey: "k" }), "deepl");
  assert.equal(choose("direct", "DE", { deeplKey: "k", fallbackUrl: "https://t.example.test" }), "deepl");
  assert.equal(choose("direct", "TL", { deeplKey: "k", fallbackUrl: "https://t.example.test" }), "configured");
  assert.equal(choose("room", "FIL", { deeplKey: "k", fallbackUrl: "https://t.example.test" }), "configured");
  assert.equal(choose("room", "DE", { fallbackUrl: "https://t.example.test" }), "configured");
  assert.equal(choose("room", "DE", { deeplKey: "  ", fallbackUrl: " " , publicFallback: " Rooms " }), "mymemory");
  assert.throws(() => choose("room", "DE", { publicFallback: "all" }), /not available yet/);
  assert.throws(() => choose("direct", "DE", { publicFallback: "rooms" }), /private messages/);
  assert.equal(shared.isProviderNotice("My memory of that day is a warning to us all"), false);
  assert.equal(shared.isProviderNotice("mymemory warning: quota"), true);
});
