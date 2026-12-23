import express from 'express';
import { createServer as createHttpServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Server as SocketServer } from 'socket.io';
import { RoomManager } from './RoomManager.js';
import { MatchManager } from './MatchManager.js';
import { registerSocketHandlers } from './socket.js';

export function createGameServer({
  staticDir = null,
  clientUrl = process.env.CLIENT_URL ?? '*',
} = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '25kb' }));

  const httpServer = createHttpServer(app);
  const io = new SocketServer(httpServer, {
    cors: {
      origin: clientUrl,
      methods: ['GET', 'POST'],
    },
  });
  const roomManager = new RoomManager();
  const matchManager = new MatchManager();

  const broadcastRoomList = () => {
    io.emit('room:list', roomManager.listPublicRooms());
  };
  registerSocketHandlers({
    io,
    roomManager,
    matchManager,
    broadcastRoomList,
  });

  app.get('/api/health', (_request, response) => {
    response.json({
      ok: true,
      service: 'snooker-legends-3d',
      rooms: roomManager.rooms.size,
    });
  });

  app.get('/api/rooms', (_request, response) => {
    response.json({ rooms: roomManager.listPublicRooms() });
  });

  if (staticDir) {
    app.use(express.static(staticDir));
    app.use((request, response, next) => {
      if (
        request.method !== 'GET'
        || request.path.startsWith('/api/')
        || request.path.startsWith('/socket.io/')
      ) {
        next();
        return;
      }
      response.sendFile(path.join(staticDir, 'index.html'));
    });
  }

  const tickInterval = setInterval(() => {
    roomManager.rooms.forEach((room) => {
      if (room.match?.frameStatus !== 'playing') return;
      const changed = matchManager.tick(room, 1 / 120);
      if (changed) {
        io.to(room.code).emit('match:state', matchManager.getPublicState(room));
      }
    });
  }, 1000 / 120);

  const stateInterval = setInterval(() => {
    roomManager.rooms.forEach((room) => {
      if (room.match?.frameStatus === 'playing') {
        io.to(room.code).emit('match:state', matchManager.getPublicState(room));
      }
    });
  }, 50);

  const cleanupInterval = setInterval(() => {
    roomManager.cleanupInactiveRooms();
    broadcastRoomList();
  }, 60 * 1000);

  return {
    app,
    httpServer,
    io,
    roomManager,
    matchManager,
    start(port = Number(process.env.PORT ?? 3001), host = '0.0.0.0') {
      return new Promise((resolve, reject) => {
        httpServer.once('error', reject);
        httpServer.listen(port, host, () => {
          httpServer.off('error', reject);
          resolve(httpServer.address());
        });
      });
    },
    stop() {
      clearInterval(tickInterval);
      clearInterval(stateInterval);
      clearInterval(cleanupInterval);
      io.close();
      return new Promise((resolve) => {
        if (!httpServer.listening) {
          resolve();
          return;
        }
        httpServer.close(resolve);
      });
    },
  };
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) {
  const projectRoot = path.resolve(path.dirname(currentFile), '../..');
  const staticDir = process.env.STATIC_DIR
    ? path.resolve(process.env.STATIC_DIR)
    : path.join(projectRoot, 'dist');
  const server = createGameServer({ staticDir });
  server.start().then((address) => {
    console.log(`SNOOKER LEGENDS server listening on ${address.address}:${address.port}`);
  }).catch((error) => {
    console.error('ไม่สามารถเริ่มเซิร์ฟเวอร์ได้', error);
    process.exitCode = 1;
  });
}
