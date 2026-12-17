const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), ts = require("typescript");
const React = require("react"), { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
const notice = (id, kind = "joined", created = Date.now()) => ({ id, kind, user_id: "user-" + id, display_name: "Member " + id, created_at: new Date(created).toISOString() });

function runtime() {
  let renderer, timerId = 0, clock = 0, entranceMounts = 0;
  const queries = [], timers = new Map(), selected = [];
  function Entrance(props) { React.useEffect(() => { entranceMounts++; }, []); return React.createElement("Entrance", props); }
  const supabase = { from: (table) => {
    assert.equal(table, "user_cosmetics");
    const query = { userId: null };
    const builder = {
      select: () => builder,
      eq: (field, value) => { if (field === "user_id") query.userId = value; return builder; },
      or: (filter) => { assert.match(filter, /expires_at/); return new Promise((resolve, reject) => { queries.push({ ...query, resolve, reject }); }); },
    };
    return builder;
  } };
  const code = ts.transpileModule(fs.readFileSync("src/room/RoomEvents.tsx", "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const module = { exports: {} };
  new Function("require", "exports", "setTimeout", "clearTimeout", code)((id) => {
    if (id === "./RoomTone") return require("./room-tone-harness.cjs");
    if (id === "react" || id === "react/jsx-runtime") return require(id);
    if (id === "react-native") return { View: "View", Text: "Text", Pressable: "Button" };
    if (id.endsWith("/services/supabase")) return { supabase };
    if (id.endsWith("AnimatedEntranceSequence")) return { AnimatedEntranceSequence: Entrance };
    if (id.endsWith("entranceCatalog")) return { resolveEntrance: (sku) => sku === "unsupported" ? null : sku };
    if (id.endsWith("entrancePlayback")) return require("../src/components/entrancePlayback");
    if (id.endsWith("nobilityRanks")) return require("../src/components/nobilityRanks");
    if (id === "./NobilityArrival") return { NobilityArrival: "NobilityArrival" };
    if (id === "./RoomSurface") return { ink: { muted: "#aaa", gold: "#dab" } };
    throw new Error(id);
  }, module.exports, (fn, duration) => { timers.set(++timerId, { fn, at: clock + duration, duration }); return timerId; }, (id) => timers.delete(id));
  const element = (notices, startedAt, visitKey, identities) => React.createElement(module.exports.RoomJoinEvent, { notices, startedAt, visitKey, identities, onPerson: (id) => selected.push(id) }, React.createElement("Stage"));
  return {
    queries, timers, selected,
    get entranceMounts() { return entranceMounts; },
    get tree() { return renderer; },
    get button() { return renderer.root.findAllByType("Button")[0]; },
    get animation() { return renderer.root.findAllByType("Entrance")[0]; },
    mount: async (notices, startedAt, visitKey, identities) => act(async () => { renderer = create(element(notices, startedAt, visitKey, identities)); }),
    update: async (notices, startedAt) => act(async () => { renderer.update(element(notices, startedAt)); }),
    resolve: async (index, sku = "motorcycle", error = null) => act(async () => {
      queries[index].resolve({ data: sku ? [{ cosmetics: { type: "entrance", sku, name: sku } }] : [], error });
    }),
    complete: async () => act(async () => { renderer.root.findByType("Entrance").props.onComplete(); }),
    nextTimer: async () => act(async () => {
      const [id, next] = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0] ?? [];
      assert.ok(next, "an event should have a deadline"); timers.delete(id); clock = next.at; next.fn();
    }),
    unmount: async () => act(async () => renderer.unmount()),
  };
}

test("room join events use a fixed compact event row, resolve people, and play each entrance once", async () => {
  const r = runtime(); await r.mount([notice("a")]);
  const surface = r.tree.root.findAllByType("View").find((view) => view.props.style.height === 27);
  assert.equal(surface.props.style.height, 27);
  assert.equal(r.button.props.accessibilityLabel, "View Member a");
  await act(async () => r.button.props.onPress()); assert.deepEqual(r.selected, ["user-a"]);
  await r.resolve(0);
  assert.equal(r.animation.props.loop, false); assert.equal(r.animation.props.variant, "motorcycle");
  assert.equal(typeof r.animation.props.onError, "function");
  assert.equal(typeof r.animation.props.onStart, "function");
  assert.equal(r.tree.root.findByProps({testID:"room-arrival-identity"}).props.accessibilityLabel, "Member a arrived · motorcycle");
  const overlay = r.tree.root.findByProps({testID:"room-entrance-overlay"});
  assert.equal(overlay.props.pointerEvents, "none", "entrance cannot intercept seat/chat controls");
  for (const edge of ["top", "bottom", "left", "right"]) assert.equal(overlay.props.style[edge], 0);
  assert.equal(overlay.parent.props.testID, "room-stage-surface", "effects are measured against the stage, not the tiny notice row");
  await r.complete(); assert.equal(r.button, undefined); assert.equal(r.animation, undefined);
  await r.unmount(); assert.equal(r.timers.size, 0);
});

test("returning from a minimized visit does not replay arrivals while a different visit remains independent", async () => {
  const r = runtime(), a = notice("a"), boundary = new Date(Date.now() - 500).toISOString();
  await r.mount([a], boundary, "room:viewer:visit-a"); await r.resolve(0); await r.complete(); await r.unmount();
  await r.mount([a], boundary, "room:viewer:visit-a"); assert.equal(r.button, undefined); assert.equal(r.queries.length, 1); await r.unmount();
  await r.mount([a], boundary, "room:other-viewer:visit-b"); assert.equal(r.button.props.accessibilityLabel, "View Member a"); await r.unmount();
});

test("the server visit boundary admits a delayed own entrance and ignores previous visits despite phone clock skew", async () => {
  const r = runtime(), boundary = "2020-01-01T00:00:00.000Z";
  const old = notice("old", "joined", Date.parse(boundary) - 1);
  const own = notice("own", "joined", Date.parse(boundary));
  await r.mount([old, own], null);
  assert.equal(r.queries.length, 0, "do not consume notices while the visit boundary is loading");
  await r.update([old, own], boundary);
  assert.equal(r.button.props.accessibilityLabel, "View Member own");
  await r.resolve(0);
  assert.equal(r.animation.props.variant, "motorcycle");
  await r.complete();
  await r.update([old, own], boundary);
  assert.equal(r.button, undefined, "each arrival still plays only once");
  await r.unmount();
});

test("a burst is bounded to eight one-shot notices without replaying dropped or previously seen joins", async () => {
  const r = runtime(), notices = Array.from({ length: 40 }, (_, i) => notice(String(i)));
  await r.mount(notices);
  const shown = [];
  for (let i = 0; i < 8; i++) {
    shown.push(r.button.props.accessibilityLabel);
    await r.resolve(i); await r.complete();
  }
  assert.deepEqual(shown, Array.from({ length: 8 }, (_, i) => "View Member " + i));
  assert.equal(r.button, undefined); assert.equal(r.queries.length, 8);
  await r.update([...notices]); assert.equal(r.button, undefined);
  await r.unmount();
});

test("fresh joins do not restart the active entrance or reset its deadline", async () => {
  const r = runtime(), a = notice("a"), b = notice("b");
  await r.mount([a]); await r.resolve(0);
  const complete = r.animation.props.onComplete, timerIds = [...r.timers.keys()];
  assert.equal(r.entranceMounts, 1);
  await r.update([a, b]);
  assert.equal(r.entranceMounts, 1); assert.equal(r.queries.length, 1);
  assert.equal(r.animation.props.onComplete, complete); assert.deepEqual([...r.timers.keys()], timerIds);
  assert.equal(r.button.props.accessibilityLabel, "View Member a");
  await r.complete(); assert.equal(r.button.props.accessibilityLabel, "View Member b");
  await r.resolve(1); assert.equal(r.entranceMounts, 2); await r.unmount();
});

test("stale cosmetics responses cannot animate the next user after a stalled lookup expires", async () => {
  const r = runtime(); await r.mount([notice("slow"), notice("next")]);
  await r.nextTimer(); assert.equal(r.button.props.accessibilityLabel, "View Member next");
  await r.resolve(1, "blazing_motorcycle");
  assert.equal(r.animation.props.variant, "blazing_motorcycle");
  await r.resolve(0, "motorcycle");
  assert.equal(r.animation.props.variant, "blazing_motorcycle");
  assert.equal(r.button.props.accessibilityLabel, "View Member next");
  await r.unmount();
});

test("late-loaded artwork gets a full playback budget and repeated start cannot extend it", async () => {
  const r = runtime(); await r.mount([notice("a"), notice("b")]);
  assert.equal([...r.timers.values()][0].duration, 3000);
  await r.resolve(0);
  assert.equal([...r.timers.values()][0].duration, 5000, "asset load has a separate bounded deadline");
  const oldStart = r.animation.props.onStart;
  await act(async () => oldStart());
  assert.equal([...r.timers.values()][0].duration, 4750);
  const ids = [...r.timers.keys()];
  await act(async () => oldStart());
  assert.deepEqual([...r.timers.keys()], ids, "duplicate start cannot prolong an entrance");
  await r.complete(); await r.resolve(1);
  const nextIds = [...r.timers.keys()];
  await act(async () => oldStart());
  assert.deepEqual([...r.timers.keys()], nextIds, "late former-user start cannot modify the next entrance");
  assert.equal(r.tree.root.findByProps({testID:"room-arrival-identity"}).props.accessibilityLabel, "Member b arrived · motorcycle");
  await r.unmount(); assert.equal(r.timers.size, 0);
});

test("a duplicate old completion never removes or skips the new entrance", async () => {
  const r = runtime(); await r.mount([notice("a"), notice("b"), notice("c")]); await r.resolve(0);
  const oldComplete = r.animation.props.onComplete;
  await r.complete(); await r.resolve(1, "blazing_motorcycle");
  await act(async () => { oldComplete(); oldComplete(); });
  assert.equal(r.button.props.accessibilityLabel, "View Member b");
  assert.equal(r.animation?.props.variant, "blazing_motorcycle", "late completion must not erase the next active effect");
  await r.complete(); assert.equal(r.button.props.accessibilityLabel, "View Member c");
  await r.unmount();
});

test("old history is ignored, ordinary events skip cosmetics, and missing art fades without blocking the queue", async () => {
  const r = runtime(); await r.mount([notice("history", "joined", Date.now() - 60000), notice("follow", "followed_host"), notice("plain")]);
  assert.equal(r.button.props.accessibilityLabel, "View Member follow"); assert.equal(r.queries.length, 0);
  assert.equal([...r.timers.values()][0].duration, 2400);
  await r.nextTimer(); assert.equal(r.button.props.accessibilityLabel, "View Member plain");
  await r.resolve(0, null); assert.equal(r.animation, undefined); assert.equal([...r.timers.values()][0].duration, 2400);
  await r.nextTimer(); assert.equal(r.button, undefined); await r.unmount();
});

test("an earned Nobility rank has a separate arrival ribbon and the blazing pass uses its own budget", async () => {
  const r = runtime();
  await r.mount([notice("noble"), notice("plain")], undefined, undefined, {
    "user-noble": { user_id: "user-noble", vip: 0, aristocracy: 5 },
  });
  const ribbon = r.tree.root.findByType("NobilityArrival");
  assert.equal(ribbon.props.name, "Member noble");
  assert.equal(ribbon.props.rank.name, "Marquis");
  await r.resolve(0, "blazing_motorcycle");
  await act(async () => r.animation.props.onStart());
  assert.equal([...r.timers.values()][0].duration, 2100 + 750);
  await r.complete();
  assert.equal(r.tree.root.findAllByType("NobilityArrival").length, 0);
  await r.unmount();
});
