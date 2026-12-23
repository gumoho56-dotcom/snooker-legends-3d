import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('mobile viewport does not disable zoom or use conflicting settings', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');

  assert.match(
    html,
    /<meta name="viewport" content="width=device-width, initial-scale=1\.0, maximum-scale=1\.0, user-scalable=no, viewport-fit=cover" \/>/,
  );
  assert.doesNotMatch(html, /minimum-scale\s*=/);
});

test('touch CSS protects game controls while preserving editable fields', async () => {
  const css = await readFile(
    new URL('../src/styles/global.css', import.meta.url),
    'utf8',
  );

  assert.match(css, /\.game-canvas\s*\{[^}]*touch-action:\s*none/s);
  assert.match(css, /button,\s*\.game-button\s*\{[^}]*touch-action:\s*manipulation/s);
  assert.match(css, /button,\s*\.game-button\s*\{[^}]*user-select:\s*none/s);
  assert.match(css, /input,[\s\S]*textarea,[\s\S]*\[contenteditable='true'\]\s*\{[^}]*user-select:\s*text/s);
});

test('application uses one click action handler with repeat protection', async () => {
  const source = await readFile(new URL('../src/app.js', import.meta.url), 'utf8');

  assert.match(source, /addEventListener\('click', handleAction\)/);
  assert.match(source, /installTouchGuard/);
  assert.doesNotMatch(source, /addEventListener\('touch(start|move|end)'/);
  assert.doesNotMatch(source, /addEventListener\('dblclick'/);
});

test('touch guard blocks repeated button clicks and browser gestures', async () => {
  const source = await readFile(
    new URL('../src/ui/TouchGuard.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /event\.detail > 1/);
  assert.match(source, /now - previous < repeatDelay/);
  assert.match(source, /stopImmediatePropagation/);
  assert.match(source, /gesturestart/);
  assert.match(source, /isEditableTarget/);
});
