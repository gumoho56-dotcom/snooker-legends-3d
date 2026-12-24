import {
  normalizeAngle,
  shortestAngleDelta,
} from './AimingCoordinateSystem.js';

export class CameraRelativeAimingController {
  constructor({ mode = 'independent', baseAngle = 0 } = {}) {
    this.mode = mode;
    this.baseAngle = normalizeAngle(baseAngle);
    this.aimAngle = normalizeAngle(baseAngle);
    this.sensorReference = null;
  }

  setMode(mode) {
    this.mode = mode === 'camera-relative'
      ? 'camera-relative'
      : 'independent';
  }

  setAimAngle(angle) {
    this.aimAngle = normalizeAngle(angle);
    if (this.mode === 'independent') {
      this.baseAngle = this.aimAngle;
    }
  }

  calibrate(sensorRelativeYaw = 0) {
    this.sensorReference = sensorRelativeYaw;
    this.baseAngle = this.aimAngle;
  }

  updateFromSensor(sensorRelativeYaw) {
    if (this.mode !== 'camera-relative') return this.aimAngle;
    const relative = this.sensorReference === null
      ? sensorRelativeYaw
      : shortestAngleDelta(this.sensorReference, sensorRelativeYaw);
    this.aimAngle = normalizeAngle(this.baseAngle + relative);
    return this.aimAngle;
  }

  getAngle() {
    return this.aimAngle;
  }
}
