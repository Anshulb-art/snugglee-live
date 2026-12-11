const { test } = require('node:test');
const assert = require('node:assert/strict');
const { createEntranceQueue } = require('../src/components/entranceQueue.js');
test('simultaneous entrants play in order and stale completions cannot skip the next actor', () => {
 const q = createEntranceQueue();
 q.enqueue('a', 'Alice'); q.enqueue('b', 'Bob');
 assert.equal(q.next().actor, 'Alice');
 assert.equal(q.next(), null);
 assert.equal(q.enqueue('a', 'Alice'), false);
 assert.equal(q.finish('b'), false);
 assert.equal(q.finish('a'), true);
 assert.equal(q.next().actor, 'Bob');
 assert.equal(q.finish('a'), false);
});
test('queue is bounded and leaving a room clears queued and deduplicated entries', () => {
 const q = createEntranceQueue(1);
 assert.equal(q.enqueue('a', 1), true);
 assert.equal(q.enqueue('b', 2), false);
 q.next(); q.clear();
 assert.equal(q.active, null); assert.equal(q.size, 0);
 assert.equal(q.enqueue('a', 3), true);
});
