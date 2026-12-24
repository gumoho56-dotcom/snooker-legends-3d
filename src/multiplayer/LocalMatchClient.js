import { MatchManager } from '../../server/src/MatchManager.js';
import { chooseBotShot } from '../game/BotAI.js';
import { getBotDifficulty } from '../game/BotDifficulty.js';
import {
  BotMatchStateMachine,
  BOT_MATCH_STATES,
} from '../game/BotMatchStateMachine.js';

export class LocalMatchClient {
  constructor({ playerName, difficulty, cueStyle }) {
    this.session = {
      playerId: 'human',
      reconnectToken: 'local-human',
      reconnected: false,
    };
    this.connected = true;
    this.listeners = new Map();
    this.matchManager = new MatchManager();
    this.stateMachine = new BotMatchStateMachine();
    this.difficulty = difficulty;
    this.botScheduled = false;
    this.botTimer = null;
    this.tickTimer = null;
    this.stateTimer = null;
    this.room = {
      code: 'AI',
      name: 'แมตช์กับบอท',
      isPublic: false,
      passwordHash: null,
      maxPlayers: 2,
      mode: '3d',
      clothColor: 'classic-green',
      cueStyle,
      status: 'playing',
      hostId: 'human',
      players: [
        {
          id: 'human',
          name: playerName,
          ready: true,
          connected: true,
          isHost: true,
        },
        {
          id: 'bot',
          name: 'AI BOT',
          ready: true,
          connected: true,
          isHost: false,
        },
      ],
      match: null,
      anchor: null,
      updatedAt: Date.now(),
    };
  }

  on(eventName, listener) {
    if (!this.listeners.has(eventName)) {
      this.listeners.set(eventName, new Set());
    }
    this.listeners.get(eventName).add(listener);
    return () => this.listeners.get(eventName)?.delete(listener);
  }

  emitLocal(eventName, payload) {
    this.listeners.get(eventName)?.forEach((listener) => listener(payload));
  }

  start() {
    const match = this.matchManager.startMatch(this.room);
    this.room.match = match;
    this.stateMachine.transition(BOT_MATCH_STATES.HUMAN_TURN);
    this.emitLocal('match:state-machine', {
      state: this.stateMachine.state,
    });
    this.startTickLoop();
    return {
      room: this.room,
      match: this.matchManager.getPublicState(this.room),
    };
  }

  sendAim(aim) {
    if (this.room.match?.players[this.room.match.turnIndex]?.id !== 'human') {
      return;
    }
    if (this.stateMachine.is(BOT_MATCH_STATES.HUMAN_TURN)) {
      this.stateMachine.transition(BOT_MATCH_STATES.HUMAN_AIMING);
    } else if (!this.stateMachine.is(BOT_MATCH_STATES.HUMAN_AIMING)) {
      return;
    }
    this.matchManager.applyAim(this.room, 'human', aim);
  }

  shoot(shot) {
    if (
      !this.stateMachine.is(BOT_MATCH_STATES.HUMAN_TURN)
      && !this.stateMachine.is(BOT_MATCH_STATES.HUMAN_AIMING)
    ) {
      return Promise.resolve({ ok: false, error: 'ยังไม่ใช่ตาของคุณ' });
    }
    if (this.stateMachine.is(BOT_MATCH_STATES.HUMAN_TURN)) {
      this.stateMachine.transition(BOT_MATCH_STATES.HUMAN_AIMING);
    }
    this.stateMachine.transition(BOT_MATCH_STATES.HUMAN_SHOOTING);
    this.stateMachine.transition(BOT_MATCH_STATES.WAITING_FOR_BALLS);
    const result = this.matchManager.shoot(this.room, 'human', shot);
    if (!result.ok) return Promise.resolve(result);
    this.emitLocal('match:shot', {
      playerId: 'human',
      shot: result.shot,
    });
    this.emitState();
    return Promise.resolve(result);
  }

  emitState() {
    const state = this.matchManager.getPublicState(this.room);
    this.emitLocal('match:state', state);
  }

  startTickLoop() {
    let lastStateTime = 0;
    this.tickTimer = setInterval(() => {
      const match = this.room.match;
      if (!match?.shotInProgress) {
        if (this.stateMachine.is(BOT_MATCH_STATES.WAITING_FOR_BALLS)) {
          this.stateMachine.transition(BOT_MATCH_STATES.VALIDATING_SHOT);
          this.resolveTurnState();
        }
        this.scheduleBotTurn();
        return;
      }
      this.matchManager.tick(this.room, 1 / 120);
      if (!match.shotInProgress) {
        this.stateMachine.transition(BOT_MATCH_STATES.VALIDATING_SHOT);
        this.resolveTurnState();
      }
      const now = performance.now();
      if (now - lastStateTime >= 50) {
        lastStateTime = now;
        this.emitState();
      }
    }, 8);
  }

  scheduleBotTurn() {
    const match = this.room.match;
    if (
      !match
      || match.frameStatus !== 'playing'
      || match.players[match.turnIndex]?.id !== 'bot'
      || this.botScheduled
    ) {
      return;
    }
    if (!this.stateMachine.is(BOT_MATCH_STATES.BOT_TURN)) return;
    this.botScheduled = true;
    const delay = getBotDifficulty(this.difficulty).thinkingMs;
    this.botTimer = setTimeout(() => this.runBotTurn(), delay);
  }

  runBotTurn() {
    this.botScheduled = false;
    const match = this.room.match;
    if (
      !match
      || match.frameStatus !== 'playing'
      || match.players[match.turnIndex]?.id !== 'bot'
    ) {
      return;
    }
    this.stateMachine.transition(BOT_MATCH_STATES.BOT_ANALYZING);
    const shot = chooseBotShot(match, this.difficulty);
    if (!shot) {
      this.stateMachine.transition(BOT_MATCH_STATES.BOT_TURN);
      this.scheduleBotTurn();
      return;
    }
    const aim = {
      angle: shot.angle,
      power: shot.power,
      pullDistance: shot.pullDistance,
      preparing: true,
      contactPoint: shot.contactPoint,
      spin: shot.spin,
    };
    this.matchManager.applyAim(this.room, 'bot', aim);
    this.stateMachine.transition(BOT_MATCH_STATES.BOT_AIMING);
    this.emitLocal('match:aim', {
      playerId: 'bot',
      aim,
    });
    setTimeout(() => {
      this.stateMachine.transition(BOT_MATCH_STATES.BOT_SHOOTING);
      this.stateMachine.transition(BOT_MATCH_STATES.WAITING_FOR_BALLS);
      const result = this.matchManager.shoot(this.room, 'bot', shot);
      if (!result.ok) return;
      this.emitLocal('match:shot', {
        playerId: 'bot',
        shot: result.shot,
      });
      this.emitState();
    }, 420);
  }

  resolveTurnState() {
    const match = this.room.match;
    if (match.frameStatus === 'complete') {
      this.stateMachine.transition(BOT_MATCH_STATES.MATCH_FINISHED);
    } else if (match.players[match.turnIndex]?.id === 'bot') {
      this.stateMachine.transition(BOT_MATCH_STATES.BOT_TURN);
    } else {
      this.stateMachine.transition(BOT_MATCH_STATES.HUMAN_TURN);
    }
    this.emitLocal('match:state-machine', {
      state: this.stateMachine.state,
    });
  }

  sendChat(message) {
    const chatMessage = {
      id: `local-${Date.now()}`,
      playerId: 'human',
      playerName: this.room.players[0].name,
      message: String(message).trim(),
      sentAt: Date.now(),
    };
    this.emitLocal('chat:message', chatMessage);
    return Promise.resolve({ ok: true, message: chatMessage });
  }

  publishAnchor() {
    return Promise.resolve({
      ok: false,
      error: 'โหมดบอทยังไม่รองรับ Shared AR Anchor',
    });
  }

  resolveAnchor() {
    return Promise.resolve({
      ok: false,
      error: 'โหมดบอทยังไม่รองรับ Shared AR Anchor',
    });
  }

  disconnect() {
    clearInterval(this.tickTimer);
    clearTimeout(this.botTimer);
    this.tickTimer = null;
    this.botTimer = null;
    this.connected = false;
  }
}
