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
    this.previewPose = null;
    this.previewHitTestResult = null;
    this.confirmed = false;
    this.rotationOffset = 0;
    this.previousBackground = scene.background;
    this.previousScale = tableGroup.scale.clone();
    this.previousPosition = tableGroup.position.clone();
    this.previousQuaternion = tableGroup.quaternion.clone();
    this.tableScale = 0.283;
    this.tableHeight = 0.85;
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
    try {
      const supported = await navigator.xr.isSessionSupported('immersive-ar');
      return {
        supported,
        message: supported
          ? 'รองรับ AR บนอุปกรณ์นี้'
          : 'อุปกรณ์นี้ไม่รองรับ immersive AR ใช้โหมด 3D ปกติ',
      };
    } catch (error) {
      return {
        supported: false,
        message: `ไม่สามารถตรวจสอบ AR: ${error.message}`,
      };
    }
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
        optionalFeatures: ['dom-overlay', 'anchors', 'light-estimation'],
        domOverlay: { root: document.body },
      });
      this.scene.background = null;
      this.renderer.xr.enabled = true;
      this.renderer.xr.setReferenceSpaceType('local');
      await this.renderer.xr.setSession(this.session);
      const viewerSpace = await this.session.requestReferenceSpace('viewer');
      this.hitTestSource = await this.session.requestHitTestSource({
        space: viewerSpace,
      });
      this.session.addEventListener('end', () => {
        this.onStatus('เซสชัน AR สิ้นสุดแล้ว');
      });
      this.applyARObjectScale();
      this.tableGroup.scale.setScalar(this.tableScale);
      this.tableGroup.position.set(0, this.tableHeight, 0);
      this.tableGroup.quaternion.identity();
      this.tableGroup.visible = false;
      this.confirmed = false;
      this.previewPose = null;
      this.previewHitTestResult = null;
      this.rotationOffset = 0;
      this.onStatus('เลื่อนอุปกรณ์เพื่อค้นพื้นผิว แล้วแตะเพื่อวางโต๊ะ');
      return { ok: true };
    } catch (error) {
      this.onStatus('ไม่สามารถเริ่ม AR ได้');
      return { ok: false, error: error.message };
    }
  }

  async placeAtHitTest() {
    if (!this.previewPose) {
      return { ok: false, error: 'ยังไม่พบพื้นผิวที่เหมาะสม กรุณาสแกนพื้นที่อีกครั้ง' };
    }

    const matrix = new THREE.Matrix4().fromArray(this.previewPose.transform.matrix);
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    matrix.decompose(position, quaternion, scale);
    this.tableGroup.position.copy(position);
    this.tableGroup.position.y += this.tableHeight;
    this.tableGroup.quaternion.copy(quaternion);
    this.tableGroup.rotateY(this.rotationOffset);
    this.tableGroup.scale.setScalar(this.tableScale);
    this.tableGroup.visible = true;
    this.confirmed = true;

    if (this.previewHitTestResult?.createAnchor) {
      this.localAnchor = await this.previewHitTestResult.createAnchor();
    }
    this.onStatus('ยืนยันตำแหน่งโต๊ะแล้วและล็อกไว้');
    return {
      ok: true,
      anchor: {
        provider: 'webxr-local',
        identifier: null,
        status: 'local-anchor-created',
        shared: false,
        persistent: false,
        tableScale: this.tableScale,
        tableHeight: this.tableHeight,
        position: {
          x: this.tableGroup.position.x,
          y: this.tableGroup.position.y,
          z: this.tableGroup.position.z,
        },
        rotation: {
          x: this.tableGroup.quaternion.x,
          y: this.tableGroup.quaternion.y,
          z: this.tableGroup.quaternion.z,
          w: this.tableGroup.quaternion.w,
        },
      },
    };
  }

  applyARObjectScale() {
    this.tableGroup.traverse((object) => {
      if (object.userData.ballId) {
        object.scale.setScalar(0.367);
      } else if (
        object.name === 'local-cue'
        || object.name === 'opponent-cue'
      ) {
        object.scale.setScalar(0.612);
      }
    });
  }

  resetARObjectScale() {
    this.tableGroup.traverse((object) => {
      if (object.userData.ballId || object.name === 'local-cue'
        || object.name === 'opponent-cue') {
        object.scale.setScalar(1);
      }
    });
  }

  update() {
    if (!this.session || !this.hitTestSource || this.confirmed) return;
    const frame = this.renderer.xr.getFrame();
    const referenceSpace = this.renderer.xr.getReferenceSpace();
    const results = frame?.getHitTestResults(this.hitTestSource) ?? [];
    if (!results.length) {
      this.tableGroup.visible = false;
      this.onStatus('กำลังค้นหาพื้นที่...');
      return;
    }

    const pose = results[0].getPose(referenceSpace);
    if (!pose) return;
    this.previewPose = pose;
    this.previewHitTestResult = results[0];
    const matrix = new THREE.Matrix4().fromArray(pose.transform.matrix);
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    matrix.decompose(position, quaternion, scale);
    this.tableGroup.position.copy(position);
    this.tableGroup.position.y += this.tableHeight;
    this.tableGroup.quaternion.copy(quaternion);
    this.tableGroup.rotateY(this.rotationOffset);
    this.tableGroup.scale.setScalar(this.tableScale);
    this.tableGroup.visible = true;
    this.onStatus('พบพื้นผิวที่เหมาะสม · เลื่อนเพื่อวางโต๊ะ');
  }

  rotate(deltaRadians) {
    if (this.confirmed) {
      this.onStatus('โต๊ะถูกล็อกแล้ว กรุณากดย้ายตำแหน่งโต๊ะ');
      return;
    }
    this.rotationOffset += deltaRadians;
    if (this.previewPose) {
      const matrix = new THREE.Matrix4().fromArray(this.previewPose.transform.matrix);
      const position = new THREE.Vector3();
      const quaternion = new THREE.Quaternion();
      const scale = new THREE.Vector3();
      matrix.decompose(position, quaternion, scale);
      this.tableGroup.position.copy(position);
      this.tableGroup.position.y += this.tableHeight;
      this.tableGroup.quaternion.copy(quaternion);
      this.tableGroup.rotateY(this.rotationOffset);
    }
  }

  reposition() {
    this.confirmed = false;
    this.previewPose = null;
    this.previewHitTestResult = null;
    this.tableGroup.visible = false;
    this.onStatus('กำลังค้นหาพื้นที่เพื่อย้ายตำแหน่งโต๊ะ...');
  }

  cancel() {
    this.confirmed = false;
    this.previewPose = null;
    this.previewHitTestResult = null;
    this.tableGroup.visible = false;
    this.onStatus('ยกเลิกการวางโต๊ะ');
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
    this.confirmed = false;
    this.previewPose = null;
    this.previewHitTestResult = null;
    this.scene.background = this.previousBackground;
    this.tableGroup.scale.copy(this.previousScale);
    this.tableGroup.position.copy(this.previousPosition);
    this.tableGroup.quaternion.copy(this.previousQuaternion);
    this.resetARObjectScale();
    this.tableGroup.visible = true;
  }
}
