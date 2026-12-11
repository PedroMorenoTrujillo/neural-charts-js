import assert from 'node:assert/strict';
import test from 'node:test';
import { createChartSonification, planSonification } from '../dist/audio.js';

const plan = planSonification({
  durationMs: 180,
  tracks: [{ id: 'source', samples: [{ id: 'first', time: 0, value: 10 }, { id: 'second', time: 1, value: 20 }] }],
});

function fakeContext() {
  const active = new Set();
  return {
    currentTime: 0,
    destination: {},
    state: 'running',
    createOscillator() {
      return {
        frequency: {},
        connect() {},
        disconnect() { active.delete(this); },
        start() { active.add(this); },
        stop() {},
      };
    },
    createGain() {
      return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {}, disconnect() {} };
    },
    async close() { this.state = 'closed'; },
    active,
  };
}

test('Preview announces one note and resources are created only after interaction', async () => {
  let created = 0;
  const audio = fakeContext();
  const received = [];
  const player = createChartSonification(plan, {
    createAudioContext() { created++; return audio; },
    onEvent(event) { received.push(event.id); },
  });
  assert.equal(created, 0);
  await player.preview(1);
  assert.equal(created, 1);
  assert.deepEqual(received, ['second']);
  assert.deepEqual(player.getState(), { status: 'paused', positionMs: 180 });
  assert.equal(audio.active.size, 1);
  player.stop();
  assert.equal(audio.active.size, 0);
  player.destroy();
  assert.equal(audio.state, 'closed');
});

test('Playback can finish without an event listener', async () => {
  const audio = fakeContext();
  const player = createChartSonification(plan, { createAudioContext: () => audio });
  try {
    await player.play();
    assert.equal(player.getState().status, 'playing');
    audio.currentTime = 2;
    await new Promise(resolve => setTimeout(resolve, 55));
    assert.deepEqual(player.getState(), { status: 'ended', positionMs: 270 });
  } finally { player.destroy(); }
});

test('Destroy invalidates a pending browser resume', async () => {
  const audio = fakeContext();
  let unblock;
  audio.state = 'suspended';
  audio.resume = () => new Promise(resolve => { unblock = resolve; });
  const player = createChartSonification(plan, { createAudioContext: () => audio });
  const result = player.play();
  player.destroy();
  unblock();
  await result;
  assert.equal(audio.active.size, 0);
});
