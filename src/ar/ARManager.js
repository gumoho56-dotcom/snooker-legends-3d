import * as THREE from 'three';
import { SharedAnchorManager } from './SharedAnchorManager.js';

export class ARManager {
  constructor({
    renderer,
    scene,
    tableGroup,
    socketClient,
    videoElement,
    onCameraActive,
    onStatus,
  }) {
    this.renderer = renderer;
    this.scene = scene;
    this.tableGroup = tableGroup;
    this.socketClient = socketClient;
    this.videoElement = videoElement;
    this.onCameraActive = onCameraActive ?? (() => {});
    this.cameraStream = null;
    this.cameraTrack = null;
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
    this.tableDimensions = Object.freeze({
      length: 5,
      width: 2.5,
      height: 0.85,
    });
    this.tableScale = new THREE.Vector3(
      this.tableDimensions.length / 12.2,
      this.tableDimensions.height / 3.2,
      this.tableDimensions.width / 6.4,
    );
    this.baseARScale = 0.283;
    this.cameraPermissionStatus = null;
    this.handleDeviceChange = () => {
      if (
        this.cameraTrack
        && this.cameraTrack.readyState === 'ended'
      ) {
        this.stopCamera(false);
        this.onStatus('กล้องถูกตัดการเชื่อมต่อ กรุณาลองอีกครั้ง');
      }
    };
    this.handlePermissionChange = () => {
      if (this.cameraPermissionStatus?.state === 'denied') {
        this.stopCamera();
        this.onStatus(
          'คุณยังไม่ได้อนุญาตให้ใช้กล้อง กรุณาเปิดสิทธิ์กล้องในการตั้งค่าเบราว์เซอร์',
        );
      }
    };
    navigator.mediaDevices?.addEventListener?.(
      'devicechange',
      this.handleDeviceChange,
    );
    navigator.permissions?.query?.({ name: 'camera' }).then((status) => {
      this.cameraPermissionStatus = status;
      status.addEventListener?.('change', this.handlePermissionChange);
    }).catch(() => {
      // Permission change events are optional on some browsers.
    });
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

  async detectCamera() {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      return {
        supported: false,
        message: 'เบราว์เซอร์นี้ไม่รองรับระบบกล้อง AR',
      };
    }

    return { supported: true, message: 'พร้อมขอสิทธิ์กล้องหลัง' };
  }

  async getCameraPermissionState() {
    try {
      const status = await navigator.permissions?.query?.({ name: 'camera' });
      return status?.state ?? 'prompt';
    } catch {
      return 'prompt';
    }
  }

  getCameraError(error) {
    const name = error?.name;
    if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
      return 'คุณยังไม่ได้อนุญาตให้ใช้กล้อง กรุณาเปิดสิทธิ์กล้องในการตั้งค่าเบราว์เซอร์';
    }
    if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
      return 'ไม่พบกล้องหลังบนอุปกรณ์นี้';
    }
    if (name === 'NotReadableError' || name === 'TrackStartError') {
      return 'กล้องกำลังถูกใช้งานโดยแอปอื่น';
    }
    if (name === 'OverconstrainedError') {
      return 'ไม่พบกล้องหลังบนอุปกรณ์นี้';
    }
    if (name === 'SecurityError') {
      return 'เบราว์เซอร์นี้ไม่รองรับระบบกล้อง AR';
    }
    return 'ไม่สามารถเปิดกล้องได้ กรุณาลองอีกครั้ง';
  }

  async findRearDevice() {
    const devices = await navigator.mediaDevices.enumerateDevices();
    const videoDevices = devices.filter((device) => device.kind === 'videoinput');
    return videoDevices.find((device) => {
      const label = device.label.toLowerCase();
      return (
        label.includes('back')
        || label.includes('rear')
        || label.includes('environment')
        || label.includes('หลัง')
      );
    }) ?? null;
  }

  async requestRearCamera() {
    const cameraDetection = await this.detectCamera();
    if (!cameraDetection.supported) {
      this.onStatus(cameraDetection.message);
      return { ok: false, error: cameraDetection.message };
    }
    if (this.isCameraStreamActive()) {
      await this.showCameraPreview();
      return { ok: true, stream: this.cameraStream };
    }

    this.stopCamera();
    const constraints = {
      audio: false,
      video: {
        facingMode: { exact: 'environment' },
        width: { ideal: 1920 },
        height: { ideal: 1080 },
      },
    };

    try {
      this.cameraStream = await navigator.mediaDevices.getUserMedia(constraints);
    } catch (error) {
      if (error?.name === 'OverconstrainedError') {
        try {
          const rearDevice = await this.findRearDevice();
          if (!rearDevice) {
            throw new Error('ไม่พบกล้องหลังบนอุปกรณ์นี้');
          }
          this.cameraStream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
              deviceId: { exact: rearDevice.deviceId },
              facingMode: { exact: 'environment' },
            },
          });
        } catch (fallbackError) {
          const message = fallbackError.message === 'ไม่พบกล้องหลังบนอุปกรณ์นี้'
            ? fallbackError.message
            : this.getCameraError(fallbackError);
          this.onStatus(message);
          return { ok: false, error: message };
        }
      } else {
        const message = this.getCameraError(error);
        this.onStatus(message);
        return { ok: false, error: message };
      }
    }

    this.cameraTrack = this.cameraStream.getVideoTracks()[0] ?? null;
    if (!this.cameraTrack) {
      this.stopCamera();
      return { ok: false, error: 'ไม่พบกล้องหลังบนอุปกรณ์นี้' };
    }

    const settings = this.cameraTrack.getSettings?.() ?? {};
    const label = this.cameraTrack.label.toLowerCase();
    const isFrontLabel = label.includes('front')
      || label.includes('selfie')
      || label.includes('หน้า');
    if (settings.facingMode === 'user' || isFrontLabel) {
      this.stopCamera();
      return { ok: false, error: 'ไม่พบกล้องหลังบนอุปกรณ์นี้' };
    }
    this.cameraTrack.addEventListener?.('ended', this.handleDeviceChange);

    try {
      await this.showCameraPreview();
    } catch (error) {
      const message = this.getCameraError(error);
      this.onStatus(message);
      return { ok: false, error: message };
    }
    this.onStatus('กล้องหลังพร้อมใช้งาน');
    return { ok: true, stream: this.cameraStream };
  }

  async showCameraPreview() {
    if (!this.videoElement || !this.cameraStream) return;
    this.videoElement.srcObject = this.cameraStream;
    this.videoElement.muted = true;
    this.videoElement.autoplay = true;
    this.videoElement.playsInline = true;
    this.videoElement.hidden = false;
    this.onCameraActive(true, 'video');
    try {
      await this.videoElement.play();
    } catch (error) {
      this.onStatus('ไม่สามารถแสดงภาพกล้องได้ กรุณาลองอีกครั้ง');
      this.stopCamera();
      throw error;
    }
  }

  isCameraStreamActive() {
    return Boolean(
      this.cameraStream
      && (
        this.cameraStream.active
        || this.cameraStream.getTracks().some(
          (track) => track.readyState === 'live',
        )
      ),
    );
  }

  stopCamera(notify = true) {
    this.cameraStream?.getTracks().forEach((track) => track.stop());
    this.cameraStream = null;
    this.cameraTrack = null;
    if (this.videoElement) {
      this.videoElement.pause();
      this.videoElement.srcObject = null;
      this.videoElement.hidden = true;
    }
    if (notify) {
      this.onCameraActive(false, 'video');
    }
  }

  async start() {
    if (!this.isCameraStreamActive()) {
      const cameraResult = await this.requestRearCamera();
      if (!cameraResult.ok) {
        return cameraResult;
      }
    }
    const detection = await this.detect();
    if (!detection.supported) {
      this.onStatus(detection.message);
      this.scene.background = null;
      return {
        ok: false,
        cameraPreview: true,
        error: detection.message,
      };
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
      this.stopCamera();
      this.onCameraActive(true, 'xr');
      if (this.videoElement) {
        this.videoElement.hidden = true;
      }
      const viewerSpace = await this.session.requestReferenceSpace('viewer');
      this.hitTestSource = await this.session.requestHitTestSource({
        space: viewerSpace,
      });
      this.session.addEventListener('end', () => {
        this.onStatus('เซสชัน AR สิ้นสุดแล้ว');
        this.stopCamera();
      });
      this.applyARObjectScale();
      this.tableGroup.scale.copy(this.tableScale);
      this.tableGroup.position.set(0, this.tableDimensions.height, 0);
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
    this.alignTableHeight();
    this.tableGroup.quaternion.copy(quaternion);
    this.tableGroup.rotateY(this.rotationOffset);
    this.tableGroup.scale.copy(this.tableScale);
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
        tableScale: {
          x: this.tableScale.x,
          y: this.tableScale.y,
          z: this.tableScale.z,
        },
        tableDimensions: this.tableDimensions,
        tableHeight: this.tableDimensions.height,
        locked: true,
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
    const compensation = new THREE.Vector3(
      this.baseARScale / this.tableScale.x,
      this.baseARScale / this.tableScale.y,
      this.baseARScale / this.tableScale.z,
    );
    this.tableGroup.traverse((object) => {
      if (object.userData.ballId) {
        object.scale.set(
          0.367 * compensation.x,
          0.367 * compensation.y,
          0.367 * compensation.z,
        );
      } else if (
        object.name === 'local-cue'
        || object.name === 'opponent-cue'
      ) {
        object.scale.set(
          0.612 * compensation.x,
          0.612 * compensation.y,
          0.612 * compensation.z,
        );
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
    if (!this.session) return;
    if (this.confirmed && this.localAnchor) {
      this.updateLockedAnchor();
      return;
    }
    if (!this.hitTestSource || this.confirmed) return;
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
    this.alignTableHeight();
    this.tableGroup.quaternion.copy(quaternion);
    this.tableGroup.rotateY(this.rotationOffset);
    this.tableGroup.scale.copy(this.tableScale);
    this.tableGroup.visible = true;
    this.onStatus('พบพื้นผิวที่เหมาะสม · เลื่อนเพื่อวางโต๊ะ');
  }

  updateLockedAnchor() {
    const frame = this.renderer.xr.getFrame();
    const referenceSpace = this.renderer.xr.getReferenceSpace();
    const anchorSpace = this.localAnchor?.anchorSpace;
    if (!frame || !referenceSpace || !anchorSpace) return;
    const pose = frame.getPose(anchorSpace, referenceSpace);
    if (!pose) {
      this.onStatus('สูญเสียการติดตามตำแหน่ง · กำลังค้นหาตำแหน่งเดิม');
      return;
    }
    const matrix = new THREE.Matrix4().fromArray(pose.transform.matrix);
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    matrix.decompose(position, quaternion, scale);
    this.tableGroup.position.copy(position);
    this.alignTableHeight();
    this.tableGroup.quaternion.copy(quaternion);
    this.tableGroup.rotateY(this.rotationOffset);
    this.tableGroup.scale.copy(this.tableScale);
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
      this.alignTableHeight();
      this.tableGroup.quaternion.copy(quaternion);
      this.tableGroup.rotateY(this.rotationOffset);
    }
  }

  alignTableHeight() {
    const tableTopLocalY = 0.15;
    this.tableGroup.position.y += (
      this.tableDimensions.height
      - tableTopLocalY * this.tableScale.y
    );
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
    navigator.mediaDevices?.removeEventListener?.(
      'devicechange',
      this.handleDeviceChange,
    );
    this.cameraPermissionStatus?.removeEventListener?.(
      'change',
      this.handlePermissionChange,
    );
    this.stopCamera();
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
