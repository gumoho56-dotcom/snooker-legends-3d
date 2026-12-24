import {
  POCKETS,
  TABLE,
  predictTrajectory,
} from './PhysicsCore.js';
import { getBotDifficulty } from './BotDifficulty.js';

function distancePointToSegment(point, start, end) {
  const dx = end.x - start.x;
  const dz = end.z - start.z;
  const lengthSquared = dx * dx + dz * dz;
  if (lengthSquared <= 0.000001) {
    return Math.hypot(point.x - start.x, point.z - start.z);
  }
  const t = Math.max(
    0,
    Math.min(
      1,
      ((point.x - start.x) * dx + (point.z - start.z) * dz)
        / lengthSquared,
    ),
  );
  return Math.hypot(
    point.x - (start.x + dx * t),
    point.z - (start.z + dz * t),
  );
}

function hasObstacle(cue, contact, target, balls) {
  return balls.some((ball) => {
    if (!ball.active || ball.id === cue.id || ball.id === target.id) return false;
    return distancePointToSegment(ball, cue, contact)
      < TABLE.ballRadius * 2.05;
  });
}

function targetTypeForMatch(match) {
  if (match.currentTarget === 'red') return 'red';
  if (match.currentTarget === 'color') {
    return match.requiredColor
      ?? ['yellow', 'green', 'brown', 'blue', 'pink', 'black']
        .find((type) => match.balls.some(
          (ball) => ball.active && ball.type === type,
        ));
  }
  return match.currentTarget;
}

function generateCandidate(balls, cue, target, pocket, difficulty) {
  const targetToPocketX = pocket.x - target.x;
  const targetToPocketZ = pocket.z - target.z;
  const targetToPocketLength = Math.hypot(
    targetToPocketX,
    targetToPocketZ,
  ) || 1;
  const targetDirection = {
    x: targetToPocketX / targetToPocketLength,
    z: targetToPocketZ / targetToPocketLength,
  };
  const contact = {
    x: target.x - targetDirection.x * TABLE.ballRadius * 2,
    z: target.z - targetDirection.z * TABLE.ballRadius * 2,
  };
  if (hasObstacle(cue, contact, target, balls)) return null;

  const cueToTargetX = target.x - cue.x;
  const cueToTargetZ = target.z - cue.z;
  const cueToTargetLength = Math.hypot(cueToTargetX, cueToTargetZ) || 1;
  const cueDirection = {
    x: cueToTargetX / cueToTargetLength,
    z: cueToTargetZ / cueToTargetLength,
  };
  const dot = Math.max(
    -1,
    Math.min(1, cueDirection.x * targetDirection.x + cueDirection.z * targetDirection.z),
  );
  const cutAngle = Math.acos(dot);
  const cueDistance = Math.hypot(contact.x - cue.x, contact.z - cue.z);
  const targetDistance = Math.hypot(target.x - pocket.x, target.z - pocket.z);
  const directLine = predictTrajectory(balls, {
    angle: Math.atan2(contact.z - cue.z, contact.x - cue.x),
    power: 0.5,
  });
  const potProbability = Math.max(
    0.08,
    1 - cutAngle / (Math.PI * 0.72) - targetDistance / 18,
  );
  const power = Math.max(0.18, Math.min(1, (cueDistance + targetDistance) / 15));
  const score = potProbability
    - cutAngle * 0.22
    - cueDistance * 0.006
    - targetDistance * 0.004
    + (directLine.targetBallId === target.id ? 0.12 : 0);

  return {
    angle: Math.atan2(contact.z - cue.z, contact.x - cue.x),
    power,
    spin: { x: 0, y: 0 },
    contactPoint: { x: 0.5, y: 0.5 },
    pullDistance: power,
    targetBallId: target.id,
    pocket,
    score,
    potProbability,
    angleError: difficulty.angleError,
    powerError: difficulty.powerError,
  };
}

function generateSafetyCandidate(balls, cue, target) {
  const angle = Math.atan2(target.z - cue.z, target.x - cue.x);
  const prediction = predictTrajectory(balls, {
    angle,
    power: 0.24,
  });
  return {
    angle,
    power: 0.24,
    spin: { x: 0, y: 0 },
    contactPoint: { x: 0.5, y: 0.5 },
    pullDistance: 0.24,
    targetBallId: target.id,
    score: prediction.targetBallId === target.id ? 0.2 : -0.2,
    safety: true,
  };
}

export function chooseBotShot(match, difficultyName = 'normal') {
  const difficulty = getBotDifficulty(difficultyName);
  const balls = match.balls ?? [];
  const cue = balls.find((ball) => ball.id === 'cue' && ball.active);
  if (!cue) return null;
  const targetType = targetTypeForMatch(match);
  const targets = balls.filter(
    (ball) => ball.active && ball.type === targetType,
  );
  const candidates = [];

  targets.forEach((target) => {
    POCKETS.forEach((pocket) => {
      const candidate = generateCandidate(
        balls,
        cue,
        target,
        pocket,
        difficulty,
      );
      if (candidate) candidates.push(candidate);
    });
  });

  candidates.sort((a, b) => b.score - a.score);
  const shortlist = candidates.slice(0, difficulty.candidateLimit);
  let selected = shortlist[0] ?? null;
  if (difficultyName === 'easy' && shortlist.length > 1) {
    selected = shortlist[Math.floor(Math.random() * shortlist.length)];
  }
  if (!selected) {
    const fallbackTarget = targets[0];
    if (!fallbackTarget) return null;
    selected = generateSafetyCandidate(balls, cue, fallbackTarget);
  }

  const angleNoise = (Math.random() - 0.5) * difficulty.angleError;
  const powerNoise = (Math.random() - 0.5) * difficulty.powerError;
  return {
    angle: selected.angle + angleNoise,
    power: Math.max(0.08, Math.min(1, selected.power + powerNoise)),
    spin: { x: 0, y: 0 },
    contactPoint: { x: 0.5, y: 0.5 },
    pullDistance: Math.max(
      0,
      Math.min(1, selected.pullDistance + powerNoise),
    ),
    targetBallId: selected.targetBallId,
    safety: Boolean(selected.safety),
    shotId: `bot-${Date.now()}-${Math.random().toString(16).slice(2)}`,
  };
}
