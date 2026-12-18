const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const React = require('react');
const {act,create} = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
const at = Date.parse('2026-01-08T15:00:00Z');
const sku = 'bubble_royal_glass';
function row(id, expires_at = null, cosmetics = {}) {
  return {user_id:id,equipped:true,expires_at,cosmetics:{active:true,type:'chat_bubble',sku,...cosmetics}};
}
function mock() {
  const calls = [], timers = new Map(), intervals = new Map();
  let next = 0, current = at;
  class Clock extends Date {static now(){ return current; }}
  const db = { rpc(name,args) {
    assert.equal(name, "room_member_art");
    const call = {ids:args.p_members, room:args.p_room_id};
    const builder = {
      abortSignal(signal){call.signal=signal;return new Promise(done=>{call.done=done;calls.push(call)})}
    };return builder;
  }};
  const result={};
  const source = ts.transpileModule(fs.readFileSync('src/room/useRoomBubbles.ts','utf8'),{compilerOptions:{
    module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  new Function('exports','require','Date','setTimeout','clearTimeout','setInterval','clearInterval',source)(
    result, id=>id==='react'?React:{supabase:db},Clock,(f,d)=>{timers.set(++next,[f,d]);return next},id=>timers.delete(id),
    f=>{intervals.set(++next,f);return next},id=>intervals.delete(id));
  return {...result, calls, timers, intervals, now(t){current=t}};
}
test('Glass requires current equipped active ownership by sender, never a lookalike or expired item',()=>{
  const {bubbleExpiry}=mock();
  const valid = row('array'); valid.cosmetics = [valid.cosmetics];
  const rows = [valid,row('active',new Date(at+5).toISOString()),row('wrong',null,{sku:'other'}),
    row('unknown','bad-date'),row('expired',new Date(at).toISOString()),row('inactive',null,{active:false}),
    row('frame',null,{type:'frame'}),{...row('unequipped'),equipped:false}];
  const members=new Set(rows.map(r=>r.user_id));rows.push(row('unrelated'));
  assert.deepEqual([...bubbleExpiry(rows,members,at)],[['array',Infinity],['active',at+5]]);
});
test('Expired bubble clears without connectivity, errors fall back, changing room aborts stale read',async()=>{
  const r=mock();let tree, seen;
  function Chat({scope}){seen=r.useRoomBubbles(scope,scope,['a','a','b']);return null}
  const show=scope=>act(async()=>{let view=React.createElement(Chat,{scope});if(tree)tree.update(view);else tree=create(view)});
  await show('room1');
  assert.equal(r.calls[0].room, 'room1');
  assert.deepEqual(r.calls[0].ids,['a','b']);
  await act(async()=>r.calls[0].done({data:[row('a',new Date(at+600).toISOString())]}));
  assert.equal(seen.get('a'),at+600);
  const [expire,ms]=[...r.timers.values()][0];assert.equal(ms,600);
  r.now(at+601);await act(async()=>expire());assert.equal(seen.size,0);
  const poll=[...r.intervals.values()][0];void poll();
  await show('room2');assert.equal(r.calls[1].signal.aborted,true);
  await act(async()=>r.calls[1].done({data:[row('a')]}));assert.equal(seen.size,0);
  await act(async()=>r.calls[2].done({error:{message:'unavailable'},data:[row('b')]}));assert.equal(seen.size,0);
  await show('');assert.equal(r.intervals.size,0);assert.equal(r.timers.size,0);
  await act(async()=>tree.unmount());
});
