const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  ts = require("typescript");
const React = require("react"),
  { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
const notice = (id, kind = "joined", created = Date.now()) => ({
  id,
  kind,
  user_id: "user-" + id,
  display_name: "Member " + id,
  created_at: new Date(created).toISOString(),
});

const compiled = new Map();
function source(file) {
  if (!compiled.has(file))
    compiled.set(
      file,
      ts.transpileModule(fs.readFileSync("src/room/" + file + (file==="entranceStyle"?".ts":".tsx"), "utf8"), {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          jsx: ts.JsxEmit.ReactJSX,
          target: ts.ScriptTarget.ES2022,
          esModuleInterop: true,
        },
      }).outputText,
    );
  return compiled.get(file);
}
function row(user, sku = "motorcycle", name = sku) {
  return {
    user_id: user,
    equipped: true,
    expires_at: null,
    cosmetics: { active: true, type: "entrance", sku, name },
  };
}
function runtime({ reduced = false, preference, style, rpcError, idleBanner, arrivalRibbon } = {}) {
  let renderer,
    timerId = 0,
    clock = 0,
    entranceMounts = 0,
    onMotion;
  const queries = [],
    timers = new Map(),
    selected = [],
    motion = [];
  function Entrance(props) {
    React.useEffect(() => {
      entranceMounts++;
    }, []);
    return React.createElement("Entrance", props);
  }
  const supabase = {
    rpc: (name, args) => {
      if (name === "get_room_entrance_style") {
        assert.ok(args.p_user_id);
        return Promise.resolve({ data: style, error: rpcError });
      }
      assert.equal(name, "room_member_art");
      assert.equal(args.p_room_id, "room");
      assert.equal(args.p_members.length, 1);
      return new Promise((resolve, reject) => queries.push({ userId: args.p_members[0], resolve, reject }));
    },
  };
  const native = {
    View: "View",
    Text: "Text",
    Pressable: "Button",
    StyleSheet: { create: (x) => x },
    Easing: { linear: (t) => t },
    AccessibilityInfo: {
      isReduceMotionEnabled: () => preference ?? Promise.resolve(reduced),
      addEventListener: (_, fn) => {
        onMotion = fn;
        return {
          remove() {
            onMotion = undefined;
          },
        };
      },
    },
    Animated: {
      View: "AnimatedView",
      Value: class {
        interpolate(opts) {
          return opts;
        }
      },
      timing: (phase, options) => ({
        start() {
          motion.push(options);
        },
        stop() {
          options.stopped = true;
        },
      }),
    },
  };
  const modules = new Map();
  function load(file) {
    if (modules.has(file)) return modules.get(file);
    const exports = {};
    modules.set(file, exports);
    new Function("require", "exports", "setTimeout", "clearTimeout", source(file))(
      (id) => {
        if (id === "./RoomTone") return require("./room-tone-harness.cjs");
        if (id === "react" || id === "react/jsx-runtime") return require(id);
        if (id === "react-native") return native;
        if (id === "react-native-svg")
          return {
            __esModule: true,
            default: "Svg",
            Defs: "Defs",
            LinearGradient: "LinearGradient",
            RadialGradient: "RadialGradient",
            Stop: "Stop",
            Path: "Path",
            Circle: "Circle",
            Rect: "Rect",
            G: "Group",
          };
        if (id.endsWith("/services/supabase")) return { supabase };
        if (id.endsWith("AnimatedEntranceSequence")) return { AnimatedEntranceSequence: Entrance, RoyalArrivalPoster: "RoyalPoster" };
        if (id.endsWith("entranceCatalog")) return require("../src/components/entranceCatalog");
        if (id.endsWith("entrancePlayback")) return require("../src/components/entrancePlayback");
        if (id.endsWith("/NobilityArt")) return { NobilityCrest: "Crest" };
        if (id.endsWith("nobilityRanks")) return require("../src/components/nobilityRanks");
        if (id.endsWith("/Avatar")) return {Avatar:"Avatar"};
        if (id.endsWith("/AvatarFrame")) return {AnimatedSeatFrame:"Frame",resolveFrameVariant:s=>s};
        if (id.endsWith("/classicEntranceSpecs")) return require("../src/components/classicEntranceSpecs");
        if (id === "./entranceStyle") return load("entranceStyle");
        if (id === "./ArrivalAccents") return {FilmSurround:"Surround",FilmMatte:"Matte",filmInk:"#080B13",ArrivalCurtain:"Curtain"};
        if (id === "./EntranceLandscape") return { EntranceLandscape: "Landscape" };
        if (id === "./NobilityArrival" || id === "./RoomEntranceBanner") return load(id.slice(2));
        throw new Error(id);
      },
      exports,
      (fn, duration) => {
        timers.set(++timerId, { fn, at: clock + duration, duration });
        return timerId;
      },
      (id) => timers.delete(id),
    );
    return exports;
  }
  const { RoomJoinEvent } = load("RoomEvents");
  const element = (notices, startedAt, visitKey, identities, quiet, paused, key, entrancesEnabled) =>
    React.createElement(
      RoomJoinEvent,
      { roomId: "room", idleBanner, arrivalRibbon, notices, startedAt, visitKey, identities, quiet, paused, key, entrancesEnabled, avatarFor:id=>"portrait-"+id, onPerson: (id) => selected.push(id) },
      React.createElement("Stage"),
    );
  return {
    queries,
    timers,
    selected,
    motion,
    setStages: async stages=>act(async()=>{
      const next=React.createElement(React.Fragment,null,...stages.map(({id, notices,paused})=>element(notices,undefined,id,undefined,false,paused,id)));
      if(renderer)renderer.update(next); else renderer=create(next);
    }),
    get plaques() {
      return renderer.root.findAllByProps({ testID: "room-arrival-identity" });
    },
    setMotion: async (value) => act(async () => onMotion(value)),
    rows: async (index, data) => act(async () => queries[index].resolve({ data })),
    get entranceMounts() {
      return entranceMounts;
    },
    get tree() {
      return renderer;
    },
    get button() {
      return renderer.root.findAllByType("Button")[0];
    },
    get animation() {
      return renderer.root.findAllByType("Entrance")[0];
    },
    mount: async (notices, startedAt, visitKey, identities) =>
      act(async () => {
        renderer = create(element(notices, startedAt, visitKey, identities));
      }),
    update: async (notices, startedAt, identities, quiet, entrancesEnabled) =>
      act(async () => {
        renderer.update(element(notices, startedAt, undefined, identities, quiet, undefined, undefined, entrancesEnabled));
      }),
    resolve: async (index, sku = "motorcycle", error = null) =>
      act(async () => {
        queries[index].resolve({ data: sku ? [row(queries[index].userId, sku)] : [], error });
      }),
    complete: async () =>
      act(async () => {
        renderer.root.findByType("Entrance").props.onComplete();
      }),
    nextTimer: async () =>
      act(async () => {
        const [id, next] = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0] ?? [];
        assert.ok(next, "an event should have a deadline");
        timers.delete(id);
        clock = next.at;
        next.fn();
      }),
    unmount: async () => act(async () => renderer.unmount()),
  };
}

test("room join events use a fixed compact event row, resolve people, and play each entrance once", async () => {
  const r = runtime();
  await r.mount([notice("a")]);
  const surface = r.tree.root.findAllByType("View").find((view) => view.props.style.height === 27);
  assert.equal(surface.props.style.height, 27);
  assert.equal(r.button.props.accessibilityLabel, "View Member a");
  await act(async () => r.button.props.onPress());
  assert.deepEqual(r.selected, ["user-a"]);
  await r.resolve(0);
  assert.equal(r.animation.props.loop, false);
  assert.equal(r.animation.props.variant, "motorcycle");
  assert.equal(typeof r.animation.props.onError, "function");
  assert.equal(typeof r.animation.props.onStart, "function");
  assert.equal(
    r.tree.root.findByProps({ testID: "room-arrival-identity" }).props.accessibilityLabel,
    "Member a arrived · motorcycle",
  );
  const overlay = r.tree.root.findByProps({ testID: "room-entrance-overlay" });
  assert.equal(overlay.props.pointerEvents, "none", "entrance cannot intercept seat/chat controls");
  for (const edge of ["top", "bottom", "left", "right"]) assert.equal(overlay.props.style[edge], 0);
  assert.equal(
    overlay.parent.props.testID,
    "room-stage-surface",
    "effects are measured against the stage, not the tiny notice row",
  );
  await r.complete();
  assert.equal(r.button, undefined);
  assert.equal(r.animation, undefined);
  await r.unmount();
  assert.equal(r.timers.size, 0);
});

test("returning from a minimized visit does not replay arrivals while a different visit remains independent", async () => {
  const r = runtime(),
    a = notice("a"),
    boundary = new Date(Date.now() - 500).toISOString();
  await r.mount([a], boundary, "room:viewer:visit-a");
  await r.resolve(0);
  await r.complete();
  await r.unmount();
  await r.mount([a], boundary, "room:viewer:visit-a");
  assert.equal(r.button, undefined);
  assert.equal(r.queries.length, 1);
  await r.unmount();
  await r.mount([a], boundary, "room:other-viewer:visit-b");
  assert.equal(r.button.props.accessibilityLabel, "View Member a");
  await r.unmount();
});

test("the server visit boundary admits a delayed own entrance and ignores previous visits despite phone clock skew", async () => {
  const r = runtime(),
    boundary = "2020-01-01T00:00:00.000Z";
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
  const r = runtime(),
    notices = Array.from({ length: 40 }, (_, i) => notice(String(i)));
  await r.mount(notices);
  const shown = [];
  for (let i = 0; i < 8; i++) {
    shown.push(r.button.props.accessibilityLabel);
    await r.resolve(i);
    await r.complete();
  }
  assert.deepEqual(
    shown,
    Array.from({ length: 8 }, (_, i) => "View Member " + i),
  );
  assert.equal(r.button, undefined);
  assert.equal(r.queries.length, 8);
  await r.update([...notices]);
  assert.equal(r.button, undefined);
  await r.unmount();
});

test("fresh joins do not restart the active entrance or reset its deadline", async () => {
  const r = runtime(),
    a = notice("a"),
    b = notice("b");
  await r.mount([a]);
  await r.resolve(0);
  const complete = r.animation.props.onComplete,
    timerIds = [...r.timers.keys()];
  assert.equal(r.entranceMounts, 1);
  await r.update([a, b]);
  assert.equal(r.entranceMounts, 1);
  assert.equal(r.queries.length, 1);
  assert.equal(r.animation.props.onComplete, complete);
  assert.deepEqual([...r.timers.keys()], timerIds);
  assert.equal(r.button.props.accessibilityLabel, "View Member a");
  await r.complete();
  assert.equal(r.button.props.accessibilityLabel, "View Member b");
  await r.resolve(1);
  assert.equal(r.entranceMounts, 2);
  await r.unmount();
});

test("stale cosmetics responses cannot animate the next user after a stalled lookup expires", async () => {
  const r = runtime();
  await r.mount([notice("slow"), notice("next")]);
  await r.nextTimer();
  assert.equal(r.button.props.accessibilityLabel, "View Member next");
  await r.resolve(1, "blazing_motorcycle");
  assert.equal(r.animation.props.variant, "blazing_motorcycle");
  await r.resolve(0, "motorcycle");
  assert.equal(r.animation.props.variant, "blazing_motorcycle");
  assert.equal(r.button.props.accessibilityLabel, "View Member next");
  await r.unmount();
});

test("late-loaded artwork gets a full playback budget and repeated start cannot extend it", async () => {
  const r = runtime();
  await r.mount([notice("a"), notice("b")]);
  assert.equal([...r.timers.values()][0].duration, 3000);
  await r.resolve(0);
  assert.equal([...r.timers.values()][0].duration, 5000, "asset load has a separate bounded deadline");
  const oldStart = r.animation.props.onStart;
  await act(async () => oldStart());
  assert.equal([...r.timers.values()][0].duration, require("../src/components/entrancePlayback").entranceDurationMs("motorcycle") + 750);
  const ids = [...r.timers.keys()];
  await act(async () => oldStart());
  assert.deepEqual([...r.timers.keys()], ids, "duplicate start cannot prolong an entrance");
  await r.complete();
  await r.resolve(1);
  const nextIds = [...r.timers.keys()];
  await act(async () => oldStart());
  assert.deepEqual([...r.timers.keys()], nextIds, "late former-user start cannot modify the next entrance");
  assert.equal(
    r.tree.root.findByProps({ testID: "room-arrival-identity" }).props.accessibilityLabel,
    "Member b arrived · motorcycle",
  );
  await r.unmount();
  assert.equal(r.timers.size, 0);
});

test("a duplicate old completion never removes or skips the new entrance", async () => {
  const r = runtime();
  await r.mount([notice("a"), notice("b"), notice("c")]);
  await r.resolve(0);
  const oldComplete = r.animation.props.onComplete;
  await r.complete();
  await r.resolve(1, "blazing_motorcycle");
  await act(async () => {
    oldComplete();
    oldComplete();
  });
  assert.equal(r.button.props.accessibilityLabel, "View Member b");
  assert.equal(
    r.animation?.props.variant,
    "blazing_motorcycle",
    "late completion must not erase the next active effect",
  );
  await r.complete();
  assert.equal(r.button.props.accessibilityLabel, "View Member c");
  await r.unmount();
});

test("old history is ignored, ordinary events skip cosmetics, and missing art fades without blocking the queue", async () => {
  const r = runtime();
  await r.mount([
    notice("history", "joined", Date.now() - 60000),
    notice("follow", "followed_host"),
    notice("plain"),
  ]);
  assert.equal(r.button.props.accessibilityLabel, "View Member follow");
  assert.equal(r.queries.length, 0);
  assert.equal([...r.timers.values()][0].duration, 2400);
  await r.nextTimer();
  assert.equal(r.button.props.accessibilityLabel, "View Member plain");
  await r.resolve(0, null);
  assert.equal(r.animation, undefined);
  assert.equal([...r.timers.values()][0].duration, 2400);
  await r.nextTimer();
  assert.equal(r.button, undefined);
  await r.unmount();
});

test("Rank and equipped entrance share one nameplate and one authored playback budget", async () => {
  const r = runtime(),
    n = notice("noble"),
    identities = { [n.user_id]: { user_id: n.user_id, aristocracy: 5 } };
  await r.mount([n], undefined, undefined, identities);
  assert.equal(r.plaques.length, 0);
  await r.rows(0, [row(n.user_id, "blazing_motorcycle", "Blazing Motorcycle")]);
  assert.equal(r.plaques.length, 1);
  assert.equal(r.plaques[0].props.accessibilityLabel, "Member noble arrived · Marquis · Blazing Motorcycle");
  assert.equal(r.plaques[0].props.pointerEvents, "none");
  assert.equal(r.motion.length, 0, "keep the plaque still until the first frame");
  await act(async () => r.animation.props.onStart());
  assert.equal(r.motion.length, 1);
  assert.equal(r.motion[0].duration, 8000);
  assert.equal(r.motion[0].useNativeDriver, true);
  assert.equal(r.motion[0].isInteraction, false);
  assert.equal([...r.timers.values()][0].duration, 8000 + 750);
  await r.update([n], undefined, {});
  assert.equal(r.plaques[0].props.accessibilityLabel, "Member noble arrived · Blazing Motorcycle");
  assert.equal(r.motion.length, 1);
  assert.equal(r.entranceMounts, 1);
  await r.complete();
  assert.equal(r.plaques.length, 0);
  assert.ok(r.motion[0].stopped);
  await r.unmount();
});

test("An earned rank still carries a crest when no vehicle is equipped", async () => {
  const r = runtime(),
    n = notice("peer");
  await r.mount([n], undefined, undefined, { [n.user_id]: { user_id: n.user_id, aristocracy: 3 } });
  await r.resolve(0, null);
  assert.equal(r.plaques.length, 1);
  assert.equal(r.plaques[0].props.accessibilityLabel, "Member peer arrived · Viscount");
  assert.equal(r.entranceMounts, 0);
  assert.equal(r.motion[0].duration, 2400);
  await r.nextTimer();
  assert.equal(r.plaques.length, 0);
  await r.unmount();
});

test("Motion preference bypasses heavy artwork and responds during playback without replay", async () => {
  const r = runtime({ reduced: true }),
    n = notice("short"),
    other = notice("next");
  await r.mount([n, other]);
  await r.resolve(0);
  assert.equal(r.plaques.length, 1);
  assert.equal(r.entranceMounts, 0);
  assert.equal(r.motion.length, 0);
  assert.equal([...r.timers.values()][0].duration, 1600);
  await r.setMotion(false);
  assert.equal(r.entranceMounts, 0);
  await r.nextTimer();
  await r.resolve(1);
  await act(async () => r.animation.props.onStart());
  assert.equal(r.entranceMounts, 1);
  await r.setMotion(true);
  assert.equal(r.animation, undefined);
  assert.equal(r.plaques.length, 1);
  assert.ok(r.motion[0].stopped);
  await r.setMotion(false);
  assert.equal(r.entranceMounts, 1);
  await r.nextTimer();
  await r.unmount();
  assert.equal(r.timers.size, 0);
});

test("A missing animation uses the earned item name without substituting a different vehicle or rank", async () => {
  const r = runtime(),
    n = notice("fallback"),
    second = notice("broken");
  await r.mount([n, second]);
  await r.rows(0, [row(n.user_id, "unsupported", "Ivory Chariot")]);
  assert.equal(r.plaques[0].props.accessibilityLabel, "Member fallback arrived · Ivory Chariot");
  assert.equal(r.animation, undefined);
  assert.equal(r.motion.length, 0);
  await r.nextTimer();
  await r.resolve(1);
  const lateStart = r.animation.props.onStart;
  const player = r.animation.props;
  await act(async () => {
    player.onError("load error");
    player.onComplete();
  });
  assert.equal(r.animation, undefined);
  assert.equal(r.plaques.length, 1);
  await act(async () => lateStart());
  assert.equal([...r.timers.values()][0].duration, 1600);
  await r.nextTimer();
  assert.equal(r.button, undefined);
  await r.unmount();
});

test("Expired, inactive, wrong-user and unequipped rows cannot produce status or artwork", async () => {
  const r = runtime(),
    n = notice("plain"),
    owned = row(n.user_id);
  await r.mount([n], undefined, undefined, { [n.user_id]: { user_id: "another-user", aristocracy: 5 } });
  await r.rows(0, [
    row("someone-else"),
    { ...owned, expires_at: new Date(0).toISOString() },
    { ...owned, expires_at: "invalid" },
    { ...owned, equipped: false },
    { ...owned, cosmetics: { ...owned.cosmetics, active: false } },
    { ...owned, cosmetics: { ...owned.cosmetics, type: "frame" } },
  ]);
  assert.equal(r.plaques.length, 0);
  assert.equal(r.animation, undefined);
  assert.ok(r.button);
  await r.nextTimer();
  await r.unmount();
});

test("Expiry caps an in-flight load and quiet mode clears an entrance without replay", async () => {
  const r = runtime(),
    n = notice("expiring");
  await r.mount([n, n]);
  const entry = row(n.user_id);
  await r.rows(0, [
    { ...entry, cosmetics: [entry.cosmetics], expires_at: new Date(Date.now() + 1200).toISOString() },
  ]);
  assert.ok([...r.timers.values()][0].duration <= 1200);
  assert.equal(r.entranceMounts, 1);
  await r.update([n], undefined, {}, true);
  assert.equal(r.plaques.length, 0);
  assert.equal(r.timers.size, 0);
  await r.update([n]);
  assert.equal(r.queries.length, 1);
  assert.equal(r.button, undefined);
  await r.unmount();
});

test("Leaving during lookup cancels that arrival and a rejoin only plays the newly equipped item", async () => {
  const r = runtime(),
    now = Date.now(),
    first = notice("early", "joined", now);
  const leave = { ...first, id: "away", kind: "left", created_at: new Date(now + 5).toISOString() };
  const rejoin = { ...first, id: "return", created_at: new Date(now + 10).toISOString() };
  await r.mount([first]);
  await r.update([first, leave]);
  await r.resolve(0);
  assert.equal(r.entranceMounts, 0);
  assert.equal(r.plaques.length, 0);
  await r.update([first, leave, rejoin]);
  assert.equal(r.queries.length, 2);
  await r.resolve(1, "thunder_hypercar");
  assert.equal(r.animation.props.variant, "thunder_hypercar");
  assert.equal(r.entranceMounts, 1);
  await r.unmount();
  assert.equal(r.timers.size, 0);
});

test("Lookup errors fall back to a plain join, while a genuine rank survives an unavailable catalog", async () => {
  const r = runtime(),
    a = notice("error"),
    b = notice("rank");
  await r.mount([a, b], undefined, undefined, { [b.user_id]: { user_id: b.user_id, aristocracy: 1 } });
  await r.resolve(0, "motorcycle", { message: "Unavailable" });
  assert.equal(r.animation, undefined);
  assert.equal(r.plaques.length, 0);
  await r.nextTimer();
  await r.nextTimer();
  assert.equal(r.plaques[0].props.accessibilityLabel, "Member rank arrived · Knight");
  await r.resolve(1, "motorcycle");
  assert.equal(r.animation, undefined);
  await r.unmount();
});

test("New editions share the real lead player, preserve their SKU, and skip only the current scene", async () => {
  const r = runtime(), events = [notice("a"), notice("b"), notice("c")];
  const editions = [
    ["phoenix_pursuit", "blazing_motorcycle"],
    ["eclipse_run", "thunder_hypercar"],
    ["dragon_crown", "dragon_rider"],
  ];
  try {
    await r.mount(events);
    for (let i=0;i<events.length;i++) {
      const [edition, variant] = editions[i];
      await r.rows(i, [row(events[i].user_id, "entrance_"+edition, "Localised name")]);
      const clip=r.animation.props;
      assert.equal(clip.variant,variant);
      assert.equal(clip.cinematic,true);
      assert.equal(clip.loop,false);
      await act(async () => clip.onStart());
      assert.equal(r.tree.root.findByType("Landscape").props.sku,"entrance_"+edition);
      assert.equal(r.tree.root.findAllByProps({testID:"arrival-movie-window"}).length,1);
      assert.equal(r.tree.root.findAllByType("Surround").length,0,"no film bed under a special edition");
      assert.equal(r.tree.root.findAllByType("Matte").length,0,"no dark edge");
      assert.equal(r.motion.at(-1).duration,8000);
      assert.equal(r.tree.root.findByType("Stage").parent.props.pointerEvents,"none");
      await act(async () => r.tree.root.findByProps({testID:"dismiss-entrance"}).props.onPress());
      await act(async () => clip.onComplete());
      assert.equal(r.tree.root.findAllByType("Landscape").length,0);
      assert.equal(r.tree.root.findByType("Stage").parent.props.pointerEvents,"auto");
    }
    assert.equal(r.button,undefined);
    assert.deepEqual(r.selected,[]);
  } finally { await r.unmount(); }
});

test("A new visit waits for motion preferences before the first fast equipment response", async () => {
  for (const reduced of [true,false]) {
    let settle;
    const r=runtime({preference:new Promise(resolve=>{settle=resolve;})});
    try {
      await r.mount([notice("first")]);
      assert.equal(r.queries.length,0);
      assert.equal(r.entranceMounts,0);
      await act(async()=>settle(reduced));
      assert.equal(r.queries.length,1);
      await r.resolve(0,"entrance_blazing_motorcycle");
      assert.equal(r.entranceMounts,reduced ? 0 : 1);
      if (!reduced) {
        await act(async()=>r.animation.props.onStart());
        assert.equal(r.motion[0].duration,8000);
      } else {
        assert.equal(r.motion.length,0);
        assert.equal(r.plaques.length,1);
      }
    } finally {await r.unmount();}
    assert.equal(r.timers.size,0);
  }
});

test("An unavailable motion setting keeps the queue usable and falls back without animation",async()=>{
  let settle;
  const r=runtime({preference:new Promise(resolve=>{settle=resolve;})});
  try {
    await r.mount([notice("wait")]);
    await r.nextTimer();
    assert.equal(r.queries.length,1);
    await r.resolve(0,"entrance_phoenix_pursuit");
    assert.equal(r.entranceMounts,0);
    assert.equal(r.plaques.length,1);
    await act(async()=>settle(false));
    assert.equal(r.entranceMounts,0,"a late preference does not replay the same arrival");
    await r.nextTimer();
    assert.equal(r.button,undefined);
  } finally {await r.unmount();}
});

test("Only the foreground stage plays, and stale callbacks cannot skip a second route's arrival",async()=>{
 const r=runtime(),first={id:"visit-a",notices:[notice("a")]},second={id:"visit-b",notices:[notice("b")]};
 try {
   await r.setStages([first]);await r.resolve(0);const old=r.animation.props;
   await act(async()=>old.onStart());
   assert.equal(r.tree.root.findByType("Stage").parent.props.pointerEvents,"none");
   assert.equal(r.tree.root.findByType("Stage").parent.props.accessibilityElementsHidden,true);
   assert.equal(r.button.findByType("Text").children.join(""),"View profile");
   await r.setStages([first,second]);
   assert.equal(r.animation,undefined);
   assert.equal(r.queries.length,2);
   await r.resolve(1);
   await act(async()=>{old.onComplete();old.onStart();old.onError();});
   assert.equal(r.tree.root.findAllByType("Entrance").length,1);
   assert.equal(r.button.props.accessibilityLabel,"View Member b");
   await r.setStages([first]);
   assert.equal(r.animation,undefined);
   assert.equal(r.queries.length,2);
   assert.equal(r.timers.size,0);
 }finally{await r.unmount();}
});
test("Opening a profile clears a running or queued effect and consumes hidden joins without replay",async()=>{
 const r=runtime(),a=notice("a"),b=notice("b"),c=notice("c"),d=notice("d");
 const stage=(paused,notices)=>r.setStages([{id:"visit",paused,notices}]);
 try{
  await stage(false,[a,b]);await r.resolve(0);const stale=r.animation.props;
  await act(async()=>stale.onStart());
  await stage(true,[a,b,c]);
  assert.equal(r.animation,undefined);assert.equal(r.plaques.length,0);assert.equal(r.timers.size,0);
  await stage(false,[a,b,c]);assert.equal(r.queries.length,1);assert.equal(r.button,undefined);
  await stage(false,[a,b,c,d]);await r.resolve(1);await act(async()=>stale.onComplete());
  assert.equal(r.button.props.accessibilityLabel,"View Member d");
  assert.equal(r.tree.root.findAllByType("Entrance").length,1);
 }finally{await r.unmount();}
});

test("Reopening a visit ignores late artwork from its previously mounted stage", async () => {
  const r = runtime(), a = notice("old"), b = notice("fresh");
  const visit = notices => ({ id: "same-visit", notices });
  try {
    await r.setStages([visit([a])]);
    await r.setStages([]);
    await r.setStages([visit([a, b])]);
    assert.equal(r.queries.length, 2);
    assert.equal(r.queries[1].userId, b.user_id);
    await r.resolve(1, "blazing_motorcycle");
    await r.resolve(0, "motorcycle");
    assert.equal(r.animation.props.variant, "blazing_motorcycle");
    assert.equal(r.entranceMounts, 1);
  } finally { await r.unmount(); }
  assert.equal(r.timers.size, 0);
});

for (const style of ["ride","cinematic","banner"]) {
  test("An equipped "+style+" entrance loads one player with the right portrait, frame and interactions",async()=>{
    const r=runtime({style});
    try{
      await r.mount([notice("a")]);
      const frame=row("user-a","frame_luna_moth_motion");
      frame.cosmetics.type="frame";
      const other={...frame,user_id:"user-b",cosmetics:{...frame.cosmetics,sku:"other"}};
      await r.rows(0,[other,frame,row("user-a","entrance_blazing_motorcycle")]);
      await act(async()=>r.animation.props.onStart());
      assert.equal(r.entranceMounts,1);
      const root=r.tree.root;
      assert.equal(root.findByType("Avatar").props.uri,"portrait-user-a");
      assert.equal(root.findAllByProps({testID:"arrival-movie-window"}).length,1);
      assert.equal(root.findByType("Landscape").props.variant,"blazing_motorcycle");
      assert.equal(root.findAllByType("Surround").length,0);
      assert.equal(root.findAllByType("Matte").length,0);
      if (style==="banner") {
        const ribbon=root.findByProps({testID:"arrival-banner"}).props.style[1];
        assert.equal(ribbon.backgroundColor,"transparent");
        assert.equal(ribbon.borderWidth,0);
      }
      assert.equal(root.findByType("Frame").props.variant,"frame_luna_moth_motion");
      assert.equal(root.findAllByProps({testID:"room-banner-lane"}).length,Number(style==="banner"));
      assert.equal(root.findAllByProps({testID:"room-cinematic-surface"}).length,Number(style==="cinematic"));
      assert.equal(root.findAllByProps({testID:"arrival-travel-tag"}).length,Number(style==="ride"));
      assert.equal(root.findByType("Stage").parent.props.pointerEvents,style==="banner"?"auto":"none");
      assert.equal(r.motion.length,1);
      await act(async()=>root.findByProps({testID:"dismiss-entrance"}).props.onPress());
      assert.equal(r.animation,undefined);
      assert.equal(root.findByType("Stage").parent.props.pointerEvents,"auto");
    }finally{await r.unmount()}
  });
}
test("Malformed or failed preferences default to ride and expired decorations never appear",async()=>{
  for (const [style,rpcError] of [["invalid",null],["cinematic",{}]]) {
    const r=runtime({style,rpcError});
    try{
      await r.mount([notice("a")]);
      const expired=row("user-a","frame_luna_moth_motion");
      expired.cosmetics.type="frame";expired.expires_at=new Date(0).toISOString();
      await r.rows(0,[expired,row("user-a","entrance_motorcycle")]);
      await act(async()=>r.animation.props.onStart());
      assert.equal(r.tree.root.findAllByType("Frame").length,0);
      assert.equal(r.tree.root.findAllByProps({testID:"arrival-travel-tag"}).length,1);
    }finally{await r.unmount()}
  }
});

test("A queen joining during the king’s entrance waits for the full single-subject sequence", async t => {
  const r = runtime({ style: "cinematic" });
  t.after(() => r.unmount());
  const first = notice("one"), second = notice("two");
  await r.mount([first]);
  await r.rows(0, [row("user-one", "entrance_kings_arrival", "King’s Arrival")]);
  await act(() => r.animation.props.onStart());
  const oldComplete = r.animation.props.onComplete;
  await r.update([first, second]);
  assert.equal(r.animation.props.variant, "kings_arrival");
  assert.equal(r.tree.root.findAllByType("Landscape").length,0);
  assert.equal(r.tree.root.findAllByType("Surround").length,1);
  assert.equal(r.tree.root.findAllByType("Matte").length,1);
  assert.equal(r.queries.length, 1);
  assert.equal(r.tree.root.findAllByType("Entrance").length, 1);
  assert.equal([...r.timers.values()][0].duration, 9750);
  await r.complete();
  await r.rows(1, [row("user-two", "entrance_queens_arrival", "Queen’s Arrival")]);
  await act(() => r.animation.props.onStart());
  await act(() => oldComplete());
  assert.equal(r.animation.props.variant, "queens_arrival");
  assert.equal(r.tree.root.findAllByType("Landscape").length,0);
  assert.equal(r.tree.root.findAllByType("Surround").length,1);
  assert.equal(r.tree.root.findAllByType("Matte").length,1);
  assert.equal(r.animation.props.loop, false);
  assert.equal(r.animation.props.cinematic, true);
  assert.equal(r.plaques[0].props.accessibilityLabel, "Member two arrived · Queen’s Arrival");
  assert.equal([...r.timers.values()][0].duration, 9750);
  assert.equal(r.tree.root.findAllByType("Entrance").length, 1);
  assert.equal(r.tree.root.findAllByProps({ testID: "arrival-movie-window" }).length, 1);
  await r.setMotion(true);
  assert.equal(r.animation, undefined);
  assert.equal(r.tree.root.findByType("RoyalPoster").props.variant, "queens_arrival");
  await r.nextTimer();
  assert.equal(r.tree.root.findAllByType("RoyalPoster").length, 0);
  assert.equal(r.entranceMounts, 2);
});

test("turning off entrances keeps plain notices and never revives a pending join", async () => {
  const r = runtime();
  const batch = [notice("one"), notice("two"), notice("mod", "admin_added")];
  await r.mount(batch);
  try {
    await r.resolve(0);
    assert.ok(r.animation);
    await r.update(batch, undefined, undefined, false, false);
    assert.equal(r.animation, undefined);
    assert.match(JSON.stringify(r.tree.toJSON()), /joined the room/);
    await r.update(batch, undefined, undefined, false, true);
    await r.nextTimer();
    assert.equal(r.queries.length, 1, "the second join stays plain");
    assert.equal(r.button.props.accessibilityLabel, "View Member two");
    await r.nextTimer();
    assert.match(JSON.stringify(r.tree.toJSON()), /is now a room admin/);
    await r.nextTimer();
    await r.update([...batch, notice("third")]);
    assert.equal(r.queries.length, 2, "fresh entrances can play again");
  } finally { await r.unmount(); }
});

test("Arrival ribbons survive a missing legacy art function and yield back to the host banner", async () => {
  const r = runtime({
    idleBanner: React.createElement("HostBanner"),
    arrivalRibbon: id => id === "user-a" ? React.createElement("ArrivalRibbon") : null,
  });
  await r.mount([notice("a")]);
  try {
    await r.resolve(0,null,{message:"No room_member_art"});
    assert.equal(r.tree.root.findAllByType("ArrivalRibbon").length,1);
    assert.equal(r.tree.root.findAllByType("HostBanner").length,0);
    await act(async () => r.button.props.onPress());
    assert.deepEqual(r.selected,["user-a"]);
    await r.nextTimer();
    assert.equal(r.tree.root.findAllByType("ArrivalRibbon").length,0);
    assert.equal(r.tree.root.findAllByType("HostBanner").length,1);
    await r.update([notice("b")],undefined,undefined,true);
    assert.equal(r.tree.root.findAllByType("HostBanner").length,0);
  } finally { await r.unmount(); }
});
