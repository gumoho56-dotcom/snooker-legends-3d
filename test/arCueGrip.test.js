import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('fullscreen AR uses the shared drag controller for cue grip', async () => {
  const source = await readFile(
    new URL('../src/ui/GameScreen.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /dragZones = \[cueDragZone, arHandGrip\]/);
  assert.match(source, /handleCueDragDown/);
  assert.match(source, /handleCueDragUp/);
  assert.match(source, /releaseCueShot/);
  assert.match(source, /scene\.animateCueStrike/);
});

test('scene render canvas can move into the fullscreen camera overlay', async () => {
  const source = await readFile(
    new URL('../src/game/SnookerScene.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /function setRenderStage/);
  assert.match(source, /resizeObserver\.unobserve\(stage\)/);
  assert.match(source, /setRenderStage,/);
});

test('AR manager stops video stream before XR session and keeps camera active', async () => {
  const source = await readFile(
    new URL('../src/ar/ARManager.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /stopCamera\(false\)/);
  assert.match(source, /onCameraActive\(true, 'xr'\)/);
  assert.match(source, /this\.cameraStream\?\.getTracks\(\)\.forEach\(\(track\) => track\.stop\(\)\)/);
});

test('cue model contains tip, ferrule, shaft, joint, and butt', async () => {
  const source = await readFile(
    new URL('../src/game/SnookerScene.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /tip\.name = 'cue-tip'/);
  assert.match(source, /ferrule\.name = 'cue-ferrule'/);
  assert.match(source, /shaft\.name = 'cue-shaft'/);
  assert.match(source, /joint\.name = 'cue-joint'/);
  assert.match(source, /handle\.name = 'cue-butt'/);
});
