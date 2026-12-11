const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), ts = require('typescript');
const React = require('react'), { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

function screen({ available = true, appleSignIn = async () => true } = {}) {
  const calls = { apple: 0, google: 0 };
  const modules = {
    '../components/BrandLogo': { BrandLogo: 'BrandLogo' },
    'react-native': { View: 'View', Text: 'Text', Pressable: 'Button', ScrollView: 'Scroll', ActivityIndicator: 'Spinner', Platform: { OS: available ? 'ios' : 'android' }, StyleSheet: { create: styles => styles } },
    'expo-linear-gradient': { LinearGradient: 'Gradient' },
    'expo-application': { nativeBuildVersion: 'test' },
    'expo-apple-authentication': { AppleAuthenticationButton: 'AppleButton', AppleAuthenticationButtonType: { CONTINUE: 1 }, AppleAuthenticationButtonStyle: { WHITE: 0 } },
    '../../app.json': require('../app.json'),
    'lucide-react-native': { Check: 'Check', ShieldCheck: 'Shield' },
    'react-native-safe-area-context': { useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) },
    '../services/appleSignIn': { isAppleSignInAvailable: async () => available, signInWithApple: async () => { calls.apple++; return appleSignIn(); } },
    '../services/signIn': { signInWithGoogle: async () => { calls.google++; } },
  };
  const m = { exports: {} };
  const source = ts.transpileModule(fs.readFileSync('src/screens/LoginScreen.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  new Function('module', 'exports', 'require', source)(m, m.exports, id => modules[id] ?? require(id));
  return { LoginScreen: m.exports.LoginScreen, calls };
}
const label = (tree, value) => tree.root.findByProps({ accessibilityLabel: value });

test('native Apple control respects consent and blocks both providers until the sign-in attempt finishes', async () => {
  let complete, tree;
  const h = screen({ appleSignIn: () => new Promise(resolve => complete = resolve) });
  try {
    await act(async () => { tree = create(React.createElement(h.LoginScreen, { navigation: { navigate() {} } })); });
    const apple = () => label(tree, 'Continue with Apple'), google = () => label(tree, 'Continue with Google');
    assert.equal(apple().props.accessibilityState.disabled, true);
    await act(() => apple().props.onPress()); assert.equal(h.calls.apple, 0);
    await act(() => tree.root.findByProps({ accessibilityRole: 'checkbox' }).props.onPress());
    assert.equal(apple().props.accessibilityState.disabled, false);
    await act(() => apple().props.onPress());
    assert.equal(apple().props.accessibilityState.busy, true);
    assert.equal(google().props.disabled, true);
    await act(() => { apple().props.onPress(); google().props.onPress(); });
    assert.equal(h.calls.apple, 1); assert.equal(h.calls.google, 0);
    await act(() => complete(false));
    assert.equal(apple().props.accessibilityState.busy, false);
    assert.equal(google().props.disabled, false);
    assert.equal(tree.root.findAllByProps({ accessibilityRole: 'alert' }).length, 0, 'Cancellation shows no error');
  } finally { if (tree) await act(() => tree.unmount()); }
});

test('Apple backend failures remain visible and recoverable; unsupported devices retain Google only', async () => {
  let tree;
  const h = screen({ appleSignIn: async () => { throw new Error('Apple sign-in could not be verified. Please try again.'); } });
  try {
    await act(async () => { tree = create(React.createElement(h.LoginScreen, { navigation: { navigate() {} } })); });
    await act(() => tree.root.findByProps({ accessibilityRole: 'checkbox' }).props.onPress());
    await act(() => label(tree, 'Continue with Apple').props.onPress());
    assert.match(tree.root.findByProps({ accessibilityRole: 'alert' }).props.children, /could not be verified/);
    assert.equal(label(tree, 'Continue with Google').props.disabled, false);
  } finally { if (tree) await act(() => tree.unmount()); }
  const android = screen({ available: false });
  try {
    await act(async () => { tree = create(React.createElement(android.LoginScreen, { navigation: { navigate() {} } })); });
    assert.equal(tree.root.findAllByType('AppleButton').length, 0);
    assert.ok(label(tree, 'Continue with Google'));
  } finally { if (tree) await act(() => tree.unmount()); }
});
