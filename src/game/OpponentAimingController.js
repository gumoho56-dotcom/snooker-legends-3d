import {
  normalizeAngle,
  shortestAngleDelta,
} from './AimingCoordinateSystem.js';

export class OpponentAimingController {
  constructor() {
    this.target = null;
    this.current = null;
    this.sequence = -1;
  }

  setTarget(aim) {
    const sequence = Number(aim?.sequence ?? 0);
    if (sequence < this.sequence) return false;
    this.sequence = sequence;
    this.target = {
      angle: normalizeAngle(aim.angle),
      power: Math.max(0.08, Math.min(1, Number(aim.power) || 0.5)),
      pullDistance: Math.max(0, Math.min(1, Number(aim.pullDistance) || 0)),
      preparing: Boolean(aim.preparing),
      contactPoint: {
        x: Math.max(0, Math.min(1, Number(aim.contactPoint?.x) || 0.5)),
        y: Math.max(0, Math.min(1, Number(aim.contactPoint?.y) || 0.5)),
      },
      spin: {
        x: Math.max(-1, Math.min(1, Number(aim.spin?.x) || 0)),
        y: Math.max(-1, Math.min(1, Number(aim.spin?.y) || 0)),
      },
    };
    if (!this.current) {
      this.current = { ...this.target };
    }
    return true;
  }

  update(smoothing = 0.24) {
    if (!this.target) return null;
    if (!this.current) {
      this.current = { ...this.target };
      return this.current;
    }
    const angleDelta = shortestAngleDelta(
      this.current.angle,
      this.target.angle,
    );
    this.current.angle = normalizeAngle(
      this.current.angle + angleDelta * smoothing,
    );
    this.current.power += (this.target.power - this.current.power) * smoothing;
    this.current.pullDistance += (
      this.target.pullDistance - this.current.pullDistance
    ) * smoothing;
    this.current.preparing = this.target.preparing;
    this.current.contactPoint.x += (
      this.target.contactPoint.x - this.current.contactPoint.x
    ) * smoothing;
    this.current.contactPoint.y += (
      this.target.contactPoint.y - this.current.contactPoint.y
    ) * smoothing;
    this.current.spin.x += (this.target.spin.x - this.current.spin.x) * smoothing;
    this.current.spin.y += (this.target.spin.y - this.current.spin.y) * smoothing;
    return { ...this.current };
  }

  clear() {
    this.target = null;
    this.current = null;
    this.sequence = -1;
  }
}
