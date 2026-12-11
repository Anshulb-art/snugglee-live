const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), vm = require('node:vm'), ts = require('typescript');
const crypto = require('node:crypto');

function harness(options = {}) {
  const calls = [], authMetadata = options.existingMetadata ?? {};
  const apple = {
    isAvailableAsync: async () => {
      calls.push(['available']);
      if (options.availabilityError) throw new Error('Unavailable native module');
      return options.available !== false;
    },
    AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
    signInAsync: async payload => {
      calls.push(['native', payload]);
      if (options.nativeError) throw options.nativeError;
      return {
        identityToken: options.missingToken ? null : 'signed-apple-token',
        state: options.wrongState ? 'another-attempt' : payload.state,
        email: options.email ?? null,
        fullName: options.fullName ?? null,
      };
    },
    formatFullName: name => [name.givenName, name.familyName].filter(Boolean).join(' '),
  };
  const modules = {
    'react-native': { Platform: { OS: options.platform ?? 'ios' } },
    'expo-apple-authentication': apple,
    'expo-crypto': {
      getRandomBytesAsync: async size => {
        calls.push(['random', size]);
        if (options.cryptoError) throw new Error('Secure RNG unavailable');
        return crypto.randomBytes(size);
      },
      CryptoDigestAlgorithm: { SHA256: 'SHA-256' }, CryptoEncoding: { HEX: 'hex' },
      digestStringAsync: async (algorithm, input, encoding) => {
        assert.equal(algorithm, 'SHA-256'); assert.equal(encoding.encoding, 'hex');
        return crypto.createHash('sha256').update(input).digest('hex');
      },
    },
    './signIn': { authSettings: async () => {
      calls.push(['settings']);
      if (options.settingsError) throw new Error('HTTP error with private details');
      return { external: { apple: options.providerEnabled !== false } };
    } },
    './supabase': { supabase: { auth: {
      signInWithIdToken: async payload => {
        calls.push(['exchange', payload]);
        if (options.exchangeThrow) throw new Error('Internal token exchange details');
        const user = { id: 'verified-account', user_metadata: authMetadata };
        return { data: { user, session: options.noSession ? null : { user } }, error: options.backendError ? { message: 'Private backend details' } : null };
      },
      updateUser: async payload => {
        calls.push(['metadata', payload]);
        if (options.metadataError) throw new Error('Network unavailable');
        return { data: {}, error: null };
      },
    } } },
  };
  const exports = {};
  const source = ts.transpileModule(fs.readFileSync('src/services/appleSignIn.ts', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(source, { exports, require: id => {
    assert.ok(id in modules, `Unexpected dependency: ${id}`); return modules[id];
  } });
  return { api: exports, calls, of: name => calls.filter(([kind]) => kind === name) };
}

test('native Apple uses independent cryptographic state and SHA-256 nonce and a real server token exchange', async () => {
  const h = harness();
  assert.equal(await h.api.signInWithApple(), true);
  const request = h.of('native')[0][1], exchange = h.of('exchange')[0][1];
  assert.equal(exchange.provider, 'apple'); assert.equal(exchange.token, 'signed-apple-token');
  assert.match(exchange.nonce, /^[a-f0-9]{64}$/);
  assert.match(request.state, /^[a-f0-9]{64}$/);
  assert.notEqual(request.state, exchange.nonce);
  assert.equal(request.nonce, crypto.createHash('sha256').update(exchange.nonce).digest('hex'));
  assert.equal(h.of('random').length, 2);
  await h.api.signInWithApple();
  assert.notEqual(h.of('exchange')[1][1].nonce, exchange.nonce, 'Every attempt has a fresh nonce');
});

test('duplicate Apple sign-in requests share one native sheet and one session exchange', async () => {
  const h = harness();
  const results = await Promise.all([h.api.signInWithApple(), h.api.signInWithApple()]);
  assert.deepEqual(results, [true, true]);
  assert.equal(h.of('native').length, 1); assert.equal(h.of('exchange').length, 1);
});

test('canceling Apple does not create a session and allows another attempt', async () => {
  const h = harness({ nativeError: { code: 'ERR_REQUEST_CANCELED' } });
  assert.equal(await h.api.signInWithApple(), false);
  assert.equal(await h.api.signInWithApple(), false);
  assert.equal(h.of('native').length, 2); assert.equal(h.of('exchange').length, 0);
});

test('unsupported devices and unavailable provider never start Apple authorization', async () => {
  for (const options of [{ platform: 'android' }, { platform: 'web' }, { available: false }, { availabilityError: true }, { providerEnabled: false }, { settingsError: true }]) {
    const h = harness(options);
    await assert.rejects(h.api.signInWithApple(), /available|connect/);
    assert.equal(h.of('native').length, 0); assert.equal(h.of('exchange').length, 0);
  }
});

test('RNG failure, a missing identity token, or mismatched state cannot reach session exchange', async () => {
  for (const options of [{ cryptoError: true }, { missingToken: true }, { wrongState: true }]) {
    const h = harness(options);
    await assert.rejects(h.api.signInWithApple(), /could not/);
    assert.equal(h.of('exchange').length, 0);
  }
});

test('a rejected token or missing backend session never reports successful login or leaks details', async () => {
  for (const options of [{ backendError: true }, { noSession: true }, { exchangeThrow: true }]) {
    const h = harness(options);
    await assert.rejects(h.api.signInWithApple(), error => /sign-in/.test(error.message) && !/Private|Internal/.test(error.message));
    assert.equal(h.of('metadata').length, 0);
  }
});

test('first authorization stores optional name only in auth metadata; private relay email is not copied', async () => {
  const h = harness({ fullName: { givenName: 'Alex', familyName: 'River' }, email: 'hidden@privaterelay.appleid.com' });
  assert.equal(await h.api.signInWithApple(), true);
  const payload = h.of('metadata')[0][1];
  assert.deepEqual(JSON.parse(JSON.stringify(payload)), { data: { full_name: 'Alex River', given_name: 'Alex', family_name: 'River' } });
  assert.ok(h.calls.findIndex(([name]) => name === 'exchange') < h.calls.findIndex(([name]) => name === 'metadata'));
  assert.equal(JSON.stringify(payload).includes('privaterelay'), false);
});

test('repeat authorizations need no email/name; existing names are retained; optional metadata failure preserves the verified session', async () => {
  const repeat = harness();
  assert.equal(await repeat.api.signInWithApple(), true); assert.equal(repeat.of('metadata').length, 0);
  const existing = harness({ fullName: { givenName: 'New', familyName: 'Name' }, existingMetadata: { full_name: 'Chosen Name', given_name: 'Chosen', family_name: 'Name' } });
  assert.equal(await existing.api.signInWithApple(), true); assert.equal(existing.of('metadata').length, 0);
  const unavailable = harness({ fullName: { givenName: 'Alex' }, metadataError: true });
  assert.equal(await unavailable.api.signInWithApple(), true);
});
