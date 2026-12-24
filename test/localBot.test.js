import test from 'node:test';
import assert from 'node:assert/strict';
import { LocalMatchClient } from '../src/multiplayer/LocalMatchClient.js';
import { chooseBotShot } from '../src/game/BotAI.js';

test('local bot client starts a match without Socket.IO', () => {
  const client = new LocalMatchClient({
    playerName: 'ผู้เล่น',
    difficulty: 'normal',
    cueStyle: 'classic-wood',
  });
  const started = client.start();

  assert.equal(started.room.code, 'AI');
  assert.equal(started.room.players.length, 2);
  assert.equal(started.match.frameStatus, 'playing');
  assert.equal(started.match.players[0].id, 'human');
  assert.equal(started.match.players[1].id, 'bot');
  client.disconnect();
});

test('bot AI returns a real physics shot for a legal target', () => {
  const client = new LocalMatchClient({
    playerName: 'ผู้เล่น',
    difficulty: 'normal',
    cueStyle: 'classic-wood',
  });
  const started = client.start();
  const shot = chooseBotShot(started.match, 'normal');

  assert.ok(shot);
  assert.equal(Number.isFinite(shot.angle), true);
  assert.equal(shot.power >= 0.08 && shot.power <= 1, true);
  assert.equal(shot.contactPoint.x, 0.5);
  assert.equal(shot.contactPoint.y, 0.5);
  client.disconnect();
});
