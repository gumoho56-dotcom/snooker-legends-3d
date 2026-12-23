import { randomBytes } from 'node:crypto';

function validText(value, maxLength = 24) {
  return typeof value === 'string'
    && value.trim().length > 0
    && value.trim().length <= maxLength;
}

function validCode(value) {
  return /^SN-\d{4}$/.test(String(value ?? '').trim().toUpperCase());
}

function safeAck(ack, response) {
  if (typeof ack === 'function') ack(response);
}

function errorResponse(message) {
  return { ok: false, error: message };
}

export function registerSocketHandlers({
  io,
  roomManager,
  matchManager,
  broadcastRoomList,
}) {
  io.on('connection', (socket) => {
    const auth = socket.handshake.auth ?? {};
    let reconnect = roomManager.getRoomByReconnectToken(auth.reconnectToken);
    let playerId = String(auth.playerId ?? '').trim();
    let reconnectToken = String(auth.reconnectToken ?? '').trim();

    if (reconnect) {
      playerId = playerId || reconnect.player.id;
      reconnect.player.connected = true;
      socket.data.roomCode = reconnect.room.code;
      socket.data.playerId = playerId;
      socket.data.reconnectToken = reconnectToken;
      socket.join(reconnect.room.code);
      socket.emit('session', {
        playerId,
        reconnectToken,
        reconnected: true,
      });
      socket.emit('room:state', roomManager.getRoomState(reconnect.room));
      if (reconnect.room.match) {
        socket.emit('match:state', matchManager.getPublicState(reconnect.room));
      }
    } else {
      playerId = playerId || randomBytes(12).toString('hex');
      reconnectToken = reconnectToken || randomBytes(24).toString('base64url');
      socket.data.playerId = playerId;
      socket.data.reconnectToken = reconnectToken;
      socket.emit('session', {
        playerId,
        reconnectToken,
        reconnected: false,
      });
    }

    socket.on('room:create', (payload = {}, ack) => {
      try {
        if (!validText(payload.roomName, 24)) {
          safeAck(ack, errorResponse('กรุณากรอกชื่อห้อง'));
          return;
        }
        const room = roomManager.createRoom(payload, {
          id: socket.data.playerId,
          name: validText(payload.playerName, 24)
            ? payload.playerName.trim()
            : 'ผู้เล่น',
          reconnectToken: socket.data.reconnectToken,
        });
        socket.data.roomCode = room.code;
        socket.join(room.code);
        safeAck(ack, {
          ok: true,
          room: roomManager.getRoomState(room),
          playerId: socket.data.playerId,
          reconnectToken: socket.data.reconnectToken,
        });
        socket.emit('room:state', roomManager.getRoomState(room));
        broadcastRoomList();
      } catch (error) {
        safeAck(ack, errorResponse(error.message || 'ไม่สามารถสร้างห้องได้'));
      }
    });

    socket.on('room:join', (payload = {}, ack) => {
      const code = String(payload.code ?? '').trim().toUpperCase();
      if (!validCode(code)) {
        safeAck(ack, errorResponse('รูปแบบรหัสห้องไม่ถูกต้อง ตัวอย่าง SN-4821'));
        return;
      }

      const result = roomManager.joinRoom(code, payload.password, {
        id: socket.data.playerId,
        name: validText(payload.playerName, 24)
          ? payload.playerName.trim()
          : 'ผู้เล่น',
        reconnectToken: socket.data.reconnectToken,
      });
      if (!result.ok) {
        safeAck(ack, errorResponse(result.error));
        return;
      }

      socket.data.roomCode = code;
      socket.join(code);
      safeAck(ack, {
        ok: true,
        room: roomManager.getRoomState(result.room),
        playerId: socket.data.playerId,
        reconnectToken: socket.data.reconnectToken,
      });
      io.to(code).emit('room:state', roomManager.getRoomState(result.room));
      broadcastRoomList();
    });

    socket.on('room:list', (_payload = {}, ack) => {
      safeAck(ack, {
        ok: true,
        rooms: roomManager.listPublicRooms(),
      });
    });

    socket.on('room:ready', (payload = {}, ack) => {
      const code = socket.data.roomCode;
      const room = roomManager.setReady(code, socket.data.playerId, payload.ready);
      if (!room) {
        safeAck(ack, errorResponse('ไม่พบห้องหรือผู้เล่น'));
        return;
      }
      safeAck(ack, { ok: true, room: roomManager.getRoomState(room) });
      io.to(code).emit('room:state', roomManager.getRoomState(room));
      broadcastRoomList();
    });

    socket.on('room:start', (_payload = {}, ack) => {
      const code = socket.data.roomCode;
      const result = roomManager.startMatch(code, socket.data.playerId);
      if (!result.ok) {
        safeAck(ack, errorResponse(result.error));
        return;
      }
      const match = matchManager.startMatch(result.room);
      safeAck(ack, {
        ok: true,
        room: roomManager.getRoomState(result.room),
        match: matchManager.getPublicState(result.room),
      });
      io.to(code).emit('room:state', roomManager.getRoomState(result.room));
      io.to(code).emit('match:state', matchManager.getPublicState(result.room));
      broadcastRoomList();
    });

    socket.on('room:leave', (_payload = {}, ack) => {
      const code = socket.data.roomCode;
      const room = roomManager.leaveRoom(code, socket.data.playerId);
      if (!room) {
        safeAck(ack, errorResponse('ไม่พบห้อง'));
        return;
      }
      socket.leave(code);
      socket.data.roomCode = null;
      safeAck(ack, { ok: true });
      if (room.status !== 'closed') {
        io.to(code).emit('room:state', roomManager.getRoomState(room));
      }
      broadcastRoomList();
    });

    socket.on('room:close', (_payload = {}, ack) => {
      const code = socket.data.roomCode;
      const room = roomManager.closeRoom(code, socket.data.playerId);
      if (!room) {
        safeAck(ack, errorResponse('เฉพาะเจ้าของห้องเท่านั้นที่ปิดห้องได้'));
        return;
      }
      io.to(code).emit('room:closed', { code });
      safeAck(ack, { ok: true });
      broadcastRoomList();
    });

    socket.on('match:aim', (payload = {}) => {
      const code = socket.data.roomCode;
      const room = roomManager.getRoom(code);
      if (!room) return;
      const aim = matchManager.applyAim(room, socket.data.playerId, payload);
      if (!aim) return;
      socket.to(code).emit('match:aim', {
        playerId: socket.data.playerId,
        aim,
      });
    });

    socket.on('match:shoot', (payload = {}, ack) => {
      const code = socket.data.roomCode;
      const room = roomManager.getRoom(code);
      if (!room) {
        safeAck(ack, errorResponse('ไม่พบห้อง'));
        return;
      }
      const result = matchManager.shoot(room, socket.data.playerId, payload);
      if (!result.ok) {
        safeAck(ack, errorResponse(result.error));
        return;
      }
      safeAck(ack, { ok: true, shot: result.shot });
      io.to(code).emit('match:shot', {
        playerId: socket.data.playerId,
        shot: result.shot,
      });
      io.to(code).emit('match:state', matchManager.getPublicState(room));
    });

    socket.on('chat:send', (payload = {}, ack) => {
      const code = socket.data.roomCode;
      const room = roomManager.getRoom(code);
      if (!room || !validText(payload.message, 180)) {
        safeAck(ack, errorResponse('ข้อความต้องมีความยาว 1-180 ตัวอักษร'));
        return;
      }
      const player = room.players.find((candidate) => candidate.id === socket.data.playerId);
      if (!player) {
        safeAck(ack, errorResponse('คุณไม่ได้อยู่ในห้องนี้'));
        return;
      }
      const message = {
        id: randomBytes(8).toString('hex'),
        playerId: player.id,
        playerName: player.name,
        message: payload.message.trim(),
        sentAt: Date.now(),
      };
      io.to(code).emit('chat:message', message);
      safeAck(ack, { ok: true, message });
    });

    socket.on('anchor:publish', (payload = {}, ack) => {
      const code = socket.data.roomCode;
      const anchor = roomManager.updateAnchor(code, socket.data.playerId, payload);
      if (!anchor) {
        safeAck(ack, errorResponse('เฉพาะเจ้าของห้องเท่านั้นที่บันทึกจุดยึดได้'));
        return;
      }
      io.to(code).emit('anchor:state', anchor);
      safeAck(ack, { ok: true, anchor });
    });

    socket.on('anchor:resolve', (_payload = {}, ack) => {
      const code = socket.data.roomCode;
      const room = roomManager.getRoom(code);
      if (!room?.anchor) {
        safeAck(ack, errorResponse('ยังไม่มีจุดยึดที่เผยแพร่'));
        return;
      }
      safeAck(ack, { ok: true, anchor: room.anchor });
    });

    socket.on('disconnect', () => {
      const code = socket.data.roomCode;
      if (!code) return;
      const room = roomManager.markDisconnected(code, socket.data.playerId);
      if (room) {
        io.to(code).emit('room:state', roomManager.getRoomState(room));
      }
    });
  });
}
