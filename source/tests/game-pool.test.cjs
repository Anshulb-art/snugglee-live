const { test } = require('node:test');
const assert = require('node:assert/strict');
const { initialState, applyMove, publicState, seatsFor, transition, simulatePoolShot, resolvePoolShot, validCuePosition, POOL_TABLE } = require('./game-engine-loader.cjs');
const shoot = (s, angle = 0, power = 0.35, extra = {}, player = s.turn) => applyMove('pool', s, player, { action: 'shoot', angle, power, ...extra });
function setup(ids, groups = [0, 1]) {
  const s = initialState('pool');
  s.extra.pool.breakShot = false;
  s.extra.pool.groups = groups;
  for (const d of s.extra.pieces) d.pocketed = ![0, ...ids].includes(d.id);
  Object.assign(s.extra.pieces[0], { x: 500, y: 900 });
  ids.forEach((id, i) => Object.assign(s.extra.pieces[id], { x: 750, y: 900 + 100 * i }));
  return s;
}
function outcome(s, potted, { first = 1, rail = true, rails = [1, 2, 3, 4] } = {}) {
  const pieces = structuredClone(s.extra.pieces);
  for (const { id } of potted) pieces[id].pocketed = true;
  return { pieces, frames: [], potted: potted.map((p, i) => ({ tick: i + 1, ...p })), firstContact: first,
    railAfterContact: rail, objectRails: rails, ticks: 120 };
}

test('Pool initial state has a legal two-player eight-ball rack', () => {
  const s = initialState('pool'), balls = s.extra.pieces;
  assert.equal(seatsFor('pool'), 2);
  assert.deepEqual(balls.map(d => d.id), Array.from({length: 16}, (_, i) => i));
  assert.equal(balls.filter(d => d.owner === 0).length, 7);
  assert.equal(balls.filter(d => d.owner === 1).length, 7);
  assert.deepEqual(s.extra.pool.groups, [-1, -1]);
  assert.equal(balls[8].x, 500);
  for (let i = 0; i < balls.length; i++) for (let j = i + 1; j < balls.length; j++)
    assert.ok(Math.hypot(balls[i].x - balls[j].x, balls[i].y - balls[j].y) >= 44, 'Rack does not overlap');
  assert.ok(validCuePosition(balls, balls[0].x, balls[0].y));
});

test('Authoritative break is deterministic, bounded and leaves the input unchanged', () => {
  const s = initialState('pool'), before = structuredClone(s);
  const a = shoot(s, -90, 1), b = shoot(s, -90, 1);
  assert.deepEqual(a, b);
  assert.deepEqual(s, before);
  assert.equal(a.extra.pool.firstContact, 1);
  assert.equal(a.extra.pool.foul, null);
  assert.ok(a.extra.frames.length > 20 && a.extra.frames.length <= 301);
  assert.ok(a.extra.pool.durationMs <= 10000);
  for (const f of a.extra.frames) {
    assert.equal(f.length, 32);
    assert.ok(f.every(Number.isFinite));
  }
  assert.deepEqual(a.extra.pool.groups, [-1, -1], 'Break does not assign groups');
});

test('Ball collision transfers motion and produces an actual pocket with retained turn', () => {
  const s = setup([1, 2]);
  const n = shoot(s);
  assert.equal(n.extra.pool.firstContact, 1);
  assert.equal(n.extra.pieces[1].pocketed, true);
  assert.equal(n.extra.pieces[0].pocketed, false);
  assert.equal(n.extra.pool.foul, null);
  assert.equal(n.turn, 0);
  assert.equal(n.extra.scores[0], 6);
  assert.deepEqual(n.extra.frames.at(-1).slice(2, 4), [-1, -1]);
});

test('First legal non-break pocket assigns groups, while a foul cannot', () => {
  const s = setup([9, 1], [-1, -1]);
  const n = shoot(s);
  assert.deepEqual(n.extra.pool.groups, [1, 0]);
  const foulState = setup([9, 1], [-1, -1]);
  resolvePoolShot(foulState, 0, outcome(foulState, [{id:9,pocket:3},{id:0,pocket:3}], {first:9}));
  assert.deepEqual(foulState.extra.pool.groups, [-1, -1]);
  assert.equal(foulState.turn, 1);
});

test('The cushion bounces balls back, then rolling resistance brings them to rest', () => {
  const s = setup([]);
  Object.assign(s.extra.pieces[0], { x: 500, y: 600 });
  const shot = simulatePoolShot(s.extra.pieces, 0, 0.8);
  const xs = shot.frames.map(f => f[0]);
  const peak = Math.max(...xs);
  assert.ok(peak > 850);
  assert.ok(xs.at(-1) < peak - 100, 'Cue has rebounded away from the cushion');
  assert.ok(shot.ticks < 1200);
});

test('Miss and illegal soft break grant ball in hand instead of free continued shooting', () => {
  const miss = shoot(initialState('pool'), 0, 0.02);
  assert.equal(miss.extra.pool.foul, 'No object ball contacted');
  assert.equal(miss.turn, 1);
  assert.equal(miss.extra.pool.ballInHand, true);
  assert.throws(() => shoot(miss), /Place the cue ball/);
  const s = initialState('pool');
  resolvePoolShot(s, 0, outcome(s, [], {first:1,rails:[1],rail:true}));
  assert.match(s.extra.pool.foul, /four object balls/);
});

test('A shot must contact own group first and then reach a cushion or pocket', () => {
  const s = setup([9, 1]);
  assert.equal(shoot(s).extra.pool.foul, 'Wrong ball contacted first');
  const soft = setup([1]);
  Object.assign(soft.extra.pieces[1], { x: 550, y: 900 });
  assert.equal(shoot(soft, 0, 0.02).extra.pool.foul, 'No cushion or pocket after contact');
});

test('Cue ball scratch is detected by physics and respotted clear of live balls', () => {
  const s = setup([1]);
  Object.assign(s.extra.pieces[1], { x: 500, y: 500 });
  const n = shoot(s, 0, 0.65);
  assert.ok(n.extra.pool.potted.includes(0));
  assert.equal(n.extra.pool.foul, 'Cue ball pocketed');
  assert.equal(n.extra.pieces[0].pocketed, false);
  assert.ok(validCuePosition(n.extra.pieces, n.extra.pieces[0].x, n.extra.pieces[0].y));
  assert.equal(n.extra.phase, 'place');
});

test('Ball-in-hand placement validates boundaries, pocket clearance and occupied positions', () => {
  let s = shoot(initialState('pool'), 0, 0.02);
  const ball = s.extra.pieces[1];
  for (const [cueX, cueY] of [[NaN,500],[Infinity,500],[10,10],[90,900],[ball.x,ball.y]])
    assert.throws(() => applyMove('pool', s, 1, {action:'place',cueX,cueY}), /clear cloth/);
  assert.throws(() => applyMove('pool', s, 0, {action:'place',cueX:400,cueY:1300}), /not your turn/);
  s = applyMove('pool', s, 1, {action:'place',cueX:400,cueY:1300});
  assert.equal(s.turn, 1);
  assert.equal(s.extra.pool.ballInHand, false);
  assert.equal(s.extra.pieces[0].x, 400);
  assert.throws(() => applyMove('pool', s, 1, {action:'place',cueX:450,cueY:1300}), /only be moved after a foul/);
});

test('Cleared player must call a pocket and wins only after an actual eight-ball pocket', () => {
  const s = setup([8,9]);
  assert.throws(() => shoot(s), /Call a pocket/);
  const n = shoot(s, 0, 0.35, {pocket:3});
  assert.equal(n.extra.pieces[8].pocketed, true);
  assert.equal(n.extra.pool.foul, null);
  assert.deepEqual(n.winners, [0]);
  assert.match(n.result, /called pocket/);
  assert.throws(() => shoot(n), /finished/);
});

test('Early eight-ball, wrong called pocket and eight-ball scratch all lose', () => {
  let s = setup([8,1,9]);
  let n = shoot(s);
  assert.deepEqual(n.winners, [1]);
  s = setup([8,9]);
  n = shoot(s, 0, 0.35, {pocket:2});
  assert.deepEqual(n.winners, [1]);
  assert.match(n.result, /missed its called pocket/);
  s = setup([8,9]);
  resolvePoolShot(s, 0, outcome(s, [{id:8,pocket:3},{id:0,pocket:1}], {first:8}), 3);
  assert.deepEqual(s.winners, [1]);
  assert.match(s.result, /foul/);
});

test('Pocketing the last group ball and eight on the same stroke is an early-eight loss', () => {
  const s = setup([1,8,9]);
  resolvePoolShot(s, 0, outcome(s, [{id:1,pocket:3},{id:8,pocket:3}], {first:1}), 3);
  assert.deepEqual(s.winners, [1]);
  assert.match(s.result, /before clearing/);
});

test('Eight on break is respotted and never immediately wins or loses', () => {
  const s = initialState('pool');
  resolvePoolShot(s, 0, outcome(s, [{id:8,pocket:1},{id:2,pocket:0}], {first:1}));
  assert.equal(s.result, null);
  assert.equal(s.extra.pieces[8].pocketed, false);
  assert.equal(s.turn, 0);
  assert.deepEqual(s.extra.pool.groups, [-1,-1]);
  const eight = s.extra.pieces[8];
  assert.ok(s.extra.pieces.every(d => d.id === 8 || d.pocketed || Math.hypot(d.x-eight.x,d.y-eight.y) >= 44));
});

test('Pool refuses malformed moves, wrong turns and spectator actions', () => {
  const s = initialState('pool');
  for (const patch of [{angle:NaN},{angle:Infinity},{angle:181},{power:0},{power:1.01},{power:'1'},{pocket:6},{pocket:0.5}])
    assert.throws(() => shoot(s,-90,1,patch), /angle|power|pocket/);
  assert.throws(() => shoot(s,-90,1,{},1), /not your turn/);
  assert.throws(() => shoot(s,-90,1,{},-1), /Join the match/);
  assert.throws(() => applyMove('pool',s,0,{action:'win'}), /Choose a pool shot/);
  const fake = shoot(s,-90,1,{scores:[100,0],winners:[0],result:'I win',pieces:[]});
  assert.equal(fake.result,null);
  assert.equal(fake.extra.pieces.length,16);
});

test('Varied legal shots remain finite and on the table or pocketed', () => {
  const original = initialState('pool');
  for (const angle of [-175,-135,-93,-90,-87,-45,0,45,90,135,179]) {
    const n = shoot(original, angle, 0.75);
    for (const d of n.extra.pieces) if (!d.pocketed) {
      assert.ok(Number.isFinite(d.x) && Number.isFinite(d.y));
      assert.ok(d.x >= POOL_TABLE.left + 20 && d.x <= POOL_TABLE.right - 20);
      assert.ok(d.y >= POOL_TABLE.top + 20 && d.y <= POOL_TABLE.bottom - 20);
    }
  }
});

test('Public projection and match transition support Pool without leaking secrets', () => {
  const a={id:'a',name:'Alex'},b={id:'b',name:'Sam'};
  const settings={paid_enabled:false,coin_entry:10,crystal_entry:2};
  let m=transition(null,a,true,'room',{action:'create',game:'pool',currency:'free',price:0},settings,1000);
  m=transition(m,b,false,'room',{action:'join',matchId:m.id,version:m.version,currency:'free',price:0},settings,1001);
  m=transition(m,a,true,'room',{action:'start',matchId:m.id,version:m.version},settings,1002);
  m=transition(m,a,true,'room',{action:'move',matchId:m.id,version:m.version,move:{action:'shoot',angle:-90,power:1}},settings,1003);
  assert.equal(m.status,'running');
  assert.equal(m.state.extra.shot,1);
  const view=publicState('pool',m.state,-1,true);
  assert.equal(view.extra.pool.version,1);
  assert.ok(!JSON.stringify(view).includes('"secret"'));
  assert.equal(view.extra.frames.length,m.state.extra.frames.length);
});
