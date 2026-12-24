import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const requiredButtons = [
  'เล่นออนไลน์กับเพื่อน',
  'เล่นกับบอท',
];

const removedButtons = [
  'เล่นเกม',
  'สร้างห้อง',
  'เข้าร่วมห้อง',
  'ฝึกซ้อม',
];

test('main menu contains every required Thai action', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  for (const label of requiredButtons) {
    assert.match(html, new RegExp(label));
  }
});

test('main menu has only two primary action buttons', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const primaryButtons = html.match(/class="menu-button(?: featured)?"/g) ?? [];

  assert.equal(primaryButtons.length, 2);
  for (const label of removedButtons) {
    assert.doesNotMatch(html, new RegExp(`<b>${label}</b>`));
  }
});

test('menu uses a procedural Three.js table preview', async () => {
  const source = await readFile(
    new URL('../src/three/TablePreview.js', import.meta.url),
    'utf8',
  );
  assert.match(source, /from 'three'/);
  assert.match(source, /createTablePreview/);
  assert.match(source, /new THREE\.WebGLRenderer/);
});
