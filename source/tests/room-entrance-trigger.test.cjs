// Node 24+: execute the actual non-JSX loader and entrance effect from RoomScreen
// with a mocked Supabase query builder. No production database or account writes.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { stripTypeScriptTypes } = require('node:module');
const vm = require('node:vm');
const path = require('node:path');
const { createRoomEntranceGate } = require('../src/components/roomEntranceGate');
const { resolveEntrance } = require('../src/components/entranceCatalog');
const source = readFileSync(path.join(__dirname, '../src/screens/RoomScreen.tsx'), 'utf8');
const loader = source.slice(source.indexOf('    const loadReal ='), source.indexOf('    useEffect(() => { if (roomSession.admitted)'));
const effectStart = source.indexOf('    useEffect(() => {\n        if (!real || !entranceSnapshot');
const effectEnd = source.indexOf('    useEffect(() => { if (!real || !entranceSnapshot', effectStart + 1);
const selfEffect = source.slice(effectStart, effectEnd);
const skuResolver = source.slice(source.indexOf('function entranceFromSku('), source.indexOf('function LiveSeat('));
const compile = text => stripTypeScriptTypes(text);
const tick = () => new Promise(resolve => setImmediate(resolve));

function harness(options = {}) {
  const gate = createRoomEntranceGate(); gate.reset();
  const state = { entranceSnapshot: null, members: [], plays: [], alerts: [], queries: [] };
  const defaults = { data: [{ user_id: 'viewer', cosmetics: { type: 'entrance', sku: 'infernal_rider' } }], error: null };
  const sandbox = {
    roomLoadPending:{current:false},AbortController,setTimeout,clearTimeout,
    resolveEntrance, real: true, uid: 'viewer', route: { params: { roomId: 'room-a' } },
    entranceGate: { current: gate }, entranceSnapshot: null,
    profile: { role: 'member', display_name: 'Tester' }, vip: null, aristocracy: null,
    // Voice is intentionally offline; entrance must not read it.
    roomSession: { ensureJoined: async () => !options.membershipError },
    voice: { joined: false }, console: { warn() {} },
    useCallback: fn => fn, useEffect: fn => fn(),
    Alert: { alert: (...args) => state.alerts.push(args) },
    navigation:{goBack:()=>{state.leftRoom=true;}},
    setEntranceError:message=>state.entranceError=message,
    setRoom() {}, setSettings() {}, setChat() {}, setMusic() {}, setSeatStates() {}, setMemberStyles() {},
    setMembers: rows => { state.members = rows; },
    setEntranceSnapshot: value => { state.entranceSnapshot = value; sandbox.entranceSnapshot = value; },
    showEntrance: actor => { state.plays.push(actor); return options.accept !== false; },
    supabase: { from(table) {
      state.queries.push(table);
      const builder = {
        abortSignal() {return this;}, select() { return this; }, eq() { return this; }, in() { return this; },
        or(filter) { assert.match(filter, /^expires_at\.is\.null,expires_at\.gt\./); return this; },
        order() { return this; }, limit() { return this; }, neq() { return this; },
        single() { return Promise.resolve({ data: { id: 'room-a', created_by: options.nonOwner ? 'host' : 'viewer',is_live:!options.closed }, error: null }); },
        maybeSingle() {
          if (table === 'room_members') return Promise.resolve(options.membershipError ? { data: null, error: { message: 'denied' } } : { data: { user_id: 'viewer' }, error: null });
          return Promise.resolve({ data: null, error: null });
        },
        insert() { throw Error('Test must not perform even a simulated join write'); },
        then(resolve, reject) {
          let result = { data: [], error: null };
          if (table === 'room_members') result = { data: [{ user_id: 'viewer', room_role: 'listener' }], error: null };
          if (table === 'room_music_queue' && options.slowMusic) return new Promise(() => {});
          if (table === 'user_cosmetics') result = options.styleResult || defaults;
          return Promise.resolve(result).then(resolve,reject);
        },
      };
      return builder;
    } },
  };
  vm.createContext(sandbox);
  vm.runInContext(compile(loader + '\nglobalThis.load = loadReal;\n' + skuResolver),sandbox);
  return { state, gate, sandbox, load: sandbox.load, trigger: () => vm.runInContext(compile(selfEffect),sandbox) };
}

test('slow cosmetics do not consume entrance; voice-offline ready snapshot plays once', async () => {
  let deliver;
  const h = harness({ styleResult: new Promise(resolve => { deliver = resolve; }) });
  const loading = h.load();
  await tick();
  assert.equal(h.state.members.length,1);
  assert.equal(h.state.entranceSnapshot,null);
  h.trigger(); assert.equal(h.state.plays.length,0);
  deliver({ data: [{ user_id: 'viewer', cosmetics: { type: 'entrance', sku: 'private_jet' } }], error: null });
  await loading;
  h.trigger(); h.trigger();
  assert.equal(h.state.plays.length,1);
  assert.equal(h.state.plays[0].variant,'private_jet');
});
test('cosmetic query errors never publish a ready snapshot', async () => {
  const h=harness({styleResult:{data:null,error:{message:'permission denied'}}});
  await h.load(); h.trigger();
  assert.equal(h.state.entranceSnapshot,null);
  assert.equal(h.state.plays.length,0);
  assert.equal(h.state.entranceError,'permission denied');
});
test('membership failure prevents cosmetic lookup and entrance', async () => {
  const h=harness({nonOwner:true,membershipError:true});
  await h.load();h.trigger();
  assert.ok(!h.state.queries.includes('user_cosmetics'));
  assert.equal(h.state.plays.length,0);
});
test('late cosmetic response after blur is ignored', async () => {
  let deliver;
  const h=harness({styleResult:new Promise(resolve=>{deliver=resolve;})});
  const loading=h.load();await tick();h.gate.pause();
  deliver({data:[],error:null});await loading;h.trigger();
  assert.equal(h.state.entranceSnapshot,null);
  assert.equal(h.state.plays.length,0);
});
test('new visit rejects old snapshot, then fresh response can play again', async () => {
  const h=harness();await h.load();h.trigger();assert.equal(h.state.plays.length,1);
  h.gate.pause();h.gate.reset();h.trigger();assert.equal(h.state.plays.length,1);
  await h.load();h.trigger();assert.equal(h.state.plays.length,2);
});
test('no equipped or prestige effect does not consume a future valid attempt', async () => {
  const h=harness({styleResult:{data:[],error:null}});await h.load();h.trigger();
  assert.equal(h.state.plays.length,0);
  h.sandbox.entranceSnapshot.styles.viewer={entrance:'dragon_rider'};
  h.trigger();assert.equal(h.state.plays.length,1);
});
test('gate only latches after start accepts playback', () => {
  const gate=createRoomEntranceGate();const ticket=gate.reset();let count=0;
  assert.equal(gate.tryStart(ticket,true,'hypercar',()=>false),false);
  assert.equal(gate.tryStart(ticket,true,'hypercar',()=>{count++;return true;}),true);
  assert.equal(gate.tryStart(ticket,true,'hypercar',()=>{count++;return true;}),false);
  assert.equal(count,1);
});
test('wrong room or viewer cannot trigger from a cached snapshot', async () => {
  const h=harness();await h.load();h.sandbox.route.params.roomId='room-b';h.trigger();
  assert.equal(h.state.plays.length,0);
  h.sandbox.route.params.roomId='room-a';h.sandbox.uid='another-viewer';h.trigger();
  assert.equal(h.state.plays.length,0);
});
test('music can remain pending while the equipped entrance starts', async () => {
  const h=harness({slowMusic:true});await h.load();h.trigger();assert.equal(h.state.plays.length,1);
});
test('opaque backend SKU resolves by catalog name in the room', async () => {
  const h=harness({styleResult:{data:[{user_id:'viewer',cosmetics:{type:'entrance',sku:'entrance_009',name:'Phoenix Rebirth'}}],error:null}});
  await h.load();h.trigger();assert.equal(h.state.plays[0].variant,'phoenix_rebirth');
});
test('a closed room exits without admitting or starting an entrance',async()=>{
 const h=harness({closed:true});await h.load();h.trigger();
 assert.equal(h.state.leftRoom,true);assert.equal(h.state.plays.length,0);
 assert.equal(h.state.queries.includes('user_cosmetics'),false);
});
