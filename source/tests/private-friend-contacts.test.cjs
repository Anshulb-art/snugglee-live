const { test } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { act, create } = require("react-test-renderer");
const contacts = require("./ai-contacts-fixture.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

async function mount(t, options) {
  const { api, disk, storage } = contacts(options);
  let owner = "me",
    friend = "Mira",
    tree,
    data;
  function List() {
    data = api.useAIContacts(owner);
    return React.createElement(api.FriendContactButton, { owner, friend });
  }
  const draw = () => React.createElement(List);
  await act(async () => {
    tree = create(draw());
  });
  t.after(() => act(async () => tree.unmount()));
  const button = () => tree.root.findByType("Pressable").props;
  return {
    disk,
    storage,
    button,
    get data() {
      return data;
    },
    text: () =>
      tree.root
        .findAllByType("Text")
        .map((x) => x.children.join(" "))
        .join(" "),
    press: () => act(async () => button().onPress()),
    select: (id, name = "Mira") =>
      act(async () => {
        owner = id;
        friend = name;
        tree.update(draw());
      }),
  };
}

test("Contact add, switch and remove persist only explicit IDs and clear the last key", async (t) => {
  const ui = await mount(t);
  assert.equal(ui.disk.size, 0);
  assert.equal(ui.button().accessibilityLabel, "Add Mira as friend");
  await ui.press();
  assert.equal(ui.button().accessibilityLabel, "Remove Mira from friends");
  assert.deepEqual(ui.data.saved, ["Mira"]);
  await ui.select("me", "Arin");
  await ui.press();
  assert.deepEqual([...ui.disk.entries()], [["snugglee.ai-friends.v1.me", '["Mira","Arin"]']]);
  await ui.select("another");
  assert.deepEqual(ui.data.saved, []);
  await ui.select("me");
  assert.deepEqual(ui.data.saved, ["Mira", "Arin"]);
  await ui.press();
  assert.deepEqual([...ui.disk.values()], ['["Arin"]']);
  await ui.select("me", "Arin");
  await ui.press();
  assert.equal(ui.disk.size, 0);
});

test("An account switch cannot expose the previous account's delayed contact data", async (t) => {
  let finish;
  const late = new Promise((resolve) => {
    finish = resolve;
  });
  const ui = await mount(t, {
    storage: { getItem: (key) => (key.endsWith(".me") ? late : Promise.resolve('["Arin"]')) },
  });
  assert.equal(ui.button().disabled, true);
  await ui.select("another");
  await act(async () => finish('["Mira"]'));
  assert.deepEqual(ui.data.saved, ["Arin"]);
  assert.equal(ui.button().accessibilityLabel, "Add Mira as friend");
});

test("Stale presses and repeated taps cannot create duplicate changes or leak to another account", async (t) => {
  const ui = await mount(t);
  let finish;
  const held = new Promise((resolve) => {
    finish = resolve;
  });
  const writes = [];
  ui.storage.setItem = async (...entry) => {
    writes.push(entry);
    await held;
    ui.disk.set(...entry);
  };
  const add = ui.button().onPress;
  await act(async () => {
    void add();
    void add();
  });
  assert.ok(ui.button().disabled);
  await ui.select("another");
  await act(async () => finish());
  await act(async () => add());
  assert.deepEqual(writes, [["snugglee.ai-friends.v1.me", '["Mira"]']]);
  assert.deepEqual(ui.data.saved, []);
  await ui.select("me");
  assert.deepEqual(ui.data.saved, ["Mira"]);
});

test("Only known IDs load or save and device failures never report a successful change", async (t) => {
  const fail = async () => {
    throw Error("private diagnostic");
  };
  const ui = await mount(t, { storage: { getItem: fail } });
  assert.equal(ui.button().accessibilityLabel, "Retry loading friends");
  ui.storage.getItem = async () => '["Arin","Other","Arin",{"message":"secret"}]';
  await ui.press();
  assert.deepEqual(ui.data.saved, ["Arin"]);
  await act(async () => ui.data.setSaved("Other", true));
  assert.equal(ui.disk.size, 0);
  const write = ui.storage.setItem;
  ui.storage.setItem = fail;
  await ui.press();
  assert.deepEqual(ui.data.saved, ["Arin"]);
  assert.match(ui.text(), /Couldn’t update/);
  assert.doesNotMatch(ui.text(), /private diagnostic/);
  ui.storage.setItem = write;
  await ui.press();
  assert.deepEqual([...ui.disk.values()], ['["Mira","Arin"]']);
});
