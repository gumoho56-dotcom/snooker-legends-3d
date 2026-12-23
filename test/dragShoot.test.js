import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  calculatePullDistance,
  getMaxPullPixels,
  mapPullDistanceToPower,
} from '../src/game/CueDragController.js';

test('drag sensitivity maps pull distance to bounded shot power', () => {
  assert.equal(calculatePullDistance(80, 160), 0.5);
  assert.equal(calculatePullDistance(400, 160), 1);
  assert.equal(calculatePullDistance(-40, 160), 0);
  assert.equal(getMaxPullPixels('very-sensitive'), 72);
  assert.equal(getMaxPullPixels('custom', 240), 240);
  assert.equal(mapPullDistanceToPower(0), 0.08);
  assert.equal(mapPullDistanceToPower(1), 1);
});

test('game screen replaces tap-to-shoot with a drag release control', async () => {
  const source = await readFile(
    new URL('../src/ui/GameScreen.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /data-cue-drag-zone/);
  assert.match(source, /handleCueDragDown/);
  assert.match(source, /handleCueDragUp/);
  assert.match(source, /handleCueDragCancel/);
  assert.match(source, /releaseCueShot/);
  assert.doesNotMatch(source, /data-shoot|shootButton|handleShoot/);
});

test('scene animates cue strike and exposes pull distance', async () => {
  const source = await readFile(
    new URL('../src/game/SnookerScene.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /function animateCueStrike/);
  assert.match(source, /onContact\?\.\(\)/);
  assert.match(source, /pullDistance \* 2\.2/);
  assert.match(source, /animateCueStrike,/);
});
