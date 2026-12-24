import {
  applyShot,
  ballsAreMoving,
  cloneBalls,
  contactPointToSpin,
  createRack,
  normalizeAngle,
  SPOTS,
  stepPhysics,
} from '../../src/game/PhysicsCore.js';
import { evaluateShot } from './SnookerRules.js';

function safeNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function createMatchState(room) {
  return {
    id: `match-${room.code}-${Date.now()}`,
    frameStatus: 'playing',
    startedAt: Date.now(),
    turnIndex: 0,
    currentTarget: 'red',
    requiredColor: null,
    redsRemaining: 15,
    players: room.players.map((player) => ({
      id: player.id,
      name: player.name,
      score: 0,
      fouls: 0,
    })),
    balls: createRack(),
    shotInProgress: false,
    shotId: null,
    shotStart: null,
    shotEvents: [],
    firstContact: null,
    lastShotResult: null,
    aimStates: {},
    aimSequences: {},
    frameComplete: false,
    winnerId: null,
    updatedAt: Date.now(),
  };
}

function findFreeSpot(balls, spot) {
  const occupied = (candidate) => balls.some(
    (ball) => ball.active
      && Math.hypot(ball.x - candidate.x, ball.z - candidate.z) < 0.55,
  );
  if (!occupied(spot)) return spot;

  const fallbackSpots = [
    SPOTS.yellow,
    SPOTS.green,
    SPOTS.brown,
    SPOTS.blue,
    SPOTS.pink,
    SPOTS.black,
  ];
  const freeSpot = fallbackSpots.find((candidate) => !occupied(candidate));
  return freeSpot ?? spot;
}

export class MatchManager {
  constructor({ now = () => Date.now() } = {}) {
    this.now = now;
  }

  startMatch(room) {
    const match = createMatchState(room);
    room.match = match;
    room.status = 'playing';
    room.updatedAt = this.now();
    return match;
  }

  applyAim(room, playerId, aim) {
    const match = room.match;
    if (!match || match.frameStatus !== 'playing') return null;
    const currentPlayer = match.players[match.turnIndex];
    if (currentPlayer.id !== playerId) return null;
    const angle = normalizeAngle(safeNumber(aim.angle, 0));
    const sequence = safeNumber(aim.sequence, null);
    if (
      sequence !== null
      && sequence <= (match.aimSequences[playerId] ?? -1)
    ) {
      return null;
    }
    if (sequence !== null) {
      match.aimSequences[playerId] = sequence;
    }
    const power = Math.max(0.08, Math.min(1, safeNumber(aim.power, 0.5)));
    const pullDistance = Math.max(0, Math.min(1, safeNumber(aim.pullDistance, 0)));
    const contactPoint = {
      x: Math.max(0, Math.min(1, safeNumber(aim.contactPoint?.x, 0.5))),
      y: Math.max(0, Math.min(1, safeNumber(aim.contactPoint?.y, 0.5))),
    };
    const contactSpin = contactPointToSpin(contactPoint);
    const authoritativeSpin = {
      x: contactSpin.x,
      y: contactSpin.y,
    };
    match.aimStates[playerId] = {
      angle,
      power,
      spin: authoritativeSpin,
      pullDistance,
      preparing: Boolean(aim.preparing),
      contactPoint,
      sequence,
      timestamp: safeNumber(aim.timestamp, this.now()),
      updatedAt: this.now(),
    };
    match.updatedAt = this.now();
    return match.aimStates[playerId];
  }

  shoot(room, playerId, shot) {
    const match = room.match;
    if (!match || match.frameStatus !== 'playing') {
      return { ok: false, error: 'เกมยังไม่เริ่ม' };
    }
    const currentPlayer = match.players[match.turnIndex];
    if (currentPlayer.id !== playerId) {
      return { ok: false, error: 'ยังไม่ใช่ตาของคุณ' };
    }
    if (match.shotInProgress) {
      return { ok: false, error: 'ลูกกำลังเคลื่อนที่อยู่' };
    }

    const angle = normalizeAngle(safeNumber(shot.angle, 0));
    const power = Math.max(0.08, Math.min(1, safeNumber(shot.power, 0.5)));
    const pullDistance = Math.max(0, Math.min(1, safeNumber(shot.pullDistance, 0)));
    const contactPoint = {
      x: Math.max(0, Math.min(1, safeNumber(shot.contactPoint?.x, 0.5))),
      y: Math.max(0, Math.min(1, safeNumber(shot.contactPoint?.y, 0.5))),
    };
    const contactSpin = contactPointToSpin(contactPoint);
    const authoritativeSpin = {
      x: contactSpin.x,
      y: contactSpin.y,
    };
    const shotId = String(shot.shotId ?? `${Date.now()}-${playerId}`);
    if (match.shotId === shotId) {
      return { ok: false, error: 'คำสั่งแทงนี้ได้รับการประมวลผลแล้ว' };
    }

    match.shotId = shotId;
    match.shotStart = cloneBalls(match.balls);
    match.shotEvents = [];
    match.physicsEvents = [];
    match.firstContact = null;
    match.shotInProgress = true;
    match.lastShotResult = null;
    match.updatedAt = this.now();
    applyShot(match.balls, {
      angle,
      power,
      spin: authoritativeSpin,
      contactPoint,
    });
    match.aimStates[playerId] = {
      angle,
      power,
      spin: authoritativeSpin,
      pullDistance,
      preparing: false,
      contactPoint,
      updatedAt: this.now(),
    };

    return {
      ok: true,
      match,
      shot: {
        angle,
        power,
        spin: authoritativeSpin,
        pullDistance,
        contactPoint,
        shotId,
      },
    };
  }

  tick(room, dt = 1 / 120) {
    const match = room.match;
    if (!match || match.frameStatus !== 'playing' || !match.shotInProgress) {
      return null;
    }

    const events = stepPhysics(match.balls, dt);
    match.physicsEvents = events;
    events.forEach((event) => {
      match.shotEvents.push(event);
      if (event.type === 'ball-collision' && !match.firstContact) {
        match.firstContact = event.b === 'cue' ? event.a : event.b;
      }
    });

    if (!ballsAreMoving(match.balls)) {
      this.finishShot(room);
    }
    match.updatedAt = this.now();
    return match;
  }

  finishShot(room) {
    const match = room.match;
    if (!match || !match.shotInProgress) return null;

    const potEvents = match.shotEvents.filter((event) => event.type === 'pocket');
    const cueBallPotted = potEvents.some((event) => event.ballType === 'cue');
    const result = evaluateShot(match, {
      potEvents,
      firstContact: match.firstContact,
      cueBallPotted,
    });

    const currentPlayer = match.players[match.turnIndex];
    if (result.foul) {
      currentPlayer.fouls += 1;
      const opponentIndex = (match.turnIndex + 1) % match.players.length;
      match.players[opponentIndex].score += result.foulPoints;
    } else {
      currentPlayer.score += result.points;
    }

    match.redsRemaining = result.redsRemaining;
    match.currentTarget = result.nextTarget;
    match.turnIndex = result.nextTurn;
    match.frameComplete = result.frameComplete;

    if (match.frameComplete) {
      match.frameStatus = 'complete';
      const sorted = [...match.players].sort((a, b) => b.score - a.score);
      match.winnerId = sorted[0].score === sorted[1].score ? null : sorted[0].id;
      room.status = 'complete';
    }

    this.respotPottedColors(match, potEvents);
    this.restoreCueBall(match, cueBallPotted);

    match.lastShotResult = {
      ...result,
      playerId: currentPlayer.id,
      frameComplete: match.frameComplete,
      winnerId: match.winnerId,
      completedAt: this.now(),
    };
    match.shotInProgress = false;
    match.shotStart = null;
    match.shotEvents = [];
    match.physicsEvents = [];
    match.firstContact = null;
    match.updatedAt = this.now();
    return match.lastShotResult;
  }

  restoreCueBall(match, cueBallPotted) {
    if (!cueBallPotted) return;
    const cue = match.balls.find((ball) => ball.id === 'cue');
    if (!cue) return;
    cue.active = true;
    cue.x = -3.55;
    cue.z = 0;
    cue.velocity.x = 0;
    cue.velocity.z = 0;
    cue.spin.forward = 0;
    cue.spin.side = 0;
  }

  respotPottedColors(match, potEvents) {
    potEvents.forEach((event) => {
      if (event.ballType === 'red' || event.ballType === 'cue') return;
      const ball = match.balls.find((candidate) => candidate.id === event.ballId);
      if (!ball) return;
      const spot = findFreeSpot(match.balls, SPOTS[event.ballType]);
      ball.active = true;
      ball.x = spot.x;
      ball.z = spot.z;
      ball.velocity.x = 0;
      ball.velocity.z = 0;
    });
  }

  getPublicState(room) {
    if (!room.match) return null;
    return {
      id: room.match.id,
      frameStatus: room.match.frameStatus,
      startedAt: room.match.startedAt,
      turnIndex: room.match.turnIndex,
      currentTarget: room.match.currentTarget,
      requiredColor: room.match.requiredColor,
      redsRemaining: room.match.redsRemaining,
      players: room.match.players,
      balls: room.match.balls,
      shotInProgress: room.match.shotInProgress,
      shotId: room.match.shotId,
      aimStates: room.match.aimStates,
      lastShotResult: room.match.lastShotResult,
      frameComplete: room.match.frameComplete,
      winnerId: room.match.winnerId,
      physicsEvents: room.match.physicsEvents ?? [],
      updatedAt: room.match.updatedAt,
    };
  }
}
