import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('mode screen has online and bot setup with four difficulties', async () => {
  const source = await readFile(
    new URL('../src/ui/ModeScreens.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /renderOnlineModeScreen/);
  assert.match(source, /renderBotSetupScreen/);
  assert.match(source, /\['easy', 'ง่าย'/);
  assert.match(source, /\['normal', 'ปานกลาง'/);
  assert.match(source, /\['hard', 'ยาก'/);
  assert.match(source, /\['expert', 'เซียน'/);
});

test('application routes main menu actions to online and bot screens', async () => {
  const source = await readFile(
    new URL('../src/app.js', import.meta.url),
    'utf8',
  );

  assert.match(source, /action === 'online'/);
  assert.match(source, /action === 'bot'/);
  assert.match(source, /openBotMatch\(getInstantBotConfig\(\)\)/);
  assert.match(source, /renderOnlineModeScreen/);
  assert.match(source, /renderBotSetupScreen/);
});
