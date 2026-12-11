const { test } = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  path = require("node:path"),
  ts = require("typescript");
const React = require("react"),
  { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
const { memberPermissions } = require("../src/services/roomModeration");
function component() {
  const m = { exports: {} };
  const code = ts.transpileModule(
    fs.readFileSync(
      path.join(__dirname, "../src/components/RoomMemberActions.tsx"),
      "utf8",
    ),
    {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        jsx: ts.JsxEmit.ReactJSX,
        esModuleInterop: true,
        target: ts.ScriptTarget.ES2022,
      },
    },
  ).outputText;
  new Function("module", "exports", "require", code)(m, m.exports, (id) =>
    id === "react-native"
      ? {
          ActivityIndicator: "Loading",
          Pressable: "Button",
          Text: "Text",
          View: "View",
          StyleSheet: { create: (x) => x },
        }
      : id === "lucide-react-native"
        ? new Proxy({}, { get: () => () => null })
        : id === "../services/roomModeration"
          ? require("../src/services/roomModeration")
          : require(id),
  );
  return m.exports.RoomMemberActions;
}
const MemberActions = component();
test("display permissions protect host, peer admin and platform owner", () => {
  const h = { id: "h" },
    a = { id: "a", roomRole: "cohost" },
    p = { id: "p", roomRole: "moderator" },
    m = { id: "m" },
    o = { id: "o", platformRole: "owner" };
  assert.equal(memberPermissions(h, a, "h").moderate, true);
  assert.equal(memberPermissions(a, m, "h").moderate, true);
  assert.equal(memberPermissions(a, m, "h").blockRoom, false);
  for (const target of [h, p, o, a])
    assert.equal(memberPermissions(a, target, "h").moderate, false);
  assert.equal(memberPermissions(m, h, "h").personalBlock, true);
  assert.equal(memberPermissions(m, o, "h").personalBlock, true);
  assert.equal(memberPermissions(m, {id:"s",platformRole:"super_admin"}, "h").personalBlock, true);
});
test("timer selection requires confirmation, guards repeated taps, and exposes server failures for retry", async () => {
  let tree,
    finish,
    calls = [];
  const p = {
    name: "A member",
    canModerate: true,
    canBlockRoom: false,
    forcedMuted: false,
    blocked: false,
    onModerate: (...args) => {
      calls.push(args);
      return new Promise((resolve) => (finish = resolve));
    },
    onBlock: async () => {},
    onReport() {},
    onBack() {},
  };
  const button = (name) =>
    tree.root
      .findAllByType("Button")
      .find(
        (x) =>
          x.props.accessibilityLabel === name ||
          x.findAllByType("Text").some((t) => t.children.join("") === name),
      );
  try {
    await act(() => {
      tree = create(React.createElement(MemberActions, p));
    });
    assert.equal(button("Block from room"), undefined);
    await act(() => button("Kick with timer").props.onPress());
    await act(() => button("5 minutes").props.onPress());
    assert.equal(calls.length, 0);
    const confirm = button("Confirm kick for 5 minutes");
    await act(() => {
      confirm.props.onPress();
      confirm.props.onPress();
    });
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], ["kick", 5]);
    await act(async () => {
      finish();
    });
    assert.match(JSON.stringify(tree.toJSON()), /applied/);
    await act(() =>
      tree.update(
        React.createElement(MemberActions, {
          ...p,
          onModerate: async () => {
            throw Error("This member has left the room");
          },
        }),
      ),
    );
    await act(() => button("Kick from room").props.onPress());
    await act(() => button("Confirm kick from room").props.onPress());
    assert.match(JSON.stringify(tree.toJSON()), /This member has left/);
    assert.ok(button("Confirm kick from room"));
  } finally {
    if (tree) await act(() => tree.unmount());
  }
});
