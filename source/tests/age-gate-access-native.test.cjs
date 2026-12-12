const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), ts = require('typescript');
const React = require('react'), { act, create } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

const helpRoutes = [
  ['Contact support', 'Support'],
  ['Delete account', 'DeleteAccount'],
  ['Privacy policy', 'Privacy'],
  ['Terms of service', 'Terms'],
  ['Community guidelines', 'CommunityGuidelines'],
];

function screen(result = { ok: false, reason: 'underage' }) {
  const calls = [];
  let tree;
  const modules = {
    'react-native': {
      ActivityIndicator: 'Spinner', Pressable: 'Button', ScrollView: 'Scroll',
      Text: 'Text', TextInput: 'Input', View: 'View', StyleSheet: { create: styles => styles },
    },
    '../services/supabase': { supabase: { rpc: async (name, args) => {
      calls.push(['rpc', name, args]);
      return { data: result, error: null };
    } } },
    '../context/AuthContext': { useAuth: () => ({
      refreshAccount: async () => { calls.push(['refresh']); },
      signOut: async () => { calls.push(['signOut']); },
    }) },
    '../theme/tokens': { colors: {}, radius: {}, spacing: {} },
  };
  const mod = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync('src/screens/AgeGateScreen.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  new Function('module', 'exports', 'require', code)(mod, mod.exports, id => modules[id] ?? require(id));
  return {
    calls,
    get tree() { return tree; },
    async mount() {
      await act(() => { tree = create(React.createElement(mod.exports.AgeGateScreen, {
        navigation: { navigate: name => calls.push(['navigate', name]) },
      })); });
    },
    async press(label) { await act(() => tree.root.findByProps({ accessibilityLabel: label }).props.onPress()); },
    async enterDate(year) {
      await act(() => {
        for (const [label, value] of [['Day of birth', '1'], ['Month of birth', '1'], ['Year of birth', year]])
          tree.root.findByProps({ accessibilityLabel: label }).props.onChangeText(value);
      });
    },
    async dispose() { if (tree) await act(() => tree.unmount()); },
  };
}

test('age confirmation offers support, deletion and legal information without submitting or changing age', async () => {
  const r = screen();
  try {
    await r.mount();
    for (const [label] of helpRoutes) await r.press(label);
    assert.deepEqual(r.calls, helpRoutes.map(([, route]) => ['navigate', route]));
    assert.equal(r.tree.root.findAllByType('Input').length, 3);
    assert.equal(r.tree.root.findByProps({ accessibilityLabel: 'Continue' }).props.disabled, false);
  } finally { await r.dispose(); }
});

test('an underage refusal retains account-help routes and sign-out without reopening confirmation or entering the app', async () => {
  const r = screen(), year = String(new Date().getUTCFullYear() - 10);
  try {
    await r.mount(); await r.enterDate(year); await r.press('Continue');
    assert.deepEqual(r.calls, [['rpc', 'confirm_adult_age', { p_birth_date: `${year}-01-01` }]]);
    assert.equal(r.tree.root.findAllByType('Input').length, 0);
    assert.equal(r.tree.root.findAllByProps({ accessibilityLabel: 'Continue' }).length, 0);
    for (const [label] of helpRoutes) await r.press(label);
    assert.deepEqual(r.calls.slice(1), helpRoutes.map(([, route]) => ['navigate', route]));
    await r.press('Sign out');
    assert.deepEqual(r.calls.at(-1), ['signOut']);
    assert.equal(r.calls.some(([kind]) => kind === 'refresh'), false);
  } finally { await r.dispose(); }
});

test('adult confirmation still relies on the server result and account refresh, without navigating around the gate', async () => {
  const r = screen({ ok: true }), year = String(new Date().getUTCFullYear() - 25);
  try {
    await r.mount(); await r.enterDate(year); await r.press('Continue');
    assert.deepEqual(r.calls, [
      ['rpc', 'confirm_adult_age', { p_birth_date: `${year}-01-01` }], ['refresh'],
    ]);
  } finally { await r.dispose(); }
});
