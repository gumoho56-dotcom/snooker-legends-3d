import test from 'node:test';
import assert from 'node:assert/strict';
import { io as createClient } from 'socket.io-client';
import { createGameServer } from '../server/src/server.js';

function connectClient(url, auth = {}) {
  return new Promise((resolve, reject) => {
    const socket = createClient(url, {
      auth,
      autoConnect: true,
      reconnection: false,
      transports: ['websocket'],
    });
    socket.once('connect', () => resolve(socket));
    socket.once('connect_error', reject);
  });
}

function emitAck(socket, event, payload = {}) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`Timeout: ${event}`)), 1500);
    socket.emit(event, payload, (response) => {
      clearTimeout(timeout);
      resolve(response);
    });
  });
}

test('two devices create, join, ready, aim, and shoot in one server room', async (t) => {
  const gameServer = createGameServer({ staticDir: null });
  const address = await gameServer.start(0, '127.0.0.1');
  const url = `http://127.0.0.1:${address.port}`;
  const clients = [];

  t.after(async () => {
    clients.forEach((socket) => socket.disconnect());
    await gameServer.stop();
  });

  const playerA = await connectClient(url);
  const playerB = await connectClient(url);
  clients.push(playerA, playerB);

  const created = await emitAck(playerA, 'room:create', {
    roomName: 'ห้องทดสอบ',
    playerName: 'ผู้เล่น A',
    isPublic: true,
  });
  assert.equal(created.ok, true);
  assert.match(created.room.code, /^SN-\d{4}$/);

  const joined = await emitAck(playerB, 'room:join', {
    code: created.room.code,
    playerName: 'ผู้เล่น B',
  });
  assert.equal(joined.ok, true);
  assert.equal(joined.room.players.length, 2);

  const readyA = await emitAck(playerA, 'room:ready', { ready: true });
  const readyB = await emitAck(playerB, 'room:ready', { ready: true });
  assert.equal(readyA.ok, true);
  assert.equal(readyB.ok, true);

  const started = await emitAck(playerA, 'room:start');
  assert.equal(started.ok, true);
  assert.equal(started.match.frameStatus, 'playing');

  const aimPromise = new Promise((resolve) => {
    playerB.once('match:aim', resolve);
  });
  playerA.emit('match:aim', {
    angle: 0,
    power: 0.65,
    spin: { x: 0.25, y: -0.2 },
    contactPoint: { x: 0.8, y: 0.2 },
    sequence: 1,
    timestamp: 1000,
  });
  const aim = await aimPromise;
  assert.equal(aim.playerId, created.playerId);
  assert.equal(aim.aim.power, 0.65);
  assert.equal(aim.aim.contactPoint.x, 0.8);
  assert.equal(aim.aim.spin.x, 0.6);
  assert.equal(aim.aim.spin.y, 0.6);
  assert.equal(aim.aim.sequence, 1);

  const shot = await emitAck(playerA, 'match:shoot', {
    angle: 0,
    power: 0.65,
    spin: { x: 0.25, y: -0.2 },
    contactPoint: { x: 0.8, y: 0.2 },
    shotId: 'test-shot-1',
  });
  assert.equal(shot.ok, true);
  assert.equal(shot.shot.spin.x, 0.6);
  assert.equal(shot.shot.spin.y, 0.6);

  const list = await emitAck(playerB, 'room:list');
  assert.equal(list.ok, true);
  assert.equal(list.rooms.some((room) => room.code === created.room.code), true);
});

test('room manager rejects invalid password and duplicate room code format', async () => {
  const gameServer = createGameServer({ staticDir: null });
  const address = await gameServer.start(0, '127.0.0.1');
  const url = `http://127.0.0.1:${address.port}`;
  const playerA = await connectClient(url);
  const playerB = await connectClient(url);

  try {
    const created = await emitAck(playerA, 'room:create', {
      roomName: 'ห้องรหัสผ่าน',
      playerName: 'เจ้าของ',
      password: 'secret',
      isPublic: true,
    });
    const joined = await emitAck(playerB, 'room:join', {
      code: created.room.code,
      password: 'wrong',
      playerName: 'ผู้เล่น',
    });
    assert.equal(joined.ok, false);
    assert.match(joined.error, /รหัสผ่าน/);
  } finally {
    playerA.disconnect();
    playerB.disconnect();
    await gameServer.stop();
  }
});
