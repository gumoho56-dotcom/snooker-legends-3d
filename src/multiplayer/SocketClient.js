import { io } from 'socket.io-client';

function readSession() {
  try {
    return {
      playerId: localStorage.getItem('snooker-player-id') ?? '',
      reconnectToken: localStorage.getItem('snooker-reconnect-token') ?? '',
    };
  } catch {
    return { playerId: '', reconnectToken: '' };
  }
}

function saveSession(session) {
  try {
    localStorage.setItem('snooker-player-id', session.playerId);
    localStorage.setItem('snooker-reconnect-token', session.reconnectToken);
  } catch {
    // The game remains usable when storage is unavailable.
  }
}

export class SocketClient {
  constructor({ serverUrl = import.meta.env.VITE_SERVER_URL ?? '' } = {}) {
    this.serverUrl = serverUrl;
    this.socket = null;
    this.session = readSession();
    this.connected = false;
    this.listeners = new Map();
    this.aimSequence = 0;
  }

  connect() {
    if (this.socket?.connected) {
      return Promise.resolve(this.session);
    }

    const auth = {
      playerId: this.session.playerId,
      reconnectToken: this.session.reconnectToken,
    };
    this.socket = io(this.serverUrl || undefined, {
      auth,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 500,
      reconnectionDelayMax: 3000,
    });

    this.socket.on('session', (session) => {
      this.session = session;
      saveSession(session);
      this.emitLocal('session', session);
    });
    this.socket.on('connect', () => {
      this.connected = true;
      this.emitLocal('connect');
    });
    this.socket.on('disconnect', (reason) => {
      this.connected = false;
      this.emitLocal('disconnect', reason);
    });
    this.socket.on('connect_error', (error) => {
      this.emitLocal('connect_error', error);
    });

    [
      'room:list',
      'room:state',
      'room:closed',
      'match:state',
      'match:aim',
      'match:shot',
      'chat:message',
      'anchor:state',
    ].forEach((eventName) => {
      this.socket.on(eventName, (payload) => this.emitLocal(eventName, payload));
    });

    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ')), 6000);
      this.socket.once('connect', () => {
        clearTimeout(timeout);
        resolve(this.session);
      });
      this.socket.once('connect_error', (error) => {
        clearTimeout(timeout);
        reject(error);
      });
    });
  }

  emitLocal(eventName, payload) {
    this.listeners.get(eventName)?.forEach((listener) => listener(payload));
  }

  on(eventName, listener) {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    this.listeners.get(eventName).add(listener);
    return () => this.listeners.get(eventName)?.delete(listener);
  }

  emitAck(eventName, payload = {}) {
    return new Promise((resolve, reject) => {
      if (!this.socket?.connected) {
        reject(new Error('ยังไม่ได้เชื่อมต่อเซิร์ฟเวอร์'));
        return;
      }
      const timeout = setTimeout(
        () => reject(new Error('เซิร์ฟเวอร์ตอบกลับช้าเกินไป')),
        5000,
      );
      this.socket.emit(eventName, payload, (response) => {
        clearTimeout(timeout);
        resolve(response ?? { ok: false, error: 'เซิร์ฟเวอร์ไม่ตอบกลับ' });
      });
    });
  }

  createRoom(payload) {
    return this.emitAck('room:create', payload);
  }

  joinRoom(payload) {
    return this.emitAck('room:join', payload);
  }

  listRooms() {
    return this.emitAck('room:list');
  }

  ready(ready) {
    return this.emitAck('room:ready', { ready });
  }

  startMatch() {
    return this.emitAck('room:start');
  }

  leaveRoom() {
    return this.emitAck('room:leave');
  }

  closeRoom() {
    return this.emitAck('room:close');
  }

  sendAim(aim) {
    this.socket?.emit('match:aim', {
      ...aim,
      sequence: ++this.aimSequence,
      timestamp: Date.now(),
    });
  }

  shoot(shot) {
    return this.emitAck('match:shoot', shot);
  }

  sendChat(message) {
    return this.emitAck('chat:send', { message });
  }

  publishAnchor(anchor) {
    return this.emitAck('anchor:publish', anchor);
  }

  resolveAnchor() {
    return this.emitAck('anchor:resolve');
  }

  disconnect() {
    this.socket?.disconnect();
    this.socket = null;
    this.connected = false;
  }
}
