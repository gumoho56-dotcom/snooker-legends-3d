import * as THREE from 'three';
import { SharedAnchorManager } from './SharedAnchorManager.js';

export class ARManager {
  constructor({ renderer, scene, tableGroup, socketClient, onStatus }) {
    this.renderer = renderer;
    this.scene = scene;
    this.tableGroup = tableGroup;
    this.socketClient = socketClient;
    this.onStatus = onStatus ?? (() => {});
    this.session = null;
    this.hitTestSource = null;
    this.localAnchor = null;
    this.shared = new SharedAnchorManager({
      socketClient,
      onStatus,
    });
  }

  async detect() {
    if (!navigator.xr) {
      return {
        supported: false,
        message: 'เบราว์เซอร์นี้ไม่รองรับ WebXR AR ใช้โหมด 3D ปกติ',
      };
    }
    const supported = await navigator.xr.isSessionSupported('immersive-ar');
    return {
      supported,
      message: supported
        ? 'รองรับ AR บนอุปกรณ์นี้'
        : 'อุปกรณ์นี้ไม่รองรับ immersive AR ใช้โหมด 3D ปกติ',
    };
  }

  async start() {
    const detection = await this.detect();
    if (!detection.supported) {
      this.onStatus(detection.message);
      return { ok: false, error: detection.message };
    }

    try {
      this.session = await navigator.xr.requestSession('immersive-ar', {
        requiredFeatures: ['hit-test'],
        optionalFeatures: ['dom-overlay', 'anchors'],
        domOverlay: { root: document.body },
      });
      this.renderer.xr.enabled = true;
      this.renderer.xr.setReferenceSpaceType('local');
      await this.renderer.xr.setSession(this.session);
      const viewerSpace = await this.session.requestReferenceSpace('viewer');
      this.hitTestSource = await this.session.requestHitTestSource({
        space: viewerSpace,
      });
      this.onStatus('เลื่อนอุปกรณ์เพื่อค้นพื้นผิว แล้วแตะเพื่อวางโต๊ะ');
      return { ok: true };
    } catch (error) {
      this.onStatus('ไม่สามารถเริ่ม AR ได้');
      return { ok: false, error: error.message };
    }
  }

  async placeAtHitTest() {
    if (!this.hitTestSource) {
      return { ok: false, error: 'ยังไม่พร้อมวางโต๊ะบนพื้นผิว' };
    }
    const frame = this.renderer.xr.getFrame();
    const referenceSpace = this.renderer.xr.getReferenceSpace();
    const hitTestResults = frame?.getHitTestResults(this.hitTestSource) ?? [];
    if (!hitTestResults.length) {
      return { ok: false, error: 'ยังไม่พบพื้นผิวที่เหมาะสม' };
    }

    const pose = hitTestResults[0].getPose(referenceSpace);
    if (!pose) {
      return { ok: false, error: 'ไม่สามารถอ่านตำแหน่งพื้นผิว' };
    }

    const matrix = new THREE.Matrix4().fromArray(pose.transform.matrix);
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    matrix.decompose(position, quaternion, scale);
    this.tableGroup.position.copy(position);
    this.tableGroup.quaternion.copy(quaternion);

    if (hitTestResults[0].createAnchor) {
      this.localAnchor = await hitTestResults[0].createAnchor();
    }
    const identifier = crypto.randomUUID?.() ?? `webxr-${Date.now()}`;
    this.onStatus('วางโต๊ะแล้วและล็อกตำแหน่ง');
    return {
      ok: true,
      anchor: {
        provider: 'webxr-local',
        identifier,
        status: 'created',
        position: {
          x: position.x,
          y: position.y,
          z: position.z,
        },
        rotation: {
          x: quaternion.x,
          y: quaternion.y,
          z: quaternion.z,
          w: quaternion.w,
        },
      },
    };
  }

  async publish(anchor) {
    return this.shared.publish(anchor);
  }

  async resolve() {
    return this.shared.resolve();
  }

  stop() {
    this.hitTestSource?.cancel();
    this.hitTestSource = null;
    this.session?.end();
    this.session = null;
  }
}
