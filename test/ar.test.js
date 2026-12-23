import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('AR manager uses WebXR hit testing and real-world table scale', async () => {
  const source = await readFile(
    new URL('../src/ar/ARManager.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /requestSession\('immersive-ar'/);
  assert.match(source, /requestHitTestSource/);
  assert.match(source, /this\.tableScale = 0\.283/);
  assert.match(source, /this\.tableHeight = 0\.85/);
  assert.match(source, /this\.confirmed/);
});

test('AR manager does not fabricate a shared anchor identifier', async () => {
  const source = await readFile(
    new URL('../src/ar/ARManager.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /identifier: null/);
  assert.match(source, /shared: false/);
  assert.doesNotMatch(source, /crypto\.randomUUID|webxr-\$\{Date\.now\(\)\}/);
});

test('AR scene anchors table, balls, cue, and predictions together', async () => {
  const source = await readFile(
    new URL('../src/game/SnookerScene.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /const gameRoot = new THREE\.Group/);
  assert.match(source, /createTable\(gameRoot\)/);
  assert.match(source, /gameRoot\.add\(mesh\)/);
  assert.match(source, /gameRoot\.add\(cueMesh, opponentCue\)/);
  assert.match(source, /getTableGroup\(\)[\s\S]*return gameRoot/);
});
