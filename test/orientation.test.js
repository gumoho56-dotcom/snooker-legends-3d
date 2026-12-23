import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('orientation manager uses supported Screen Orientation API', async () => {
  const source = await readFile(
    new URL('../src/ui/OrientationManager.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /orientation\.lock\('landscape'\)/);
  assert.match(source, /orientation\?\.unlock/);
  assert.match(source, /isPortrait/);
});

test('portrait fallback instruction is present in Thai', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

  assert.match(html, /กรุณาหมุนอุปกรณ์เป็นแนวนอน/);
  assert.match(html, /กำลังเตรียมสนามสนุกเกอร์ 3 มิติ/);
});

test('orientation is requested immediately during application bootstrap', async () => {
  const source = await readFile(
    new URL('../src/app.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /void orientationManager\.startImmediately\(\)/);
  assert.doesNotMatch(source, /orientationManager\.leaveGameplay\(\)/);
});

test('landscape CSS prioritizes game table and controls', async () => {
  const css = await readFile(
    new URL('../src/styles/screens.css', import.meta.url),
    'utf8',
  );

  assert.match(css, /@media \(orientation: landscape\)/);
  assert.match(css, /width:\s*clamp\(238px,\s*27vw,\s*320px\)/);
  assert.match(css, /safe-area-inset-left/);
});
