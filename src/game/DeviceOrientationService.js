export class DeviceOrientationService {
  constructor({ windowObject = window, onUpdate, onStatus } = {}) {
    this.windowObject = windowObject;
    this.onUpdate = onUpdate ?? (() => {});
    this.onStatus = onStatus ?? (() => {});
    this.running = false;
    this.referenceYaw = null;
    this.currentYaw = null;
    this.smoothedYaw = null;
    this.sensitivity = 1;
    this.handleOrientation = (event) => this.update(event);
  }

  async requestPermission() {
    const DeviceOrientationEvent = this.windowObject.DeviceOrientationEvent;
    if (!DeviceOrientationEvent) {
      this.onStatus('อุปกรณ์นี้ไม่รองรับการตรวจทิศทาง');
      return { ok: false, unavailable: true };
    }

    try {
      if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        const permission = await DeviceOrientationEvent.requestPermission();
        if (permission !== 'granted') {
          this.onStatus('ยังไม่ได้อนุญาตให้ใช้เซ็นเซอร์อุปกรณ์');
          return { ok: false, denied: true };
        }
      }
      this.start();
      this.onStatus('เปิดใช้การตรวจทิศทางอุปกรณ์');
      return { ok: true };
    } catch (error) {
      this.onStatus('ไม่สามารถใช้เซ็นเซอร์อุปกรณ์ได้');
      return { ok: false, error: error.message };
    }
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.windowObject.addEventListener(
      'deviceorientation',
      this.handleOrientation,
      true,
    );
  }

  stop() {
    if (!this.running) return;
    this.running = false;
    this.windowObject.removeEventListener(
      'deviceorientation',
      this.handleOrientation,
      true,
    );
  }

  setSensitivity(sensitivity) {
    const rawSensitivity = Number(sensitivity) || 1;
    const normalizedSensitivity = rawSensitivity > 2
      ? rawSensitivity / 100
      : rawSensitivity;
    this.sensitivity = Math.max(
      0.15,
      Math.min(2, normalizedSensitivity),
    );
  }

  calibrate() {
    if (this.currentYaw === null) {
      this.onStatus('ยังไม่มีข้อมูลเซ็นเซอร์สำหรับปรับทิศทาง');
      return false;
    }
    this.referenceYaw = this.currentYaw;
    this.onStatus('ปรับทิศทางอุปกรณ์ใหม่แล้ว');
    return true;
  }

  update(event) {
    if (!Number.isFinite(event.alpha)) return;
    const alpha = event.alpha * Math.PI / 180;
    const screenAngle = (
      this.windowObject.screen?.orientation?.angle
      ?? this.windowObject.orientation
      ?? 0
    ) * Math.PI / 180;
    let yaw = alpha + screenAngle;
    while (yaw > Math.PI) yaw -= Math.PI * 2;
    while (yaw < -Math.PI) yaw += Math.PI * 2;

    this.currentYaw = yaw;
    if (this.smoothedYaw === null) {
      this.smoothedYaw = yaw;
    } else {
      let delta = yaw - this.smoothedYaw;
      while (delta > Math.PI) delta -= Math.PI * 2;
      while (delta < -Math.PI) delta += Math.PI * 2;
      this.smoothedYaw += delta * 0.18;
    }

    const reference = this.referenceYaw ?? this.smoothedYaw;
    let relativeYaw = this.smoothedYaw - reference;
    while (relativeYaw > Math.PI) relativeYaw -= Math.PI * 2;
    while (relativeYaw < -Math.PI) relativeYaw += Math.PI * 2;
    this.onUpdate(relativeYaw * this.sensitivity);
  }
}
