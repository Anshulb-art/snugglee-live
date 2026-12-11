const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), ts = require('typescript'), crypto = require('node:crypto');

function load(file, modules, globals = {}) {
  const m = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  new Function('module', 'exports', 'require', ...Object.keys(globals), code)(m, m.exports, id => {
    assert.ok(id in modules, `Unexpected dependency ${id}`); return modules[id];
  }, ...Object.values(globals));
  return m.exports;
}
const appleUser = { id: 'current-user', identities: [{ provider: 'apple', identity_data: { sub: 'linked-apple-subject' } }], app_metadata: { provider: 'apple' } };

function client(options = {}) {
  const calls = [];
  const api = load('src/services/deleteAccount.ts', {
    './supabase': { supabase: { auth: { getUser: async () => ({ data: { user: options.user ?? appleUser }, error: options.authError ? {} : null }) } } },
    './release': { edgeAction: async (name, body) => {
      calls.push(['edge', name, body]);
      if (body.action) {
        if (options.setupError) throw new Error('Apple account deletion is unavailable until server setup is complete.');
        return { ready: true, appleRequired: true };
      }
      if (options.deleteError) throw new Error('Apple access could not be revoked.');
      return { deleted: options.deleted !== false };
    } },
    './appleAccountDeletion': { authorizeAppleAccountDeletion: async subjects => {
      calls.push(['reauthorize', subjects]);
      return options.cancel ? null : { authorizationCode: 'fresh-code', nonce: 'ab'.repeat(32) };
    } },
  });
  return { api, calls };
}

test('Apple deletion preflights without DELETE, obtains a fresh code, and submits it under the original session', async () => {
  const h = client(); assert.equal(await h.api.deleteMyAccount('DELETE'), true);
  assert.deepEqual(h.calls, [
    ['edge', 'delete-account', { action: 'prepare-apple-deletion' }],
    ['reauthorize', ['linked-apple-subject']],
    ['edge', 'delete-account', { confirmation: 'DELETE', appleAuthorization: { authorizationCode: 'fresh-code', nonce: 'ab'.repeat(32) }, expectedUserId: 'current-user' }],
  ]);
});

test('unconfigured Apple deletion and cancellation never submit a deletion request', async () => {
  const unavailable = client({ setupError: true });
  await assert.rejects(unavailable.api.deleteMyAccount('DELETE'), /server setup/);
  assert.equal(unavailable.calls.length, 1);
  const canceled = client({ cancel: true });
  assert.equal(await canceled.api.deleteMyAccount('DELETE'), false);
  assert.equal(canceled.calls.filter(([kind, , body]) => kind === 'edge' && body.confirmation === 'DELETE').length, 0);
});

test('Google/phone deletion keeps the existing request shape; missing confirmation/session and unfinished deletion cannot succeed', async () => {
  for (const provider of ['google', 'phone']) {
    const h = client({ user: { ...appleUser, identities: [{ provider }], app_metadata: { provider } } });
    assert.equal(await h.api.deleteMyAccount('DELETE'), true);
    assert.deepEqual(h.calls, [['edge', 'delete-account', { confirmation: 'DELETE' }]]);
  }
  const unconfirmed = client(); await assert.rejects(unconfirmed.api.deleteMyAccount('delete'), /Type DELETE/); assert.equal(unconfirmed.calls.length, 0);
  const invalidSession = client({ authError: true }); await assert.rejects(invalidSession.api.deleteMyAccount('DELETE'), /Sign in/); assert.equal(invalidSession.calls.length, 0);
  for (const options of [{ deleted: false }, { deleteError: true }]) await assert.rejects(client(options).api.deleteMyAccount('DELETE'));
});

function native(options = {}) {
  let request;
  const api = load('src/services/appleAccountDeletion.ts', {
    './appleSignIn': { isAppleSignInAvailable: async () => options.available !== false },
    'expo-crypto': {
      getRandomBytesAsync: async n => crypto.randomBytes(n),
      digestStringAsync: async (_, value) => crypto.createHash('sha256').update(value).digest('hex'),
      CryptoDigestAlgorithm: { SHA256: 'SHA-256' }, CryptoEncoding: { HEX: 'hex' },
    },
    'expo-apple-authentication': { signInAsync: async input => {
      request = input;
      if (options.cancel) throw { code: 'ERR_REQUEST_CANCELED' };
      return { state: options.wrongState ? 'other-state' : input.state, user: options.wrongUser ? 'other-user' : 'linked-apple-subject', authorizationCode: options.noCode ? null : 'fresh-code' };
    } },
  });
  return { api, request: () => request };
}

test('native deletion requests no profile scopes and never exchanges a Supabase login token', async () => {
  const h = native(), proof = await h.api.authorizeAppleAccountDeletion(['linked-apple-subject']);
  assert.equal(proof.authorizationCode, 'fresh-code');
  assert.deepEqual(h.request().requestedScopes, []);
  assert.equal(h.request().nonce, crypto.createHash('sha256').update(proof.nonce).digest('hex'));
  assert.notEqual(h.request().state, proof.nonce);
  assert.deepEqual(Object.keys(proof).sort(), ['authorizationCode', 'nonce']);
});

test('native cancellation, wrong Apple account/state, unavailable device, and absent code cannot authorize erasure', async () => {
  assert.equal(await native({ cancel: true }).api.authorizeAppleAccountDeletion(['linked-apple-subject']), null);
  for (const options of [{ wrongUser: true }, { wrongState: true }, { noCode: true }, { available: false }])
    await assert.rejects(native(options).api.authorizeAppleAccountDeletion(['linked-apple-subject']));
});

async function server(options = {}) {
  const jose = await import('jose');
  const signing = await jose.generateKeyPair('ES256', { extractable: true });
  const appleKey = await jose.generateKeyPair('RS256', { extractable: true });
  const publicKey = await jose.exportJWK(appleKey.publicKey);
  const now = Math.floor(Date.now() / 1000), nonce = 'ab'.repeat(32), calls = [];
  const config = { APPLE_CLIENT_ID: 'com.snugglee.app', APPLE_TEAM_ID: 'TEAMID1234', APPLE_KEY_ID: 'KEYID12345', APPLE_PRIVATE_KEY: await jose.exportPKCS8(signing.privateKey) };
  if (options.missingConfig) delete config.APPLE_PRIVATE_KEY;
  const jwt = new jose.SignJWT({ nonce: options.wrongNonce ? 'wrong' : crypto.createHash('sha256').update(nonce).digest('hex') })
    .setProtectedHeader({ alg: 'RS256', kid: 'apple-public-key' })
    .setIssuer(options.wrongIssuer ? 'https://evil.test' : 'https://appleid.apple.com')
    .setAudience(options.wrongAudience ? 'other.app' : config.APPLE_CLIENT_ID)
    .setSubject(options.wrongSubject ? 'different-apple-subject' : 'linked-apple-subject')
    .setIssuedAt(options.stale ? now - 600 : now)
    .setExpirationTime(options.expired ? now - 100 : now + 300);
  let idToken = await jwt.sign(appleKey.privateKey);
  if (options.invalidSignature) {
    const otherKey = await jose.generateKeyPair('RS256'); idToken = await jwt.sign(otherKey.privateKey);
  }
  const helper = load('supabase/functions/_shared/apple-revocation.ts', {
    'npm:jose@6.2.12': { ...jose, createRemoteJWKSet: url => {
      assert.equal(url.href, 'https://appleid.apple.com/auth/keys');
      return jose.createLocalJWKSet({ keys: [{ ...publicKey, kid: 'apple-public-key', alg: 'RS256' }] });
    } },
  }, {
    Deno: { env: { get: name => config[name] } }, crypto: crypto.webcrypto,
    fetch: async (url, request) => {
      const form = Object.fromEntries(request.body.entries());
      calls.push([url.endsWith('/token') ? 'exchange' : 'revoke', form]);
      assert.equal(request.method, 'POST'); assert.equal(request.redirect, 'error');
      assert.equal(form.client_id, 'com.snugglee.app');
      const secret = await jose.jwtVerify(form.client_secret, signing.publicKey, { issuer: config.APPLE_TEAM_ID, audience: 'https://appleid.apple.com', subject: config.APPLE_CLIENT_ID, algorithms: ['ES256'] });
      assert.equal(secret.protectedHeader.kid, config.APPLE_KEY_ID);
      assert.equal(secret.payload.exp - secret.payload.iat, 300);
      if (url.endsWith('/token')) {
        assert.equal(form.grant_type, 'authorization_code'); assert.equal(form.code, 'fresh-code');
        assert.equal('redirect_uri' in form, false, 'Native Apple authorization has no browser redirect URI');
        if (options.exchangeError) return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 });
        return new Response(JSON.stringify({ id_token: idToken, ...(options.noTokens ? {} : { refresh_token: 'server-refresh-token', access_token: 'server-access-token' }) }));
      }
      assert.equal(url, 'https://appleid.apple.com/auth/revoke');
      assert.equal(form.token, 'server-refresh-token'); assert.equal(form.token_type_hint, 'refresh_token');
      return new Response(options.revokeBodyError ? '{"error":"invalid_client"}' : null, { status: options.revokeError ? 500 : 200 });
    },
  });
  return { helper, calls, proof: { authorizationCode: 'fresh-code', nonce }, run: () => helper.revokeAppleAccountAuthorization(appleUser, { authorizationCode: 'fresh-code', nonce }) };
}

test('server verifies actual Apple JWT cryptography and uses a short-lived signed client secret before revocation', async () => {
  const h = await server(); await h.run();
  assert.deepEqual(h.calls.map(([kind]) => kind), ['exchange', 'revoke']);
});

test('wrong identity, audience, issuer, nonce, stale/expired tokens, and invalid signatures never reach Apple revocation', async () => {
  for (const options of [{ wrongSubject: true }, { wrongAudience: true }, { wrongIssuer: true }, { wrongNonce: true }, { stale: true }, { expired: true }, { invalidSignature: true }]) {
    const h = await server(options);
    await assert.rejects(h.run(), /does not match/);
    assert.equal(h.calls.length, 1, JSON.stringify(options));
  }
});

test('missing configuration, untrusted/missing identity, invalid code, and revocation errors fail closed', async () => {
  const missing = await server({ missingConfig: true });
  await assert.rejects(missing.run(), /server setup/); assert.equal(missing.calls.length, 0);
  const untrusted = await server();
  await assert.rejects(untrusted.helper.revokeAppleAccountAuthorization({ app_metadata: { provider: 'apple' } }, untrusted.proof), /identity could not/);
  assert.equal(untrusted.calls.length, 0);
  for (const options of [{ exchangeError: true }, { noTokens: true }, { revokeError: true }, { revokeBodyError: true }]) {
    const h = await server(options); await assert.rejects(h.run(), /not been deleted/);
    if (options.exchangeError || options.noTokens) assert.equal(h.calls.length, 1);
  }
});

function edge(options = {}) {
  const calls = []; let handler;
  const user = options.google ? { id: 'current-user', identities: [{ provider: 'google' }], app_metadata: {}, last_sign_in_at: options.oldLogin ? '2020-01-01T00:00:00Z' : new Date().toISOString() }
    : { ...appleUser, last_sign_in_at: '2020-01-01T00:00:00Z' };
  const db = {
    from: table => {
      const query = { select() { return query; }, eq() { return query; }, in() { return query; },
        single: async () => ({ data: { role: options.role ?? 'user' }, error: null }),
        limit: async () => ({ data: options.payout ? [{ id: 'payout' }] : [], error: null }) };
      return query;
    },
    storage: { from: bucket => ({ list: async () => { calls.push('media:' + bucket); return { data: [], error: options.storageError ? new Error('Private storage path or key must not reach the client') : null }; } }) },
    rpc: async name => { calls.push(name); return { error: null }; },
    auth: { admin: {
      signOut: async () => { calls.push('signOut'); return { error: null }; },
      deleteUser: async id => { assert.equal(id, 'current-user'); calls.push('deleteUser'); return { error: null }; },
    } },
  };
  load('supabase/functions/delete-account/index.ts', {
    '../_shared/http.ts': {
      headers: {}, json: (value, status = 200) => new Response(JSON.stringify(value), { status }),
      requestUser: async () => ({ user, token: 'Bearer existing-session', client: { rpc: async name => { calls.push(name); return { error: null }; } } }),
      readBody: req => req.json(), serviceClient: () => db,
    },
    '../_shared/apple-revocation.ts': {
      AccountDeletionError: class AccountDeletionError extends Error {},
      requiresAppleRevocation: () => !options.google,
      assertAppleRevocationConfigured: () => { calls.push('configuration'); if (options.configError) throw new Error('Server setup incomplete'); },
      revokeAppleAccountAuthorization: async (actual, proof) => {
        assert.equal(actual.id, 'current-user'); calls.push('appleRevoke');
        if (options.revokeError || !proof) throw new Error('Apple revocation failed');
      },
    },
  }, { Deno: { serve: value => handler = value } });
  return { calls, run: body => handler(new Request('https://snugglee.test/delete-account', { method: 'POST', body: JSON.stringify(body ?? { confirmation: 'DELETE', appleAuthorization: { authorizationCode: 'fresh-code' }, expectedUserId: 'current-user', userId: 'another-account' }) })) };
}

test('Edge revokes Apple before deletion status, media erasure, auth sign-out and deleting the current auth user', async () => {
  const h = edge(); assert.equal((await h.run()).status, 200);
  assert.equal(h.calls[0], 'appleRevoke'); assert.equal(h.calls[1], 'release_action');
  assert.deepEqual(h.calls.slice(-3), ['prepare_account_erasure', 'signOut', 'deleteUser']);
});

test('Edge preflight is read-only; protected owners/admins, pending payouts, and Apple failures cannot start data erasure', async () => {
  const ready = edge(); assert.equal((await ready.run({ action: 'prepare-apple-deletion' })).status, 200);
  assert.deepEqual(ready.calls, ['configuration']);
  for (const options of [{ role: 'owner' }, { role: 'super_admin' }, { payout: true }, { revokeError: true }]) {
    const h = edge(options); assert.equal((await h.run()).status, 400);
    assert.equal(h.calls.some(c => c === 'release_action' || c.startsWith('media:') || c === 'deleteUser'), false);
    if (!options.revokeError) assert.equal(h.calls.length, 0);
  }
});

test('Edge keeps Google recent-login deletion and blocks old sessions; missing Apple proof cannot bypass revocation', async () => {
  const google = edge({ google: true }); assert.equal((await google.run({ confirmation: 'DELETE' })).status, 200);
  assert.equal(google.calls.includes('appleRevoke'), false);
  const old = edge({ google: true, oldLogin: true }); assert.equal((await old.run({ confirmation: 'DELETE' })).status, 400); assert.equal(old.calls.length, 0);
  const apple = edge(); assert.equal((await apple.run({ confirmation: 'DELETE' })).status, 400);
  assert.deepEqual(apple.calls, ['appleRevoke']);
});

test('Edge sanitizes internal storage/database errors and never claims that an incomplete erasure succeeded', async () => {
  const h = edge({ google: true, storageError: true });
  const response = await h.run({ confirmation: 'DELETE' });
  assert.equal(response.status, 400);
  const body = await response.json();
  assert.equal(body.deleted, undefined);
  assert.doesNotMatch(body.error, /Private storage|path or key/);
  assert.equal(h.calls.includes('deleteUser'), false);
});

test('changing the signed-in account during Apple confirmation cannot delete the newly active Apple or Google account', async () => {
  for (const options of [{}, { google: true }]) {
    const h = edge(options);
    const response = await h.run({ confirmation: 'DELETE', appleAuthorization: { authorizationCode: 'fresh-code' }, expectedUserId: 'previous-user' });
    assert.equal(response.status, 400); assert.equal(h.calls.length, 0);
    assert.match((await response.json()).error, /signed-in account changed/);
  }
});
