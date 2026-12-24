import test from 'node:test';
import assert from 'node:assert/strict';
import { CameraRelativeAimingController } from '../src/game/CameraRelativeAimingController.js';
import { OpponentAimingController } from '../src/game/OpponentAimingController.js';
import {
  directionFromAngle,
  normalizeAngle,
  shortestAngleDelta,
} from '../src/game/AimingCoordinateSystem.js';

test('camera-relative aiming follows sensor delta and independent mode stays stable', () => {
  const controller = new CameraRelativeAimingController({
    mode: 'camera-relative',
    baseAngle: 0,
  });
  controller.calibrate(0);
  assert.equal(controller.updateFromSensor(0.5), 0.5);
  assert.equal(controller.updateFromSensor(-0.5), -0.5);

  controller.setMode('independent');
  controller.setAimAngle(1);
  assert.equal(controller.updateFromSensor(2), 1);
});

test('opponent aiming rejects stale sequences and interpolates newer states', () => {
  const controller = new OpponentAimingController();
  assert.equal(controller.setTarget({ angle: 0.2, sequence: 4 }), true);
  assert.equal(controller.setTarget({ angle: 1.2, sequence: 3 }), false);
  assert.equal(controller.setTarget({ angle: 0.8, sequence: 5 }), true);
  const interpolated = controller.update(1);
  assert.equal(interpolated.angle, 0.8);
});

test('aiming coordinate helpers produce normalized table directions', () => {
  assert.equal(normalizeAngle(Math.PI * 3), Math.PI);
  assert.equal(shortestAngleDelta(3.1, -3.1), 0.08318530717958605);
  const direction = directionFromAngle(Math.PI / 2);
  assert.ok(Math.abs(direction.x) < 1e-12);
  assert.ok(Math.abs(direction.z - 1) < 1e-12);
});
