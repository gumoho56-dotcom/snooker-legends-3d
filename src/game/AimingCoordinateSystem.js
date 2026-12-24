import * as THREE from 'three';

export function normalizeAngle(angle) {
  let normalized = Number(angle) || 0;
  while (normalized > Math.PI) normalized -= Math.PI * 2;
  while (normalized < -Math.PI) normalized += Math.PI * 2;
  return normalized;
}

export function angleFromDirection(direction) {
  const vector = direction instanceof THREE.Vector3
    ? direction
    : new THREE.Vector3(direction?.x ?? 0, 0, direction?.z ?? 0);
  vector.y = 0;
  if (vector.lengthSq() < 0.000001) return 0;
  return Math.atan2(vector.z, vector.x);
}

export function directionFromAngle(angle) {
  const normalized = normalizeAngle(angle);
  return new THREE.Vector3(
    Math.cos(normalized),
    0,
    Math.sin(normalized),
  );
}

export function tableLocalDirectionToWorld(tableRoot, angle) {
  const localDirection = directionFromAngle(angle);
  tableRoot.updateWorldMatrix(true, false);
  const worldDirection = localDirection.applyQuaternion(
    tableRoot.getWorldQuaternion(new THREE.Quaternion()),
  );
  worldDirection.y = 0;
  return worldDirection.normalize();
}

export function worldDirectionToTableLocal(tableRoot, worldDirection) {
  const direction = worldDirection.clone();
  direction.y = 0;
  tableRoot.updateWorldMatrix(true, false);
  const inverseQuaternion = tableRoot.getWorldQuaternion(
    new THREE.Quaternion(),
  ).invert();
  direction.applyQuaternion(inverseQuaternion);
  return angleFromDirection(direction);
}

export function shortestAngleDelta(from, to) {
  return normalizeAngle(normalizeAngle(to) - normalizeAngle(from));
}
