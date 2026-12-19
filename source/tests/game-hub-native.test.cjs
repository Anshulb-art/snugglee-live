const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  ts = require("typescript");
const React = require("react"),
  { create, act } = require("react-test-renderer");
const {
  initialState,
  publicState,
  applyMove,
  transition,
  projectMatch,
  seatsFor,
} = require("./game-engine-loader.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;
function runtime(options = {}) {
  const cache = new Map(),
    timers = [],
    animations = [],
    audio = {
      loop: false,
      volume: 0,
      playing: false,
      replace(source) { this.source = source; },
      play() {
        this.playing = true;
      },
      pause() {
        this.playing = false;
      },
    },
    storage = new Map(),
    listeners = {};
  const rn = {
    Animated: {
      View: "AnimatedView",
      Value: class {
        constructor(value) { this.value = value; }
        setValue(value) { this.value = value; }
        stopAnimation(callback) { callback?.(this.value); }
        interpolate(config) { return { value: this.value, ...config }; }
      },
      timing: (value, config) => ({ start: (done) => { animations.push(() => { value.setValue(config.toValue); done?.({ finished: true }); }); } }),
    },
    Easing: { out: (fn) => fn, cubic: (value) => value ** 3 },
    View: "View",
    Image: "Image",
    Text: "Text",
    Pressable: "Button",
    ScrollView: "Scroll",
    RefreshControl: "RefreshControl",
    KeyboardAvoidingView: "KeyboardAvoidingView",
    TextInput: "TextInput",
    Switch: "Switch",
    useWindowDimensions: () => ({ width: options.width || 390, height: 844 }),
    FlatList: ({
      data,
      renderItem,
      ListHeaderComponent,
      ListFooterComponent,
      ListEmptyComponent,
    }) =>
      React.createElement(
        "List",
        null,
        ListHeaderComponent,
        data.length
          ? data.map((item, index) =>
              React.createElement(
                React.Fragment,
                { key: item.key },
                renderItem({ item, index }),
              ),
            )
          : ListEmptyComponent,
        ListFooterComponent,
      ),
    Platform: { OS: "android" },
    ActivityIndicator: "Spinner",
    Modal: ({ visible, children }) => (visible ? children : null),
    StyleSheet: { create: (x) => x },
    AppState: {
      currentState: "active",
      addEventListener: (_, cb) => {
        listeners.state = cb;
        return { remove: () => delete listeners.state };
      },
    },
    Alert: {
      alert: (_, __, actions) =>
        actions?.find((x) => x.text === "Confirm")?.onPress(),
    },
  };
  const stubs = new Proxy({}, { get: (_, key) => String(key) });
  function load(file) {
    if (cache.has(file)) return cache.get(file).exports;
    const m = { exports: {} };
    cache.set(file, m);
    const req = (id) => {
      if (id.endsWith("/theme/appearance")) return require("./appearance-fixture.cjs");
      if (id === "react-native") return rn;
      if (id === "expo-linear-gradient")
        return { LinearGradient: "LinearGradient" };
      if (/\.(jpg|png)$/.test(id)) return id;
      if (id === "expo-status-bar") return { StatusBar: () => null };
      // Voice transport has its own native/token lifecycle suite. Keep this
      // board/catalogue harness focused on interaction and real game rules.
      if (id.endsWith("/GameVoiceControls")) return { GameVoiceControls: () => null };
      if (id === "@react-navigation/native")
        return {
          useFocusEffect: (fn) => React.useEffect(fn, [fn]),
          useNavigation: () => options.navigation,
        };
      if (id.endsWith("/services/roomSession") && options.roomAction)
        return { roomAction: options.roomAction };
      if (id.endsWith("/services/roomBackgrounds")) return { savedRoomScene: async () => null };
      if (id.endsWith("/services/discovery"))
        return { listLiveRooms: async () => [], roomKind: () => "" };
      if (
        /\/(BrandLogo|HomeHeroCarousel|HomeRankingStrip|RoomCoverArt|Avatar)$/.test(id)
      )
        return new Proxy({}, { get: () => () => null });
      if (id.endsWith("/LiveRoomBackdrop"))
        return { LIVE_THEMES: [], LiveRoomBackdrop: "Backdrop" };
      if (id.endsWith("/components/RoomThemePicker"))
        return { RoomThemePicker: "RoomThemePicker" };
      if (id === "react-native-svg")
        return {
          __esModule: true,
          default: "Svg",
          Circle: "Circle",
          Rect: "Rect",
          Text: "SvgText",
          Line: "Line",
          Path: "Path",
          Ellipse: "Ellipse",
          G: "G",
          Defs: "Defs",
          RadialGradient: "RadialGradient",
          Image: "SvgImage",
          ClipPath: "ClipPath",
          LinearGradient: "Gradient",
          Stop: "Stop",
          Polyline: "Polyline",
        };
      if (id === "expo-audio") return { useAudioPlayer: () => audio };
      if (id === "../cosmetics/useCosmeticPack") return { useCosmeticPack: id => ({
        uris: id ? ["file:///cache/"+id+".m4a"] : null, status: id ? "ready" : "fallback", invalidate() {},
      }) };
      if (id === "@react-native-async-storage/async-storage")
        return {
          getItem: async (k) => storage.get(k),
          setItem: async (k, v) => storage.set(k, v),
        };
      if (id === "react-native-safe-area-context")
        return { useSafeAreaInsets: () => ({ top: 24, bottom: 12 }) };
      if (id === "lucide-react-native" || id.endsWith("/VoiceIcons")) return stubs;
      if (id === "expo-crypto")
        return { randomUUID: () => crypto.randomUUID() };
      if (id.includes("services/supabase"))
        return { supabase: options.supabase };
      if (id.includes("context/AuthContext"))
        return {
          useAuth: () => ({
            session: { user: { id: options.uid || "a" } },
            wallet: { coins: 100, crystals: 10 },
            refreshAccount: async () => {},
          }),
        };
      if (id.endsWith(".m4a")) return id;
      if (id.startsWith(".")) {
        const resolved = path.resolve(path.dirname(file), id);
        for (const ext of [".ts", ".tsx"])
          if (fs.existsSync(resolved + ext)) return load(resolved + ext);
      }
      return require(id);
    };
    new Function(
      "module",
      "exports",
      "require",
      "setTimeout",
      "clearTimeout",
      "setInterval",
      "clearInterval",
      ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
          target: ts.ScriptTarget.ES2022,
        },
      }).outputText,
    )(
      m,
      m.exports,
      req,
      (fn) => {
        timers.push(fn);
        return timers.length;
      },
      () => {},
      () => 1,
      () => {},
    );
    return m.exports;
  }
  return {
    load,
    board: () =>
      load(path.resolve(__dirname, "../src/gaming/GameBoard.tsx")).GameBoard,
    hub: () =>
      load(path.resolve(__dirname, "../src/gaming/BoardGameHub.tsx"))
        .BoardGameHub,
    audio,
    storage,
    listeners,
    timers,
    animations,
  };
}
function fixture(key, state = initialState(key)) {
  return {
    id: "m",
    version: 1,
    game_key: key,
    status: "running",
    players: [
      { id: "a", name: "Alice" },
      { id: "b", name: "Bob" },
      { id: "c", name: "Cara" },
      { id: "d", name: "Dan" },
    ].slice(0, seatsFor(key)),
    state: publicState(key, state, state.turn, true),
  };
}
test("Native Chess board submits selected legal destination and blocks spectators", async () => {
  const Board = runtime().board(),
    moves = [];
  let tree;
  try {
    await act(() => {
      tree = create(
        React.createElement(Board, {
          table: fixture("chess"),
          uid: "a",
          busy: false,
          onMove: (m) => moves.push(m),
        }),
      );
    });
    const square = (name) =>
      tree.root
        .findAllByType("Button")
        .find((x) => x.props.accessibilityLabel?.startsWith(name + " "));
    await act(() => square("e2").props.onPress());
    await act(() => square("e4").props.onPress());
    assert.deepEqual(moves[0], { from: "e2", to: "e4", promotion: undefined });
    await act(() =>
      tree.update(
        React.createElement(Board, {
          table: fixture("chess"),
          uid: "observer",
          busy: false,
          onMove: (m) => moves.push(m),
        }),
      ),
    );
    assert.equal(square("e2").props.disabled, true);
  } finally {
    if (tree) await act(() => tree.unmount());
  }
});
for (const [key, cell, label] of [
  ["connect4", 2, "Column 3"],
  ["reversi", 19, "Square 20"],
  ["tictactoe", 0, "Square 1"],
  ["dots", 0, "Horizontal edge 1"],
])
  test(`Native ${key} board emits a valid playable move`, async () => {
    const Board = runtime().board(),
      moves = [];
    let tree;
    try {
      await act(() => {
        tree = create(
          React.createElement(Board, {
            table: fixture(key),
            uid: "a",
            busy: false,
            onMove: (m) => moves.push(m),
          }),
        );
      });
      const button = tree.root
        .findAllByType("Button")
        .find((x) => x.props.accessibilityLabel?.startsWith(label));
      assert.equal(button.props.disabled, false);
      await act(() => button.props.onPress());
      assert.deepEqual(moves[0], { cell });
      assert.doesNotThrow(() => applyMove(key, initialState(key), 0, moves[0]));
    } finally {
      if (tree) await act(() => tree.unmount());
    }
  });
test("Native Jackaroo hand selects a real server-provided launch move", async () => {
  const Board = runtime().board(),
    moves = [],
    state = initialState("jackaroo");
  state.hands[0] = [0];
  state.turn = 0;
  let tree;
  try {
    await act(() => {
      tree = create(
        React.createElement(Board, {
          table: fixture("jackaroo", state),
          uid: "a",
          busy: false,
          onMove: (m) => moves.push(m),
        }),
      );
    });
    const card = tree.root
      .findAllByType("Button")
      .find((x) => x.props.accessibilityLabel === "Card A♠");
    await act(() => card.props.onPress());
    const launch = tree.root
      .findAllByType("Button")
      .find((x) =>
        x
          .findAllByType("Text")
          .some((t) => t.props.children?.includes?.("Launch marble 1")),
      );
    assert.ok(launch);
    await act(() => launch.props.onPress());
    assert.equal(applyMove("jackaroo", state, 0, moves[0]).marbles[0], 0);
  } finally {
    if (tree) await act(() => tree.unmount());
  }
});
test("Music is opt-in, persisted, quiet, and pauses when backgrounded or game closes", async () => {
  const h = runtime(),
    { useGameMusic } = h.load(
      path.resolve(__dirname, "../src/gaming/useGameMusic.ts"),
    );
  let music, tree;
  function Probe({ active }) {
    music = useGameMusic("chess", active);
    return null;
  }
  try {
    await act(async () => {
      tree = create(React.createElement(Probe, { active: true }));
    });
    assert.equal(h.audio.playing, false);
    await act(() => music.toggle());
    assert.equal(h.audio.playing, true);
    assert.equal(h.audio.volume, 0.12);
    assert.equal(h.storage.get("snugglee.gameMusic.v2.chess"), "on");
    await act(() => h.listeners.state("background"));
    assert.equal(h.audio.playing, false);
    await act(() => h.listeners.state("active"));
    assert.equal(h.audio.playing, true);
    await act(() => tree.update(React.createElement(Probe, { active: false })));
    assert.equal(h.audio.playing, false);
  } finally {
    if (tree) await act(() => tree.unmount());
  }
});
test("Two mounted room hubs create, join, start and execute a legal Chess move", async () => {
  let match = null;
  const settings = { paid_enabled: false, coin_entry: 10, crystal_entry: 1 },
    seen = new Set();
  const api = (uid) => ({
    functions: {
      invoke: async (_, req) => {
        const cmd = req.body;
        if (cmd.action !== "get" && !seen.has(cmd.requestId)) {
          const old = match;
          match = transition(
            match,
            { id: uid, name: uid === "a" ? "Alice" : "Bob" },
            uid === "a",
            "r",
            cmd,
            settings,
          );
          match.version = old && cmd.action !== "create" ? old.version + 1 : 1;
          match.updated_at = new Date().toISOString();
          seen.add(cmd.requestId);
        }
        return {
          data: {
            match: projectMatch(match, uid),
            settings,
            canHost: uid === "a",
          },
          error: null,
        };
      },
    },
  });
  const a = runtime({ uid: "a", supabase: api("a") }),
    b = runtime({ uid: "b", supabase: api("b") }),
    A = a.hub(),
    B = b.hub();
  let ta, tb;
  const label = (tree, text) =>
    tree.root
      .findAllByType("Button")
      .find((x) =>
        x.findAllByType("Text").some((t) => t.props.children === text),
      );
  try {
    await act(async () => {
      ta = create(
        React.createElement(A, {
          roomId: "r",
          visible: true,
          onClose() {},
          onParty() {},
        }),
      );
      tb = create(
        React.createElement(B, {
          roomId: "r",
          visible: true,
          onClose() {},
          onParty() {},
        }),
      );
    });
    await act(() =>
      ta.root
        .findAllByType("TextInput")
        .find((x) => x.props.accessibilityLabel === "Search games")
        .props.onChangeText("Chess"),
    );
    await act(async () => label(ta, "Open table").props.onPress());
    assert.equal(match.game_key, "chess");
    await act(async () => b.timers.shift()());
    await act(async () => label(tb, "Join · Free").props.onPress());
    assert.equal(match.players.length, 2);
    await act(async () => a.timers.shift()());
    await act(async () => label(ta, "Start match").props.onPress());
    assert.equal(match.status, "running");
    const square = (name) =>
      ta.root
        .findAllByType("Button")
        .find((x) => x.props.accessibilityLabel?.startsWith(name + " "));
    await act(() => square("e2").props.onPress());
    await act(async () => square("e4").props.onPress());
    assert.deepEqual(match.state.moves, ["e4"]);
    await act(async () => b.timers.shift()());
    assert.match(JSON.stringify(tb.toJSON()), /YOUR TURN/);
  } finally {
    if (ta) await act(() => ta.unmount());
    if (tb) await act(() => tb.unmount());
  }
});

test("Home Games is separate from room filters and opens the selected playable game", async () => {
  const calls = [],
    navigation = { navigate: (...args) => calls.push(args), goBack() {} };
  const db = {
    from: () => ({
      select() {
        return this;
      },
      eq() {
        return this;
      },
      order() {
        return this;
      },
      limit: async () => ({ data: [], error: null }),
    }),
  };
  const r = runtime({ navigation, supabase: db });
  const Home = r.load(
    path.resolve(__dirname, "../src/screens/HomeScreen.tsx"),
  ).HomeScreen;
  let tree;
  try {
    await act(async () => {
      tree = create(React.createElement(Home));
    });
    const click = async (label) => {
      const button = tree.root
        .findAllByType("Button")
        .find((b) => b.props.accessibilityLabel === label);
      assert.ok(button, label);
      await act(async () => button.props.onPress());
    };
    await click("Play Chess");
    assert.deepEqual(calls.pop(), ["Games", { game: "chess" }]);
    await click("Browse all 25 games");
    assert.equal(tree.root.findByType("List").props.children[1].length, 25);
    const tab = tree.root
      .findAllByType("Button")
      .find((b) => b.props.accessibilityLabel === "Games on Home");
    assert.equal(tab.props.accessibilityState.selected, true);
    await click("Rooms on Home");
    assert.equal(tree.root.findAllByType("List").length, 0);
    await click("Games on Home");
    assert.equal(tree.root.findAllByType("List").length, 1);
  } finally {
    if (tree) await act(() => tree.unmount());
  }
});

test("Game centre filters, clears empty searches, opens wallets and preserves the game for friends", async () => {
  const calls = [], requests = [];
  const navigation = { navigate: (...args) => calls.push(args), goBack() {} };
  const db = {
    from() { throw Error("Browsing games must not query voice rooms"); },
    functions: { invoke: async (_, { body }) => {
      requests.push(body);
      return { data: { queue: null, match: null, settings: { paid_enabled: true, coin_entry: 15, crystal_entry: 2 } }, error: null };
    } },
  };
  const r = runtime({ supabase: db });
  const Lounge = r.load(path.resolve(__dirname, "../src/gaming/GamingLounge.tsx")).GamingLounge;
  let tree;
  const click = async (label) => {
    const button = tree.root.findAllByType("Button").find(b => b.props.accessibilityLabel === label || b.findAllByType("Text").some(t => t.props.children === label));
    assert.ok(button, label);
    await act(async () => button.props.onPress());
  };
  try {
    await act(async () => { tree = create(React.createElement(Lounge, { navigation, embedded: true })); });
    await click("Cards games");
    assert.equal(tree.root.findByType("List").props.children[1].length, 4);
    await click("Games for 4 players");
    assert.equal(tree.root.findByType("List").props.children[1].length, 2);
    assert.deepEqual(tree.root.findByType("List").props.children[1].map(node=>node.key),["hearts","spades"]);
    await click("Games for 2 players");
    assert.equal(tree.root.findByType("List").props.children[1].length, 2);
    assert.deepEqual(requests, [], "filtering by player count must not begin matchmaking");
    await act(() => tree.root.findByType("TextInput").props.onChangeText("zzzz"));
    assert.match(JSON.stringify(tree.toJSON()), /No games found/);
    await click("Reset game filters");
    assert.equal(tree.root.findByType("List").props.children[1].length, 25);
    await click("Open Coin wallet");
    await click("Open Crystal wallet");
    assert.deepEqual(calls.splice(0), [["Wallet"], ["Wallet"]]);
    await click("Play Carrom");
    assert.match(JSON.stringify(tree.toJSON()), /Choose your table/);
    assert.equal(tree.root.findAllByType("Button").filter(b => b.props.accessibilityRole === "radio").length, 3);
    assert.equal(requests[0].action, "matchmake");
    assert.equal(requests[0].operation, "status");
    assert.equal(r.storage.has("snugglee.games.recent.v1.a"), false, "Merely viewing a game must not mark it played");
    await click("Create a voice room with friends");
    assert.deepEqual(calls, [["CreateRoom", { game: "carrom" }]]);
    assert.deepEqual(JSON.parse(r.storage.get("snugglee.games.recent.v1.a")), ["carrom"]);
  } finally { if (tree) await act(() => tree.unmount()); }
});

test("Game lobby status errors can be retried without querying or navigating to voice rooms", async () => {
  let fail = true, roomQueries = 0;
  const calls = [], requests = [];
  const db = {
    from() { roomQueries++; throw Error("Games do not require room lookup"); },
    functions: { invoke: async (_, { body }) => {
      requests.push(body);
      return fail ? { data: null, error: { message: "Game service is temporarily unavailable" } }
        : { data: { queue: null, match: null, settings: { paid_enabled: false, coin_entry: 10, crystal_entry: 1 } }, error: null };
    } },
  };
  const Lounge = runtime({ supabase: db }).load(path.resolve(__dirname, "../src/gaming/GamingLounge.tsx")).GamingLounge;
  let tree;
  const click = async (label) => {
    const button = tree.root.findAllByType("Button").find(b => b.props.accessibilityLabel === label || b.findAllByType("Text").some(t => t.props.children === label));
    assert.ok(button, label);
    await act(async () => button.props.onPress());
  };
  try {
    await act(async () => { tree = create(React.createElement(Lounge, { navigation: { navigate: (...args) => calls.push(args), goBack() {} }, route: { params: { game: "chess" } } })); });
    assert.match(JSON.stringify(tree.toJSON()), /Game service is temporarily unavailable/);
    assert.equal(tree.root.findAllByType("Button").find(b => b.props.accessibilityLabel === "Find a random match").props.disabled, true);
    fail = false;
    await click("Retry");
    assert.doesNotMatch(JSON.stringify(tree.toJSON()), /Game service is temporarily unavailable/);
    assert.equal(tree.root.findAllByType("Button").find(b => b.props.accessibilityLabel === "Find a random match").props.disabled, false);
    await click("Close game lobby");
    assert.equal(tree.root.findAllByType("Button").some(b => b.props.accessibilityLabel === "Find a random match"), false);
    assert.equal(requests.length, 2);
    assert.equal(roomQueries, 0);
    assert.deepEqual(calls, []);
  } finally { if (tree) await act(() => tree.unmount()); }
});

test("Creating a game room opens its board and prevents repeated submit while pending", async () => {
  const calls = [],
    requests = [];
  let finish;
  const Screen = runtime({
    roomAction: (...a) => {
      requests.push(a);
      return new Promise((resolve) => (finish = resolve));
    },
  }).load(
    path.resolve(__dirname, "../src/screens/CreateRoomScreen.tsx"),
  ).CreateRoomScreen;
  let tree;
  try {
    await act(() => {
      tree = create(
        React.createElement(Screen, {
          route: { params: { game: "jackaroo" } },
          navigation: { goBack() {}, replace: (...a) => calls.push(a) },
        }),
      );
    });
    const button = () =>
      tree.root
        .findAllByType("Button")
        .find((b) => b.props.accessibilityLabel === "Create and enter room");
    let pending;
    await act(() => {
      const submit = button().props.onPress;
      pending = submit();
      void submit();
    });
    assert.equal(requests.length, 1);
    assert.equal(button().props.disabled, true);
    assert.equal(requests[0][2].games, true);
    assert.equal(requests[0][2].name, "Jackaroo room");
    await act(async () => {
      finish({ roomId: "new-room" });
      await pending;
    });
    assert.deepEqual(calls, [
      ["Room", { roomId: "new-room", resetBackground: true, game: "jackaroo" }],
    ]);
  } finally {
    if (tree) await act(() => tree.unmount());
  }
});

test("Game catalogue passes the selected game and free mode into random matchmaking", async () => {
  const calls = [], requests = [];
  const navigation = { navigate: (...args) => calls.push(args), goBack() {} };
  const settings = { paid_enabled: true, coin_entry: 10, crystal_entry: 1 };
  const db = {
    from() { throw Error("Random matchmaking must not ask users to choose a voice room"); },
    functions: { invoke: async (_, { body }) => {
      requests.push(body);
      return { error: null, data: { settings, match: null, queue: body.operation === "join" ? {
        ticketId: "real-queue-ticket", status: "waiting", game: body.game,
        currency: body.currency, price: body.price, playersFound: 1, playersNeeded: 2,
        expiresAt: new Date(Date.now() + 60000).toISOString(),
      } : null } };
    } },
  };
  const Lounge = runtime({ supabase: db }).load(path.resolve(__dirname, "../src/gaming/GamingLounge.tsx")).GamingLounge;
  let tree;
  const click = async (label) => {
    const button = tree.root.findAllByType("Button").find(b => b.props.accessibilityLabel === label);
    assert.ok(button, label);
    assert.notEqual(button.props.disabled, true);
    await act(async () => button.props.onPress());
  };
  try {
    await act(async () => { tree = create(React.createElement(Lounge, { navigation })); });
    await click("Play Carrom");
    await click("Find a random match");
    const join = requests.find(request => request.operation === "join");
    assert.equal(join.action, "matchmake");
    assert.equal(join.game, "carrom");
    assert.equal(join.currency, "free");
    assert.equal(join.price, 0);
    assert.ok(join.requestId);
    assert.match(JSON.stringify(tree.toJSON()), /Finding your table/);
    assert.match(JSON.stringify(tree.toJSON()), /1.*of.*2.*players ready/);
    assert.deepEqual(calls, []);
  } finally { if (tree) await act(() => tree.unmount()); }
});

for (const key of [
  "carrom",
  "draw",
  "spy",
  "ludo",
  "snakes",
  "dominoes",
  "checkers",
  "mancala",
  "memory",
  "seabattle",
  "crazy8",
  "hearts",
  "spades",
  "dice",
  "fruit",
  "greedy",
  "roulette",
  "mines",
])
  test(`Native ${key}: controls submit an accepted authoritative move`, async () => {
    const Board = runtime().board(),
      state = initialState(key),
      moves = [],
      actor = state.turn,
      uid = ["a", "b", "c", "d"][actor];
    if (key === "spy") state.extra.deadline = Date.now() + 140000;
    const table = fixture(key, state);
    let tree;
    try {
      await act(() => {
        tree = create(
          React.createElement(Board, {
            table,
            uid,
            busy: false,
            onMove: (m) => moves.push(m),
          }),
        );
      });
      const buttons = () => tree.root.findAllByType("Button");
      const click = async (label) => {
        const button = buttons().find(
          (b) => b.props.accessibilityLabel === label && !b.props.disabled,
        );
        assert.ok(button, `${key}: missing active ${label}`);
        await act(() => button.props.onPress());
      };
      const firstLegal = () =>
        buttons().find(
          (b) =>
            !b.props.disabled &&
            b.props.accessibilityLabel?.startsWith("Play "),
        );
      if (key === "carrom") await click("Shoot striker");
      else if (key === "draw") {
        const canvas = tree.root
          .findAllByType("View")
          .find((v) => v.props.onResponderGrant);
        await act(() =>
          canvas.props.onResponderGrant({
            nativeEvent: { locationX: 10, locationY: 10 },
          }),
        );
        await act(() =>
          canvas.props.onResponderMove({
            nativeEvent: { locationX: 30, locationY: 40 },
          }),
        );
        await act(() => canvas.props.onResponderRelease());
      } else if (key === "spy") await click("Vote Bob");
      else if (["ludo", "snakes", "dice"].includes(key))
        await click("Roll dice");
      else if (key === "dominoes") await click("Left");
      else if (key === "mancala") await click("Pit 3, 4 stones");
      else if (["crazy8", "hearts"].includes(key)) {
        const button = firstLegal();
        if (button) await act(() => button.props.onPress());
        else if (key === "crazy8") await click("Draw one · end turn");
        else assert.fail("Hearts must have a legal opening card");
      } else if (key === "spades") await click("3");
      else if (key === "checkers") {
        const m = table.state.legal[0];
        for (const cell of [m.from, m.to]) {
          const button = buttons().find((b) =>
            b.props.accessibilityLabel?.startsWith(
              `Checkers square ${Number(cell) + 1}`,
            ),
          );
          await act(() => button.props.onPress());
        }
      } else if (key === "fruit") {
        const m = table.state.legal[0];
        for (const cell of [m.cell, m.target])
          await click(
            `Fruit ${state.board[cell] + 1} row ${Math.floor(cell / 6) + 1} column ${(cell % 6) + 1}`,
          );
      } else if (key === "memory") await click("Memory card 1, face down");
      else if (key === "mines") await click("Mine square 1, hidden");
      else if (key === "greedy") await click("Spin wheel");
      else if (key === "roulette") await click("Lock prediction");
      else if (key === "seabattle") {
        for (const n of [1, 3, 5, 7]) await click(`Place ship A${n}`);
        await click("Lock fleet");
      }
      assert.equal(moves.length, 1);
      assert.doesNotThrow(() => applyMove(key, state, actor, moves[0]));
      await act(() =>
        tree.update(
          React.createElement(Board, {
            table: { ...table, state: publicState(key, state, -1, true) },
            uid: "spectator",
            busy: false,
            onMove: (m) => moves.push(m),
          }),
        ),
      );
      assert.equal(moves.length, 1);
    } finally {
      if (tree) await act(() => tree.unmount());
    }
  });


test("Drawing keeps the end of a long gesture and waits for the authoritative stroke", async () => {
  const h = runtime(), Board = h.board(), moves = [], state = initialState("draw"), table = fixture("draw", state);
  table.state = publicState("draw", state, 0, true);
  let tree;
  const props = { table, uid: "a", busy: false, onMove: (move) => moves.push(move) };
  try {
    await act(() => { tree = create(React.createElement(Board, props)); });
    const canvas = () => tree.root.findAllByType("View").find((node) => node.props.accessibilityLabel === "Drawing canvas");
    const event = (x, y) => ({ nativeEvent: { locationX: x, locationY: y } });
    await act(() => canvas().props.onLayout({ nativeEvent: { layout: { width: 320 } } }));
    await act(() => canvas().props.onResponderGrant(event(16, 16)));
    for (let i = 1; i <= 180; i++) await act(() => canvas().props.onResponderMove(event(16 + i * 1.6, 16 + i * 1.6)));
    await act(() => canvas().props.onResponderRelease());
    assert.equal(moves.length, 1);
    assert.equal(moves[0].action, "stroke");
    assert.ok(moves[0].points.length <= 64);
    assert.deepEqual(moves[0].points[0], [50, 50]);
    assert.deepEqual(moves[0].points.at(-1), [950, 950]);
    assert.match(JSON.stringify(tree.toJSON()), /Saving stroke/);
    assert.equal(canvas().props.onStartShouldSetResponder(), false);
    const next = applyMove("draw", state, 0, moves[0]);
    await act(() => tree.update(React.createElement(Board, { ...props, table: { ...table, version: 2, state: publicState("draw", next, 0, true) } })));
    assert.doesNotMatch(JSON.stringify(tree.toJSON()), /Saving stroke/);
    assert.equal(canvas().props.onStartShouldSetResponder(), true);
    assert.equal(tree.root.findAllByType("Polyline")[0].props.points.split(" ").length, moves[0].points.length);
  } finally { if (tree) await act(() => tree.unmount()); }
});

test("Ludo offers board taps only for legal tokens and submits the authoritative move", async () => {
  const Board = runtime().board(), moves = [];
  const state = applyMove("ludo", initialState("ludo"), 0, { action: "roll" }, () => .99);
  let tree;
  try {
    await act(() => { tree = create(React.createElement(Board, { table: fixture("ludo", state), uid: "a", busy: false, onMove: (m) => moves.push(m) })); });
    const tokens = tree.root.findAllByType("Button").filter((b) => /^Move token .* on board$/.test(b.props.accessibilityLabel || ""));
    assert.equal(tokens.length, 4);
    await act(() => tokens[0].props.onPress());
    assert.equal(applyMove("ludo", state, 0, moves[0]).extra.positions[0], 0);
    await act(() => tree.update(React.createElement(Board, { table: fixture("ludo", state), uid: "observer", busy: false, onMove: () => {} })));
    assert.equal(tree.root.findAllByType("Button").filter((b) => /^Move token .* on board$/.test(b.props.accessibilityLabel || "")).length, 0);
  } finally { if (tree) await act(() => tree.unmount()); }
});

test("Wheel animates only a new server shot and lands before re-enabling spin", async () => {
  const h = runtime(), Board = h.board(), state = initialState("greedy"), table = fixture("greedy", state);
  let tree;
  const props = { table, uid: "a", busy: false, onMove() {} };
  try {
    await act(() => { tree = create(React.createElement(Board, props)); });
    assert.equal(h.animations.length, 0);
    const next = applyMove("greedy", state, 0, { action: "spin" }, () => .2);
    await act(() => tree.update(React.createElement(Board, { ...props, table: { ...table, version: 2, state: publicState("greedy", next, 0, true) } })));
    assert.equal(h.animations.length, 1);
    let spin = tree.root.findAllByType("Button").find((b) => b.props.accessibilityLabel === "Spinning…");
    assert.equal(spin.props.disabled, true);
    await act(() => h.animations.shift()());
    spin = tree.root.findAllByType("Button").find((b) => b.props.accessibilityLabel === "Spin wheel");
    assert.equal(spin.props.disabled, false);
    assert.ok(tree.root.findAllByType("SvgText").some((text) => text.props.children === 10));
  } finally { if (tree) await act(() => tree.unmount()); }
});

test("Carrom sliders and baseline drag submit legal bounded shot controls", async () => {
  const Board = runtime().board(), state = initialState("carrom"), moves = [];
  let tree;
  try {
    await act(() => { tree = create(React.createElement(Board, { table: fixture("carrom", state), uid: "a", busy: false, onMove: (m) => moves.push(m) })); });
    const controls = tree.root.findAllByType("View").filter((v) => v.props.accessibilityRole === "adjustable");
    assert.equal(controls.length, 3);
    await act(() => controls[2].props.onResponderGrant({ nativeEvent: { locationX: 9999 } }));
    const shoot = tree.root.findAllByType("Button").find((b) => b.props.accessibilityLabel === "Shoot striker");
    await act(() => shoot.props.onPress());
    assert.equal(moves[0].power, 1);
    assert.ok(moves[0].position >= 220 && moves[0].position <= 780);
    assert.doesNotThrow(() => applyMove("carrom", state, 0, moves[0]));
  } finally { if (tree) await act(() => tree.unmount()); }
});

test("Every catalogue game mounts inside the live match hub with its own board, rules and table chat", async () => {
  let match;
  const h = runtime({
    width: 320,
    supabase: { functions: { invoke: async (_, { body }) => {
      assert.equal(body.action, "get");
      assert.equal(body.matchId, match.id);
      return { data: { match, settings: { paid_enabled: false, coin_entry: 10, crystal_entry: 1 } } };
    } } },
  });
  const Hub = h.hub();
  const { games } = h.load(path.resolve(__dirname, "../src/gaming/catalog.ts"));
  const { ScoreRow } = h.load(path.resolve(__dirname, "../src/gaming/BoardPrimitives.tsx"));
  const { MatchHeader } = h.load(path.resolve(__dirname, "../src/gaming/MatchHeader.tsx"));
  assert.equal(games.length, 25);
  let tree;
  try {
    for (const { key } of games) {
      const state = initialState(key);
      match = {
        ...fixture(key, state), state: publicState(key, state, 0, true),
        id: key, host_id: "a", currency: "free", price: 0,
        turnDeadline: new Date(Date.now() + 65000).toISOString(),
      };
      const child = React.createElement(Hub, { matchId: key, visible: true, onClose() {}, onParty() {} });
      await act(async () => { if (tree) tree.update(child); else tree = create(child); });
      const root = tree.root;
      assert.equal(root.findByType(MatchHeader).props.table.game_key, key);
      assert.equal(root.findAllByType(ScoreRow).length, 0, key + " should not duplicate player rows");
      for (const accessibilityLabel of ["Show game rules", "Table conversation", "Message your game table"]) {
        assert.ok(root.findByProps({ accessibilityLabel }), key);
      }
      assert.equal(root.findAllByType("View").filter(v => v.props.accessibilityLabel?.endsWith("on the table clock")).length, 1, key);
      assert.ok(root.findAllByType("Button").length >= 5, key);
    }
  } finally { if (tree) await act(() => tree.unmount()); }
});

test("Simultaneous actions show each player's locked state without disclosing their selection", () => {
  const { matchPrompt } = runtime().load(path.resolve(__dirname, "../src/gaming/MatchHeader.tsx"));
  const table = fixture("roulette");
  assert.equal(matchPrompt(table, 0), "LOCK YOUR PREDICTION");
  const locked = applyMove("roulette", initialState("roulette"), 0, { choice: 13 });
  table.state = publicState("roulette", locked, 0, true);
  assert.equal(matchPrompt(table, 0), "PREDICTION LOCKED");
  table.state = publicState("roulette", locked, 1, true);
  assert.equal(matchPrompt(table, 1), "LOCK YOUR PREDICTION");
  assert.equal(matchPrompt(table, -1), "SPECTATING");
  const spy = fixture("spy");
  spy.state.extra.myVote = 0;
  assert.equal(matchPrompt(spy, 1), "VOTE LOCKED");
  const sea = fixture("seabattle");
  sea.state.extra.counters[0] = 1;
  assert.equal(matchPrompt(sea, 0), "FLEET LOCKED");
  assert.equal(matchPrompt(sea, 1), "PLACE YOUR FLEET");
});

test("Four in a Row blocks a full column while keeping a legal landing in each other column", async () => {
  const Board = runtime().board(), moves = [];
  let state = initialState("connect4"), tree;
  for (let i=0; i<6; i++) state=applyMove("connect4",state,state.turn,{cell:3});
  try {
    await act(() => { tree=create(React.createElement(Board,{
      uid:"a",busy:false,table:fixture("connect4",state),onMove:m=>moves.push(m),
    })); });
    const cells = tree.root.findAllByType("Button");
    const full = cells.filter(c=>c.props.accessibilityLabel.startsWith("Column 4 "));
    assert.equal(full.length,6);
    assert.ok(full.every(c=>c.props.disabled));
    assert.equal(cells.filter(c=>c.props.accessibilityHint).length,6);
    await act(() => full[0].props.onPress());
    assert.deepEqual(moves,[]);
    await act(() => cells[0].props.onPress());
    assert.deepEqual(moves,[{cell:0}]);
    assert.doesNotThrow(()=>applyMove("connect4",state,state.turn,moves[0]));
  } finally { if (tree) await act(() => tree.unmount()); }
});

test("A late failure from a previous table cannot attach a retry to the new table", async () => {
  let tree, rejectOld;
  const h = runtime({supabase:{functions:{invoke:async (_, {body})=>{
    if(body.action==="move") return new Promise((_,reject)=>{rejectOld=reject;});
    return {data:{match:{...fixture("chess"),id:body.matchId,currency:"free",price:0,turnDeadline:new Date(Date.now()+65000).toISOString()},settings:{paid_enabled:false}}};
  }}}});
  const Hub=h.hub();
  const render=matchId=>React.createElement(Hub,{visible:true,matchId,onClose(){},onParty(){}});
  try {
    await act(async()=>{tree=create(render("first"));});
    const square=name=>tree.root.findAllByType("Button").find(n=>n.props.accessibilityLabel?.startsWith(name+" "));
    assert.ok(square("e4").props.disabled);
    await act(()=>square("e2").props.onPress());
    assert.equal(square("e4").props.disabled,false);
    await act(()=>square("e4").props.onPress());
    assert.ok(rejectOld);
    await act(async()=>tree.update(render("second")));
    await act(async()=>rejectOld(Error("Late move failed")));
    assert.doesNotMatch(JSON.stringify(tree.toJSON()),/Late move failed|Retry same request/);
    assert.equal(square("e2").props.disabled,false);
    assert.equal(square("e4").props.disabled,true);
  } finally { if(tree) await act(()=>tree.unmount()); }
});
