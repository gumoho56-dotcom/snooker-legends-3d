import {
  randomBytes,
  randomInt,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, storedHash) {
  if (!storedHash) return true;
  const [salt, expected] = storedHash.split(':');
  if (!salt || !expected) return false;
  const actual = scryptSync(password, salt, 64);
  const expectedBuffer = Buffer.from(expected, 'hex');
  return actual.length === expectedBuffer.length
    && timingSafeEqual(actual, expectedBuffer);
}

function sanitizeName(value, fallback) {
  const name = String(value ?? '').trim().replace(/\s+/g, ' ').slice(0, 24);
  return name || fallback;
}

function sanitizeRoomName(value) {
  return sanitizeName(value, 'ห้องสนุกเกอร์');
}

function sanitizePlayerName(value) {
  return sanitizeName(value, 'ผู้เล่น');
}

export class RoomManager {
  constructor({ ttlMs = 30 * 60 * 1000, now = () => Date.now() } = {}) {
    this.rooms = new Map();
    this.ttlMs = ttlMs;
    this.now = now;
  }

  generateCode() {
    for (let attempt = 0; attempt < 100; attempt += 1) {
      const code = `SN-${randomInt(1000, 10000)}`;
      if (!this.rooms.has(code)) {
        return code;
      }
    }
    throw new Error('ไม่สามารถสร้างรหัสห้องที่ไม่ซ้ำได้');
  }

  createRoom(payload, host) {
    const code = this.generateCode();
    const password = String(payload.password ?? '').trim();
    const room = {
      code,
      name: sanitizeRoomName(payload.roomName),
      isPublic: payload.isPublic !== false,
      passwordHash: password ? hashPassword(password) : null,
      maxPlayers: 2,
      mode: payload.mode === 'ar' ? 'ar' : '3d',
      clothColor: String(payload.clothColor ?? 'classic-green'),
      cueStyle: String(payload.cueStyle ?? 'classic-wood'),
      status: 'waiting',
      hostId: host.id,
      players: [],
      match: null,
      anchor: null,
      createdAt: this.now(),
      updatedAt: this.now(),
      expiresAt: this.now() + this.ttlMs,
    };

    room.players.push({
      id: host.id,
      name: sanitizePlayerName(host.name),
      ready: false,
      connected: true,
      isHost: true,
      reconnectToken: host.reconnectToken,
    });

    this.rooms.set(code, room);
    return room;
  }

  getRoom(code) {
    const normalizedCode = String(code ?? '').trim().toUpperCase();
    return this.rooms.get(normalizedCode) ?? null;
  }

  getRoomByPlayer(playerId) {
    for (const room of this.rooms.values()) {
      if (room.players.some((player) => player.id === playerId)) {
        return room;
      }
    }
    return null;
  }

  getRoomByReconnectToken(token) {
    if (!token) return null;
    for (const room of this.rooms.values()) {
      const player = room.players.find((candidate) => candidate.reconnectToken === token);
      if (player) {
        return { room, player };
      }
    }
    return null;
  }

  joinRoom(code, password, player) {
    const room = this.getRoom(code);
    if (!room) {
      return { ok: false, error: 'ไม่พบห้องนี้หรือห้องหมดอายุแล้ว' };
    }
    if (room.status === 'closed') {
      return { ok: false, error: 'ห้องนี้ปิดแล้ว' };
    }
    if (room.match?.frameStatus === 'playing') {
      return { ok: false, error: 'เกมกำลังเล่นอยู่ ไม่สามารถเข้าร่วมห้องได้' };
    }
    if (room.players.length >= room.maxPlayers) {
      return { ok: false, error: 'ห้องเต็มแล้ว' };
    }
    if (!verifyPassword(String(password ?? ''), room.passwordHash)) {
      return { ok: false, error: 'รหัสผ่านห้องไม่ถูกต้อง' };
    }

    const existing = room.players.find((candidate) => candidate.id === player.id);
    if (existing) {
      existing.connected = true;
      existing.reconnectToken = player.reconnectToken;
      this.touch(room);
      return { ok: true, room, player: existing };
    }

    const joinedPlayer = {
      id: player.id,
      name: sanitizePlayerName(player.name),
      ready: false,
      connected: true,
      isHost: false,
      reconnectToken: player.reconnectToken,
    };
    room.players.push(joinedPlayer);
    this.touch(room);
    this.updateStatus(room);
    return { ok: true, room, player: joinedPlayer };
  }

  reconnectPlayer(token, socketPlayerId) {
    const match = this.getRoomByReconnectToken(token);
    if (!match) return null;
    match.player.id = socketPlayerId;
    match.player.connected = true;
    this.touch(match.room);
    return match;
  }

  setReady(code, playerId, ready) {
    const room = this.getRoom(code);
    const player = room?.players.find((candidate) => candidate.id === playerId);
    if (!room || !player) return null;
    player.ready = Boolean(ready);
    this.touch(room);
    this.updateStatus(room);
    return room;
  }

  startMatch(code, playerId) {
    const room = this.getRoom(code);
    if (!room) return { ok: false, error: 'ไม่พบห้องนี้' };
    if (room.hostId !== playerId) {
      return { ok: false, error: 'เฉพาะเจ้าของห้องเท่านั้นที่เริ่มเกมได้' };
    }
    if (room.players.length !== 2 || room.players.some((player) => !player.ready)) {
      return { ok: false, error: 'ผู้เล่นทั้งสองคนต้องกดพร้อมก่อนเริ่มเกม' };
    }
    room.status = 'playing';
    this.touch(room);
    return { ok: true, room };
  }

  leaveRoom(code, playerId) {
    const room = this.getRoom(code);
    if (!room) return null;
    const playerIndex = room.players.findIndex((player) => player.id === playerId);
    if (playerIndex < 0) return room;

    room.players.splice(playerIndex, 1);
    if (room.players.length === 0) {
      room.status = 'closed';
      this.rooms.delete(room.code);
      return room;
    }

    if (room.hostId === playerId) {
      room.hostId = room.players[0].id;
      room.players[0].isHost = true;
    }
    room.match = null;
    room.status = 'waiting';
    this.touch(room);
    return room;
  }

  markDisconnected(code, playerId) {
    const room = this.getRoom(code);
    const player = room?.players.find((candidate) => candidate.id === playerId);
    if (!room || !player) return null;
    player.connected = false;
    room.updatedAt = this.now();
    return room;
  }

  closeRoom(code, playerId) {
    const room = this.getRoom(code);
    if (!room || room.hostId !== playerId) return null;
    room.status = 'closed';
    room.updatedAt = this.now();
    this.rooms.delete(code);
    return room;
  }

  updateAnchor(code, playerId, anchor) {
    const room = this.getRoom(code);
    if (!room || room.hostId !== playerId) return null;
    room.anchor = {
      provider: String(anchor.provider ?? 'webxr-local'),
      identifier: String(anchor.identifier ?? ''),
      status: String(anchor.status ?? 'created'),
      position: anchor.position ?? null,
      rotation: anchor.rotation ?? null,
      scale: anchor.scale ?? null,
      shared: anchor.shared ?? false,
      persistent: anchor.persistent ?? false,
      tableScale: anchor.tableScale ?? null,
      tableHeight: anchor.tableHeight ?? null,
      tableDimensions: anchor.tableDimensions ?? null,
      locked: anchor.locked ?? false,
      updatedAt: this.now(),
    };
    this.touch(room);
    return room.anchor;
  }

  listPublicRooms() {
    return [...this.rooms.values()]
      .filter((room) => room.isPublic && room.status !== 'closed')
      .map((room) => this.toPublicRoom(room))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  }

  toPublicRoom(room) {
    return {
      code: room.code,
      name: room.name,
      hostName: room.players.find((player) => player.id === room.hostId)?.name ?? 'เจ้าของห้อง',
      status: room.status,
      playerCount: room.players.length,
      maxPlayers: room.maxPlayers,
      passwordRequired: Boolean(room.passwordHash),
      mode: room.mode,
      clothColor: room.clothColor,
      cueStyle: room.cueStyle,
      updatedAt: room.updatedAt,
    };
  }

  getRoomState(room) {
    return {
      code: room.code,
      name: room.name,
      isPublic: room.isPublic,
      passwordRequired: Boolean(room.passwordHash),
      maxPlayers: room.maxPlayers,
      mode: room.mode,
      clothColor: room.clothColor,
      cueStyle: room.cueStyle,
      status: room.status,
      hostId: room.hostId,
      players: room.players.map((player) => ({
        id: player.id,
        name: player.name,
        ready: player.ready,
        connected: player.connected,
        isHost: player.id === room.hostId,
      })),
      anchor: room.anchor,
      match: room.match ? room.match : null,
      updatedAt: room.updatedAt,
    };
  }

  touch(room) {
    room.updatedAt = this.now();
    room.expiresAt = this.now() + this.ttlMs;
  }

  updateStatus(room) {
    if (room.status === 'playing') return;
    if (room.players.length < 2) {
      room.status = 'waiting';
    } else if (room.players.every((player) => player.ready)) {
      room.status = 'ready';
    } else {
      room.status = 'full';
    }
  }

  cleanupInactiveRooms() {
    const now = this.now();
    for (const [code, room] of this.rooms) {
      if (room.expiresAt <= now || room.status === 'closed') {
        this.rooms.delete(code);
      }
    }
  }
}
