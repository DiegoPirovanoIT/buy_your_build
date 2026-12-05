import { test } from 'node:test';
import assert from 'node:assert/strict';
import { on, emit } from '../js/events.js';

async function captureErrors(fn) {
  const original = console.error;
  const seen = [];
  console.error = (...args) => seen.push(args);
  try {
    await fn(seen);
  } finally {
    console.error = original;
  }
}

test('handlers run in order and receive the payload', () => {
  const calls = [];
  const off1 = on('t:order', (p) => calls.push(['a', p]));
  const off2 = on('t:order', (p) => calls.push(['b', p]));
  emit('t:order', 7);
  off1(); off2();
  emit('t:order', 8);
  assert.deepEqual(calls, [['a', 7], ['b', 7]]);
});

test('a throwing handler does not stop the others nor the emitter', () => captureErrors((seen) => {
  const calls = [];
  const off1 = on('t:throw', () => { throw new Error('boom'); });
  const off2 = on('t:throw', () => calls.push('ok'));
  assert.doesNotThrow(() => emit('t:throw'));
  off1(); off2();
  assert.deepEqual(calls, ['ok']);
  assert.equal(seen.length, 1);
}));

test('a rejecting async handler is caught and reported, not an unhandled rejection', () => captureErrors(async (seen) => {
  const calls = [];
  const off1 = on('t:async', async () => { throw new Error('async boom'); });
  const off2 = on('t:async', () => calls.push('ok'));
  emit('t:async');
  await new Promise((resolve) => setImmediate(resolve));
  off1(); off2();
  assert.deepEqual(calls, ['ok']);
  assert.equal(seen.length, 1);
  assert.match(String(seen[0][1]), /async boom/);
}));
