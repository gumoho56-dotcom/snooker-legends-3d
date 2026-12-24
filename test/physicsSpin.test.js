import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyShot,
  contactPointToSpin,
  createRack,
} from '../src/game/PhysicsCore.js';

test('contact point maps to actual top, back, left, and right spin', () => {
  assert.deepEqual(contactPointToSpin({ x: 0.5, y: 0.5 }), { x: 0, y: 0 });
  assert.deepEqual(contactPointToSpin({ x: 0.5, y: 0 }), { x: 0, y: 1 });
  assert.deepEqual(contactPointToSpin({ x: 0.5, y: 1 }), { x: 0, y: -1 });
  assert.deepEqual(contactPointToSpin({ x: 0, y: 0.5 }), { x: -1, y: 0 });
  assert.deepEqual(contactPointToSpin({ x: 1, y: 0.5 }), { x: 1, y: 0 });
});

test('applyShot uses contact point instead of decorative spin labels', () => {
  const topSpinBalls = createRack();
  applyShot(topSpinBalls, {
    angle: 0,
    power: 0.8,
    spin: { x: 0, y: 0 },
    contactPoint: { x: 0.5, y: 0 },
  });
  const topCue = topSpinBalls.find((ball) => ball.id === 'cue');
  assert.equal(topCue.spin.forward, 0.8);
  assert.equal(topCue.spin.side, 0);

  const sideSpinBalls = createRack();
  applyShot(sideSpinBalls, {
    angle: 0,
    power: 0.6,
    spin: { x: 0, y: 0 },
    contactPoint: { x: 1, y: 0.5 },
  });
  const sideCue = sideSpinBalls.find((ball) => ball.id === 'cue');
  assert.equal(sideCue.spin.forward, 0);
  assert.equal(sideCue.spin.side, 0.6);
});
