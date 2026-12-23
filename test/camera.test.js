import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('AR manager requests rear camera only with exact facing mode', async () => {
  const source = await readFile(
    new URL('../src/ar/ARManager.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /getUserMedia\(constraints\)/);
  assert.match(source, /facingMode:\s*\{\s*exact:\s*'environment'/);
  assert.match(source, /audio:\s*false/);
  assert.match(source, /getCameraError/);
});

test('AR manager manages live video playback and track cleanup', async () => {
  const source = await readFile(
    new URL('../src/ar/ARManager.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /videoElement\.autoplay = true/);
  assert.match(source, /videoElement\.muted = true/);
  assert.match(source, /videoElement\.playsInline = true/);
  assert.match(source, /await this\.videoElement\.play\(\)/);
  assert.match(source, /track\.stop\(\)/);
  assert.match(source, /srcObject = null/);
});

test('game screen asks for camera permission before AR startup', async () => {
  const source = await readFile(
    new URL('../src/ui/GameScreen.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /อนุญาตให้เข้าถึงกล้อง/);
  assert.match(source, /อนุญาตและเปิดกล้อง/);
  assert.match(source, /requestRearCamera\(\)/);
  assert.match(source, /cameraPermission\.hidden = false/);
});
