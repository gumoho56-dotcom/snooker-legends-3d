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
  assert.match(source, /onCameraActive\(true, 'xr'\)/);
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
  assert.match(source, /room\.mode === 'ar'/);
  assert.match(source, /getCameraPermissionState\(\)/);
});

test('active camera view is fullscreen and contains only the center dot overlay', async () => {
  const html = await readFile(
    new URL('../index.html', import.meta.url),
    'utf8',
  );
  const source = await readFile(
    new URL('../src/ui/GameScreen.js', import.meta.url),
    'utf8',
  );
  const css = await readFile(
    new URL('../src/styles/screens.css', import.meta.url),
    'utf8',
  );

  assert.match(source, /data-camera-active/);
  assert.match(source, /class="ar-center-dot"/);
  assert.match(source, /data-ar-hand-grip/);
  assert.match(source, /data-ar-power-meter/);
  assert.match(source, /data-ar-place-camera/);
  assert.match(source, /data-ar-reposition-camera/);
  assert.match(css, /\.ar-camera-active\s*\{[^}]*position:\s*fixed/s);
  assert.match(css, /\.ar-camera-active\s*\{[^}]*inset:\s*0/s);
  assert.match(css, /\.ar-camera-video\s*\{[^}]*object-fit:\s*cover/s);
  assert.match(css, /\.ar-center-dot\s*\{[^}]*left:\s*50%[^}]*top:\s*50%[^}]*transform:\s*translate\(-50%, -50%\)/s);
  assert.match(css, /\.ar-camera-active\.xr-active\s*\{\s*background:\s*transparent/s);
  assert.match(css, /\.ar-camera-controls\s*\{[^}]*pointer-events:\s*auto/s);
  assert.match(css, /\.ar-hand-grip\s*\{[^}]*pointer-events:\s*auto/s);
  assert.match(css, /\.ar-camera-active \.game-canvas\s*\{[^}]*pointer-events:\s*none/s);
});
