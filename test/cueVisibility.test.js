import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('scene exposes one active cue based on the current turn', async () => {
  const source = await readFile(
    new URL('../src/game/SnookerScene.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /cueMesh\.visible = cueAnimationActive/);
  assert.match(source, /canShowCue && isLocalTurn\(\) && interactionMode === 'aim'/);
  assert.match(source, /opponentCue\.visible = opponentCueAnimationActive/);
  assert.match(source, /canShowCue && !isLocalTurn\(\)/);
  assert.match(source, /activeTurnPlayerId = nextMatch\?\.players\?\.\[nextMatch\.turnIndex\]\?\.id/);
});

test('game screen passes the local player id to the scene', async () => {
  const source = await readFile(
    new URL('../src/ui/GameScreen.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /localPlayerId: socketClient\.session\.playerId/);
});
