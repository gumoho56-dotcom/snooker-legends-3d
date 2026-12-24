export const TABLE = Object.freeze({
  width: 10.8,
  height: 5.2,
  ballRadius: 0.25,
  pocketRadius: 0.42,
  cushionRestitution: 0.92,
  ballRestitution: 0.97,
  friction: 0.72,
  rollingResistance: 0.34,
  stopSpeed: 0.035,
});

export const BALL_VALUES = Object.freeze({
  red: 1,
  yellow: 2,
  green: 3,
  brown: 4,
  blue: 5,
  pink: 6,
  black: 7,
  cue: 0,
});

export const POCKETS = Object.freeze([
  { x: -TABLE.width / 2, z: -TABLE.height / 2 },
  { x: 0, z: -TABLE.height / 2 },
  { x: TABLE.width / 2, z: -TABLE.height / 2 },
  { x: -TABLE.width / 2, z: TABLE.height / 2 },
  { x: 0, z: TABLE.height / 2 },
  { x: TABLE.width / 2, z: TABLE.height / 2 },
]);

export const SPOTS = Object.freeze({
  yellow: { x: -3.05, z: -0.82 },
  green: { x: -3.05, z: 0.82 },
  brown: { x: -3.05, z: 0 },
  blue: { x: 0, z: 0 },
  pink: { x: 1.35, z: 0 },
  black: { x: 2.45, z: 0 },
});

function cloneBall(ball) {
  return {
    ...ball,
    velocity: { ...(ball.velocity ?? { x: 0, z: 0 }) },
    spin: { ...(ball.spin ?? { forward: 0, side: 0 }) },
  };
}

export function cloneBalls(balls) {
  return balls.map(cloneBall);
}

export function createRack() {
  const balls = [
    {
      id: 'cue',
      type: 'cue',
      x: -3.55,
      z: 0,
      velocity: { x: 0, z: 0 },
      spin: { forward: 0, side: 0 },
      active: true,
    },
  ];

  const redStartX = 1.05;
  let redIndex = 0;
  for (let row = 0; row < 5; row += 1) {
    for (let column = 0; column <= row; column += 1) {
      const x = redStartX + row * 0.43;
      const z = (column - row / 2) * 0.43;
      balls.push({
        id: `red-${redIndex}`,
        type: 'red',
        x,
        z,
        velocity: { x: 0, z: 0 },
        spin: { forward: 0, side: 0 },
        active: true,
      });
      redIndex += 1;
    }
  }

  const colorTypes = ['yellow', 'green', 'brown', 'blue', 'pink', 'black'];
  colorTypes.forEach((type) => {
    const spot = SPOTS[type];
    balls.push({
      id: type,
      type,
      x: spot.x,
      z: spot.z,
      velocity: { x: 0, z: 0 },
      spin: { forward: 0, side: 0 },
      active: true,
    });
  });

  return balls;
}

export function normalizeAngle(angle) {
  let normalized = angle;
  while (normalized > Math.PI) normalized -= Math.PI * 2;
  while (normalized < -Math.PI) normalized += Math.PI * 2;
  return normalized;
}

export function contactPointToSpin(contactPoint) {
  const rawX = Number(contactPoint?.x);
  const rawY = Number(contactPoint?.y);
  const x = Number.isFinite(rawX)
    ? Math.max(0, Math.min(1, rawX))
    : 0.5;
  const y = Number.isFinite(rawY)
    ? Math.max(0, Math.min(1, rawY))
    : 0.5;
  const round = (value) => Math.round(value * 1e12) / 1e12;
  return {
    x: round((x - 0.5) * 2),
    y: round((0.5 - y) * 2),
  };
}

export function applyShot(balls, shot) {
  const cue = balls.find((ball) => ball.id === 'cue');
  if (!cue || !cue.active) {
    return false;
  }

  const angle = normalizeAngle(Number(shot.angle) || 0);
  const power = Math.max(0.08, Math.min(1, Number(shot.power) || 0.5));
  const contactSpin = contactPointToSpin(shot.contactPoint);
  const hasContactPoint = Boolean(shot.contactPoint);
  const spinX = hasContactPoint
    ? contactSpin.x
    : Math.max(-1, Math.min(1, Number(shot.spin?.x) || 0));
  const spinY = hasContactPoint
    ? contactSpin.y
    : Math.max(-1, Math.min(1, Number(shot.spin?.y) || 0));
  const speed = power * 12.4;

  cue.velocity.x = Math.cos(angle) * speed;
  cue.velocity.z = Math.sin(angle) * speed;
  cue.spin.forward = spinY * power;
  cue.spin.side = spinX * power;
  cue.angularVelocity = {
    x: spinY * power * 8,
    z: spinX * power * 8,
  };

  return true;
}

function ballIsMoving(ball) {
  return ball.active
    && (
      Math.abs(ball.velocity.x) > TABLE.stopSpeed
      || Math.abs(ball.velocity.z) > TABLE.stopSpeed
      || Math.abs(ball.spin.forward) > 0.015
      || Math.abs(ball.spin.side) > 0.015
    );
}

export function ballsAreMoving(balls) {
  return balls.some(ballIsMoving);
}

function applyFriction(ball, dt) {
  const speed = Math.hypot(ball.velocity.x, ball.velocity.z);
  if (speed <= TABLE.stopSpeed) {
    ball.velocity.x = 0;
    ball.velocity.z = 0;
  } else {
    const damping = Math.exp(-(TABLE.friction + TABLE.rollingResistance) * dt);
    ball.velocity.x *= damping;
    ball.velocity.z *= damping;
  }

  const spinDamping = Math.exp(-2.8 * dt);
  ball.spin.forward *= spinDamping;
  ball.spin.side *= spinDamping;
  if (Math.abs(ball.spin.forward) < 0.015) ball.spin.forward = 0;
  if (Math.abs(ball.spin.side) < 0.015) ball.spin.side = 0;
}

function pocketBall(ball, pocket, events) {
  ball.active = false;
  ball.velocity.x = 0;
  ball.velocity.z = 0;
  ball.pocketedAt = pocket;
  events.push({
    type: 'pocket',
    ballId: ball.id,
    ballType: ball.type,
    pocket,
  });
}

function resolveBallCollision(a, b, events) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const distance = Math.hypot(dx, dz);
  const minimumDistance = TABLE.ballRadius * 2;
  if (distance >= minimumDistance || distance <= 0.000001) {
    return;
  }

  const nx = dx / distance;
  const nz = dz / distance;
  const overlap = minimumDistance - distance;
  const correction = overlap * 0.5;
  a.x -= nx * correction;
  a.z -= nz * correction;
  b.x += nx * correction;
  b.z += nz * correction;

  const relativeVelocityX = b.velocity.x - a.velocity.x;
  const relativeVelocityZ = b.velocity.z - a.velocity.z;
  const separatingVelocity = relativeVelocityX * nx + relativeVelocityZ * nz;
  if (separatingVelocity >= 0) {
    return;
  }

  const impulse = -(1 + TABLE.ballRestitution) * separatingVelocity * 0.5;
  const impulseX = impulse * nx;
  const impulseZ = impulse * nz;
  a.velocity.x -= impulseX;
  a.velocity.z -= impulseZ;
  b.velocity.x += impulseX;
  b.velocity.z += impulseZ;

  if (a.id === 'cue') {
    const forwardSpin = a.spin.forward;
    const sideSpin = a.spin.side;
    a.velocity.x += nx * forwardSpin * 0.85 + nz * sideSpin * 0.42;
    a.velocity.z += nz * forwardSpin * 0.85 - nx * sideSpin * 0.42;
  }

  events.push({
    type: 'ball-collision',
    a: a.id,
    b: b.id,
    intensity: Math.min(1, Math.abs(separatingVelocity) / 12),
  });
}

function resolveCushion(ball, events) {
  const limitX = TABLE.width / 2 - TABLE.ballRadius;
  const limitZ = TABLE.height / 2 - TABLE.ballRadius;

  if (ball.x < -limitX) {
    ball.x = -limitX;
    ball.velocity.x = Math.abs(ball.velocity.x) * TABLE.cushionRestitution;
    ball.spin.side *= -0.72;
  } else if (ball.x > limitX) {
    ball.x = limitX;
    ball.velocity.x = -Math.abs(ball.velocity.x) * TABLE.cushionRestitution;
    ball.spin.side *= -0.72;
  }

  if (ball.z < -limitZ) {
    ball.z = -limitZ;
    ball.velocity.z = Math.abs(ball.velocity.z) * TABLE.cushionRestitution;
    ball.spin.side *= -0.72;
  } else if (ball.z > limitZ) {
    ball.z = limitZ;
    ball.velocity.z = -Math.abs(ball.velocity.z) * TABLE.cushionRestitution;
    ball.spin.side *= -0.72;
  }

  const speed = Math.hypot(ball.velocity.x, ball.velocity.z);
  if (speed > 0.1) {
    events.push({
      type: 'cushion',
      ballId: ball.id,
      intensity: Math.min(1, speed / 12),
    });
  }
}

export function stepPhysics(balls, dt) {
  const events = [];
  const safeDt = Math.max(0.001, Math.min(0.025, Number(dt) || 1 / 120));

  balls.forEach((ball) => {
    if (!ball.active) return;

    ball.x += ball.velocity.x * safeDt;
    ball.z += ball.velocity.z * safeDt;

    const pocket = POCKETS.find(
      (candidate) => Math.hypot(ball.x - candidate.x, ball.z - candidate.z)
        < TABLE.pocketRadius,
    );
    if (pocket) {
      pocketBall(ball, pocket, events);
      return;
    }

    resolveCushion(ball, events);
    applyFriction(ball, safeDt);
  });

  const activeBalls = balls.filter((ball) => ball.active);
  for (let i = 0; i < activeBalls.length; i += 1) {
    for (let j = i + 1; j < activeBalls.length; j += 1) {
      resolveBallCollision(activeBalls[i], activeBalls[j], events);
    }
  }

  return events;
}

function lineCircleIntersection(start, direction, center, radius) {
  const offsetX = start.x - center.x;
  const offsetZ = start.z - center.z;
  const a = direction.x * direction.x + direction.z * direction.z;
  const b = 2 * (offsetX * direction.x + offsetZ * direction.z);
  const c = offsetX * offsetX + offsetZ * offsetZ - radius * radius;
  const discriminant = b * b - 4 * a * c;
  if (discriminant < 0) return null;
  const root = Math.sqrt(discriminant);
  const t1 = (-b - root) / (2 * a);
  const t2 = (-b + root) / (2 * a);
  const t = t1 >= 0 ? t1 : t2;
  return t >= 0 ? t : null;
}

function findPocketDirection(start, direction) {
  let closest = null;
  POCKETS.forEach((pocket) => {
    const toPocketX = pocket.x - start.x;
    const toPocketZ = pocket.z - start.z;
    const projection = toPocketX * direction.x + toPocketZ * direction.z;
    if (projection <= 0) return;
    const perpendicular = Math.abs(toPocketX * direction.z - toPocketZ * direction.x);
    if (perpendicular < TABLE.pocketRadius * 1.8) {
      const distance = Math.hypot(toPocketX, toPocketZ);
      if (!closest || distance < closest.distance) {
        closest = { pocket, distance };
      }
    }
  });
  return closest?.pocket ?? null;
}

export function predictTrajectory(balls, shot) {
  const cue = balls.find((ball) => ball.id === 'cue' && ball.active);
  if (!cue) {
    return {
      cuePath: [],
      targetPath: [],
      collisionPoint: null,
      targetBallId: null,
      targetDirection: null,
      pocketDirection: null,
      cushionPoint: null,
    };
  }

  const angle = normalizeAngle(Number(shot.angle) || 0);
  const direction = { x: Math.cos(angle), z: Math.sin(angle) };
  const start = { x: cue.x, z: cue.z };
  let closestCollision = null;

  balls.filter((ball) => ball.id !== 'cue' && ball.active).forEach((ball) => {
    const distance = lineCircleIntersection(
      start,
      direction,
      ball,
      TABLE.ballRadius * 2,
    );
    if (distance !== null && (!closestCollision || distance < closestCollision.distance)) {
      closestCollision = {
        distance,
        ball,
      };
    }
  });

  const cuePath = [];
  const maxDistance = closestCollision?.distance ?? TABLE.width * 1.4;
  const pathSteps = Math.max(8, Math.ceil(maxDistance / 0.28));
  for (let index = 0; index <= pathSteps; index += 1) {
    const distance = Math.min(maxDistance, (index / pathSteps) * maxDistance);
    cuePath.push({
      x: start.x + direction.x * distance,
      z: start.z + direction.z * distance,
    });
  }

  if (!closestCollision) {
    const cushionDistance = Math.min(
      (TABLE.width / 2 - TABLE.ballRadius - start.x) / Math.max(direction.x, 0.0001),
      (TABLE.width / 2 - TABLE.ballRadius + start.x) / Math.max(-direction.x, 0.0001),
      (TABLE.height / 2 - TABLE.ballRadius - start.z) / Math.max(direction.z, 0.0001),
      (TABLE.height / 2 - TABLE.ballRadius + start.z) / Math.max(-direction.z, 0.0001),
    );
    const positiveDistance = Math.max(0, cushionDistance);
    return {
      cuePath,
      targetPath: [],
      collisionPoint: null,
      targetBallId: null,
      targetDirection: null,
      pocketDirection: findPocketDirection(start, direction),
      cushionPoint: {
        x: start.x + direction.x * positiveDistance,
        z: start.z + direction.z * positiveDistance,
      },
    };
  }

  const collisionPoint = {
    x: start.x + direction.x * closestCollision.distance,
    z: start.z + direction.z * closestCollision.distance,
  };
  const target = closestCollision.ball;
  const targetNormal = {
    x: target.x - collisionPoint.x,
    z: target.z - collisionPoint.z,
  };
  const normalLength = Math.hypot(targetNormal.x, targetNormal.z) || 1;
  const targetDirection = {
    x: targetNormal.x / normalLength,
    z: targetNormal.z / normalLength,
  };
  const targetPath = [];
  for (let index = 0; index <= 24; index += 1) {
    targetPath.push({
      x: target.x + targetDirection.x * index * 0.24,
      z: target.z + targetDirection.z * index * 0.24,
    });
  }

  return {
    cuePath,
    targetPath,
    collisionPoint,
    targetBallId: target.id,
    targetDirection,
    pocketDirection: findPocketDirection(target, targetDirection),
    cushionPoint: null,
  };
}
