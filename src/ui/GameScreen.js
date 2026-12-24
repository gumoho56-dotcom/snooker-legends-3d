import { createSnookerScene } from '../game/SnookerScene.js';
import { ARManager } from '../ar/ARManager.js';
import { mountChatPanel } from './ChatPanel.js';
import { getSettings, saveSettings } from '../services/settingsService.js';
import {
  calculatePullDistance,
  getMaxPullPixels,
  mapPullDistanceToPower,
  SENSITIVITY_PRESETS,
} from '../game/CueDragController.js';
import { OpponentAimingController } from '../game/OpponentAimingController.js';

function escapeHtml(value) {
  const element = document.createElement('span');
  element.textContent = value;
  return element.innerHTML;
}

function targetLabel(target) {
  return {
    red: 'ลูกแดง',
    color: 'ลูกสี',
    yellow: 'ลูกเหลือง',
    green: 'ลูกเขียว',
    brown: 'ลูกน้ำตาล',
    blue: 'ลูกน้ำเงิน',
    pink: 'ลูกชมพู',
    black: 'ลูกดำ',
  }[target] ?? target;
}

export function renderGameScreen({
  screenManager,
  socketClient,
  toast,
  room,
  match,
  onBack,
  soundSystem,
  settings,
}) {
  screenManager.open(`
    <section class="gameplay screen-panel">
      <div class="ar-camera-active" data-camera-active hidden>
        <video class="ar-camera-video" data-ar-video autoplay muted playsinline hidden></video>
        <div class="ar-hand-grip" data-ar-hand-grip role="button" aria-label="ลากคิวเพื่อแทง">
          <span class="ar-cue-shaft"></span>
          <span class="ar-cue-butt"></span>
          <span class="ar-hand-palm"></span>
          <span class="ar-hand-thumb"></span>
          <span class="ar-hand-finger ar-hand-finger-one"></span>
          <span class="ar-hand-finger ar-hand-finger-two"></span>
        </div>
        <div class="ar-power-meter" aria-hidden="true"><span data-ar-power-meter></span></div>
        <div class="ar-camera-controls" data-ar-camera-controls>
          <button type="button" data-ar-place-camera hidden>ยืนยันตำแหน่งโต๊ะ</button>
          <button type="button" data-ar-rotate-left-camera hidden>หมุนซ้าย</button>
          <button type="button" data-ar-rotate-right-camera hidden>หมุนขวา</button>
          <button type="button" data-ar-reposition-camera hidden>ย้ายตำแหน่งโต๊ะ</button>
          <button type="button" data-ar-cancel-camera hidden>ยกเลิก</button>
        </div>
        <span class="ar-center-dot" aria-hidden="true"></span>
      </div>
      <header class="game-hud">
        <button class="back-button" type="button" data-back>‹ ออก</button>
        <div class="game-room-code">
          <span>รหัสห้อง</span>
          <strong>${room.code}</strong>
        </div>
        <div class="turn-status">
          <span>ตาปัจจุบัน</span>
          <strong data-turn>กำลังเตรียม...</strong>
        </div>
        <div class="target-status">
          <span>ลูกเป้าหมาย</span>
          <strong data-target>ลูกแดง</strong>
        </div>
        <div class="scoreboard" data-scoreboard></div>
      </header>

      <div class="game-layout">
        <section class="game-stage">
          <canvas class="game-canvas" aria-label="โต๊ะสนุกเกอร์ 3D"></canvas>
          <div class="aiming-indicator" data-aiming>กำลังเตรียมการเล็ง</div>
          <div class="game-toast" data-game-toast></div>
          <div class="camera-presets">
            <button type="button" data-camera="overview">มุมรวม</button>
            <button type="button" data-camera="side">มุมข้าง</button>
            <button type="button" data-camera="top">มุมบน</button>
            <button type="button" data-camera="close">ชิดลูกขาว</button>
            <button type="button" data-camera-reset>รีเซ็ตกล้อง</button>
          </div>
        </section>

        <aside class="game-controls">
          <div class="control-tabs">
            <button class="active" type="button" data-mode="aim">โหมดเล็ง</button>
            <button type="button" data-mode="camera">หมุนกล้อง</button>
          </div>
          <div class="aiming-mode-control">
            <label>
              <span>โหมดการเล็ง</span>
              <select data-aim-mode>
                <option value="independent">กล้องกับเล็งแยกกัน</option>
                <option value="camera-relative">เล็งตามทิศทางกล้อง</option>
              </select>
            </label>
            <button type="button" data-orientation-start>ใช้เซ็นเซอร์อุปกรณ์</button>
            <button type="button" data-orientation-calibrate>ปรับทิศทางใหม่</button>
            <label>
              <span>ความไวกล้อง <b data-camera-sensitivity-value></b></span>
              <input data-camera-sensitivity type="range" min="15" max="200" value="50" />
            </label>
            <label>
              <span>ความไวเซ็นเซอร์ <b data-aiming-sensitivity-value></b></span>
              <input data-aiming-sensitivity type="range" min="15" max="200" value="100" />
            </label>
          </div>
          <div class="cue-drag-control">
            <div class="cue-meter-label">
              <span>แรงแทง <b data-power-value>0%</b></span>
              <small data-pull-distance>ระยะดึง 0%</small>
            </div>
            <div class="cue-power-meter"><span data-power-meter></span></div>
            <div class="cue-drag-zone" data-cue-drag-zone>
              <span class="cue-drag-handle" data-cue-drag-handle></span>
              <b>ลากกลับแล้วปล่อยเพื่อแทง</b>
              <small>ลากลงเพื่อดึงคิว · ปล่อยเพื่อยิง</small>
            </div>
          </div>
          <label class="sensitivity-control">
            <span>ความไวการดึงคิว</span>
            <select data-sensitivity>
              ${Object.entries(SENSITIVITY_PRESETS).map(
                ([value, preset]) => `<option value="${value}">${preset.label}</option>`,
              ).join('')}
            </select>
          </label>
          <label class="custom-pull-control" data-custom-pull-control hidden>
            <span>ระยะดึงสูงสุด <b data-custom-pull-value>180px</b></span>
            <input data-custom-pull type="range" min="80" max="340" step="10" value="180" />
          </label>
          <div class="contact-control">
            <div>
              <span>จุดที่ตีลูกขาว</span>
              <small data-spin-label>ตรงกลาง</small>
            </div>
            <div class="contact-pad" data-contact-pad>
              <span class="contact-dot" data-contact-dot></span>
            </div>
            <button type="button" data-contact-center>คืนจุดตรงกลาง</button>
          </div>
          <div class="ar-panel" data-ar-panel ${room.mode === 'ar' ? '' : 'hidden'}>
            <p>โหมด AR</p>
            <span data-ar-status>ตรวจสอบความรองรับ...</span>
            <button type="button" data-ar-start>เริ่ม AR</button>
            <button type="button" data-ar-place hidden>วางโต๊ะ</button>
            <button type="button" data-ar-rotate-left hidden>หมุนซ้าย</button>
            <button type="button" data-ar-rotate-right hidden>หมุนขวา</button>
            <button type="button" data-ar-reposition hidden>ย้ายตำแหน่งโต๊ะ</button>
            <button type="button" data-ar-cancel hidden>ยกเลิก</button>
            <button type="button" data-ar-publish hidden>เผยแพร่จุดยึด</button>
            <button type="button" data-ar-resolve hidden>ค้นหาจุดยึดร่วม</button>
          </div>
          <div class="camera-permission-screen" data-camera-permission hidden>
            <div class="camera-permission-card">
              <div class="camera-permission-icon" aria-hidden="true">◉</div>
              <h2>อนุญาตให้เข้าถึงกล้อง</h2>
              <p>เกมต้องใช้กล้องหลังเพื่อสแกนพื้นและวางโต๊ะสนุกเกอร์ 3 มิติในพื้นที่จริง กรุณาอนุญาตให้ใช้กล้องเพื่อเริ่มต้น</p>
              <span data-camera-error></span>
              <button class="primary-button" type="button" data-camera-permit>อนุญาตและเปิดกล้อง</button>
              <button class="secondary-button" type="button" data-camera-back>กลับ</button>
            </div>
          </div>
          <div class="chat-panel game-chat">
            <header>
              <p>แชทกับเพื่อน</p>
              <span>ข้อความส่งผ่านเซิร์ฟเวอร์</span>
            </header>
            <div class="chat-list"></div>
            <form class="chat-form">
              <input class="chat-input" maxlength="180" placeholder="พิมพ์ข้อความ..." />
              <button type="submit">ส่ง</button>
            </form>
          </div>
        </aside>
      </div>
    </section>
  `, (element) => {
    const canvas = element.querySelector('.game-canvas');
    const scene = createSnookerScene(canvas, {
      clothColor: room.clothColor,
      cueStyle: room.cueStyle,
      localPlayerId: socketClient.session.playerId,
    });
    const cleanups = [];
    let currentMatch = match;
    let currentRoom = room;
    const personalSettings = { ...getSettings(), ...settings };
    let sensitivityPreset = personalSettings.cueSensitivity ?? 'normal';
    let customPullDistance = personalSettings.customPullDistance ?? 180;
    let dragPointerId = null;
    let dragStartY = 0;
    let dragPullDistance = 0;
    let dragActive = false;
    let aim = {
      angle: 0,
      power: 0.5,
      spin: { x: 0, y: 0 },
    };
    let lastAimSent = 0;
    let lastPhysicsEvent = '';
    let arManager = null;
    let publishedAnchor = null;
    const opponentAiming = new OpponentAimingController();
    let opponentInterpolationFrame = 0;
    const isHost = currentRoom.hostId === socketClient.session.playerId;

    const turnElement = element.querySelector('[data-turn]');
    const targetElement = element.querySelector('[data-target]');
    const scoreboard = element.querySelector('[data-scoreboard]');
    const aimingIndicator = element.querySelector('[data-aiming]');
    const powerValue = element.querySelector('[data-power-value]');
    const powerMeter = element.querySelector('[data-power-meter]');
    const pullDistanceValue = element.querySelector('[data-pull-distance]');
    const cueDragZone = element.querySelector('[data-cue-drag-zone]');
    const cueDragHandle = element.querySelector('[data-cue-drag-handle]');
    const arHandGrip = element.querySelector('[data-ar-hand-grip]');
    const arPowerMeter = element.querySelector('[data-ar-power-meter]');
    const sensitivitySelect = element.querySelector('[data-sensitivity]');
    const customPullControl = element.querySelector('[data-custom-pull-control]');
    const customPullInput = element.querySelector('[data-custom-pull]');
    const customPullValue = element.querySelector('[data-custom-pull-value]');
    const contactPad = element.querySelector('[data-contact-pad]');
    const contactDot = element.querySelector('[data-contact-dot]');
    const spinLabel = element.querySelector('[data-spin-label]');
    const gameToast = element.querySelector('[data-game-toast]');
    const arStatus = element.querySelector('[data-ar-status]');
    const arStart = element.querySelector('[data-ar-start]');
    const arPlace = element.querySelector('[data-ar-place]');
    const arRotateLeft = element.querySelector('[data-ar-rotate-left]');
    const arRotateRight = element.querySelector('[data-ar-rotate-right]');
    const arReposition = element.querySelector('[data-ar-reposition]');
    const arCancel = element.querySelector('[data-ar-cancel]');
    const arPublish = element.querySelector('[data-ar-publish]');
    const arResolve = element.querySelector('[data-ar-resolve]');
    const arPlaceCamera = element.querySelector('[data-ar-place-camera]');
    const arRotateLeftCamera = element.querySelector('[data-ar-rotate-left-camera]');
    const arRotateRightCamera = element.querySelector('[data-ar-rotate-right-camera]');
    const arRepositionCamera = element.querySelector('[data-ar-reposition-camera]');
    const arCancelCamera = element.querySelector('[data-ar-cancel-camera]');
    const aimModeSelect = element.querySelector('[data-aim-mode]');
    const orientationStart = element.querySelector('[data-orientation-start]');
    const orientationCalibrate = element.querySelector('[data-orientation-calibrate]');
    const cameraSensitivityInput = element.querySelector('[data-camera-sensitivity]');
    const cameraSensitivityValue = element.querySelector('[data-camera-sensitivity-value]');
    const aimingSensitivityInput = element.querySelector('[data-aiming-sensitivity]');
    const aimingSensitivityValue = element.querySelector('[data-aiming-sensitivity-value]');
    const gameStage = element.querySelector('.game-stage');
    const dragZones = [cueDragZone, arHandGrip];
    const dragHandles = [cueDragHandle, arHandGrip];
    let activeDragZone = null;
    const arVideo = element.querySelector('[data-ar-video]');
    const cameraActive = element.querySelector('[data-camera-active]');
    const cameraPermission = element.querySelector('[data-camera-permission]');
    const cameraPermit = element.querySelector('[data-camera-permit]');
    const cameraBack = element.querySelector('[data-camera-back]');
    const cameraError = element.querySelector('[data-camera-error]');

    function showGameToast(message) {
      gameToast.textContent = message;
      gameToast.classList.add('visible');
      setTimeout(() => gameToast.classList.remove('visible'), 1800);
    }

    function isMyTurn() {
      const current = currentMatch?.players[currentMatch.turnIndex];
      return current?.id === socketClient.session.playerId;
    }

    function updateHUD() {
      if (!currentMatch) return;
      const current = currentMatch.players[currentMatch.turnIndex];
      turnElement.textContent = isMyTurn()
        ? 'ตาของคุณ'
        : `รอ ${current?.name ?? 'คู่ต่อสู้'}`;
      targetElement.textContent = targetLabel(
        currentMatch.currentTarget === 'color'
          ? currentMatch.requiredColor ?? 'color'
          : currentMatch.currentTarget,
      );
      scoreboard.innerHTML = currentMatch.players.map((player, index) => `
        <div class="${index === currentMatch.turnIndex ? 'current' : ''}">
          <span>${escapeHtml(player.name)}</span>
          <strong>${player.score}</strong>
        </div>
      `).join('');
      const dragDisabled = !isMyTurn() || currentMatch.shotInProgress;
      dragZones.forEach((zone) => {
        zone.classList.toggle('disabled', dragDisabled);
        zone.setAttribute('aria-disabled', dragDisabled ? 'true' : 'false');
      });
      if (currentMatch.frameComplete) {
        const winner = currentMatch.players.find(
          (player) => player.id === currentMatch.winnerId,
        );
        showGameToast(winner ? `ผู้ชนะ: ${winner.name}` : 'เสมอ');
        soundSystem.playMatchComplete();
      }
    }

    function processPhysicsEvents(events = []) {
      const eventKey = events.map((event) => `${event.type}:${event.ballId}:${event.a}:${event.b}`).join('|');
      if (eventKey === lastPhysicsEvent) return;
      lastPhysicsEvent = eventKey;
      events.forEach((event) => {
        if (event.type === 'ball-collision') {
          soundSystem.playBallCollision(event.intensity);
        } else if (event.type === 'cushion') {
          soundSystem.playCushion(event.intensity);
        } else if (event.type === 'pocket') {
          soundSystem.playPocket();
        }
      });
    }

    function applyMatch(nextMatch) {
      currentMatch = nextMatch;
      scene.updateMatch(nextMatch);
      processPhysicsEvents(nextMatch.physicsEvents);
      updateHUD();
    }

    function sendAim(force = false) {
      const now = performance.now();
      if (!force && now - lastAimSent < 45) return;
      lastAimSent = now;
      socketClient.sendAim(aim);
    }

    function setLocalAim(nextAim) {
      aim = {
        angle: Number(nextAim.angle) || 0,
        power: Math.max(0.08, Math.min(1, Number(nextAim.power) || 0.5)),
        spin: {
          x: Math.max(-1, Math.min(1, Number(nextAim.spin?.x) || 0)),
          y: Math.max(-1, Math.min(1, Number(nextAim.spin?.y) || 0)),
        },
        pullDistance: Math.max(0, Math.min(1, Number(nextAim.pullDistance) || 0)),
        preparing: Boolean(nextAim.preparing),
        contactPoint: {
          x: Math.max(0, Math.min(1, Number(nextAim.contactPoint?.x) || 0.5)),
          y: Math.max(0, Math.min(1, Number(nextAim.contactPoint?.y) || 0.5)),
        },
      };
      scene.setAim(aim);
      powerValue.textContent = `${Math.round(aim.power * 100)}%`;
      powerMeter.style.width = `${Math.round(aim.power * 100)}%`;
      arPowerMeter.style.height = `${Math.round(aim.power * 100)}%`;
      pullDistanceValue.textContent = `ระยะดึง ${Math.round(aim.pullDistance * 100)}%`;
      dragHandles.forEach((handle) => {
        if (handle === arHandGrip) {
          handle.style.setProperty(
            '--pull-offset',
            `${aim.pullDistance * 92}px`,
          );
        } else {
          handle.style.transform = `translateY(${aim.pullDistance * 92}px)`;
        }
      });
      sendAim();
    }

    scene.setCallbacks({
      onAim(nextAim) {
        setLocalAim(nextAim);
      },
      onMode(mode) {
        element.querySelectorAll('[data-mode]').forEach((button) => {
          button.classList.toggle('active', button.dataset.mode === mode);
        });
      },
    });
    scene.setCloth(room.clothColor);
    scene.setCue(room.cueStyle);
    scene.setAimingMode(personalSettings.aimingMode ?? 'independent');
    scene.setAimingSensitivity(personalSettings.aimingSensitivity ?? 1);
    scene.setCameraSensitivity(personalSettings.cameraSensitivity ?? 1);
    cameraSensitivityInput.value = personalSettings.cameraSensitivity ?? 50;
    aimingSensitivityInput.value = Math.round(
      (personalSettings.aimingSensitivity ?? 1) * 100,
    );
    cameraSensitivityValue.textContent = `${cameraSensitivityInput.value}%`;
    aimingSensitivityValue.textContent = `${aimingSensitivityInput.value}%`;
    aimModeSelect.value = personalSettings.aimingMode ?? 'independent';
    scene.updateMatch(match);
    scene.setAim(aim);

    const handleMatchState = (nextMatch) => applyMatch(nextMatch);
    const handleMatchAim = (payload) => {
      if (payload.playerId === socketClient.session.playerId) return;
      opponentAiming.setTarget(payload.aim);
      aimingIndicator.textContent = `${payload.playerId === currentRoom.hostId ? 'เจ้าของห้อง' : 'เพื่อน'} กำลังเล็ง`;
      aimingIndicator.classList.add('visible');
      clearTimeout(handleMatchAim.timer);
      handleMatchAim.timer = setTimeout(
        () => aimingIndicator.classList.remove('visible'),
        1400,
      );
    };
    const handleMatchShot = (payload) => {
      if (payload.playerId === socketClient.session.playerId) return;
      scene.animateCueStrike({
        pullDistance: payload.shot?.pullDistance ?? 0,
        opponent: true,
        onContact: () => {
          soundSystem.unlock();
          soundSystem.playCue();
        },
      });
    };
    const handleRoomState = (nextRoom) => {
      currentRoom = nextRoom;
      isHostValue = nextRoom.hostId === socketClient.session.playerId;
    };
    let isHostValue = isHost;
    const removeMatchListener = socketClient.on('match:state', handleMatchState);
    const removeAimListener = socketClient.on('match:aim', handleMatchAim);
    const removeShotListener = socketClient.on('match:shot', handleMatchShot);
    const removeRoomListener = socketClient.on('room:state', handleRoomState);
    cleanups.push(
      removeMatchListener,
      removeAimListener,
      removeShotListener,
      removeRoomListener,
    );

    function updateOpponentAiming() {
      const interpolated = opponentAiming.update();
      if (interpolated) {
        scene.setOpponentAim(interpolated);
      }
      opponentInterpolationFrame = requestAnimationFrame(updateOpponentAiming);
    }
    opponentInterpolationFrame = requestAnimationFrame(updateOpponentAiming);
    cleanups.push(() => cancelAnimationFrame(opponentInterpolationFrame));

    const updateSpin = (event) => {
      const rect = contactPad.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
      aim.spin.x = (x - 0.5) * 2;
      aim.spin.y = (0.5 - y) * 2;
      aim.contactPoint = { x, y };
      contactDot.style.left = `${x * 100}%`;
      contactDot.style.top = `${y * 100}%`;
      const horizontal = Math.abs(aim.spin.x) > 0.3
        ? (aim.spin.x > 0 ? 'ขวา' : 'ซ้าย')
        : '';
      const vertical = Math.abs(aim.spin.y) > 0.3
        ? (aim.spin.y > 0 ? 'บน' : 'ล่าง')
        : '';
      spinLabel.textContent = `${vertical}${horizontal || 'ตรงกลาง'}`;
      setLocalAim(aim);
    };

    const handleContactDown = (event) => {
      event.preventDefault();
      contactPad.setPointerCapture?.(event.pointerId);
      updateSpin(event);
    };
    const handleContactMove = (event) => {
      if (!contactPad.hasPointerCapture?.(event.pointerId)) return;
      updateSpin(event);
    };
    contactPad.addEventListener('pointerdown', handleContactDown);
    contactPad.addEventListener('pointermove', handleContactMove);
    cleanups.push(() => {
      contactPad.removeEventListener('pointerdown', handleContactDown);
      contactPad.removeEventListener('pointermove', handleContactMove);
    });

    const handleCenter = () => {
      aim.spin = { x: 0, y: 0 };
      contactDot.style.left = '50%';
      contactDot.style.top = '50%';
      spinLabel.textContent = 'ตรงกลาง';
      setLocalAim(aim);
    };
    element.querySelector('[data-contact-center]').addEventListener('click', handleCenter);
    cleanups.push(() => {
      element.querySelector('[data-contact-center]')
        .removeEventListener('click', handleCenter);
    });

    function resetCueDrag() {
      dragActive = false;
      dragPointerId = null;
      dragPullDistance = 0;
      activeDragZone = null;
      dragZones.forEach((zone) => zone.classList.remove('dragging'));
      dragHandles.forEach((handle) => {
        if (handle === arHandGrip) {
          handle.style.setProperty('--pull-offset', '0px');
        } else {
          handle.style.transform = 'translateY(0)';
        }
      });
      arPowerMeter.style.height = '0';
      setLocalAim({
        ...aim,
        power: 0.08,
        pullDistance: 0,
        preparing: false,
      });
    }

    async function releaseCueShot() {
      if (!dragActive) return;
      dragActive = false;
      dragZones.forEach((zone) => zone.classList.remove('dragging'));
      const pullDistance = dragPullDistance;
      if (pullDistance < 0.03) {
        resetCueDrag();
        return;
      }

      const shotAim = {
        ...aim,
        power: mapPullDistanceToPower(pullDistance),
        pullDistance,
        preparing: false,
      };
      setLocalAim(shotAim);
      sendAim(true);
      const response = await socketClient.shoot({
        angle: shotAim.angle,
        power: shotAim.power,
        spin: shotAim.spin,
        contactPoint: shotAim.contactPoint,
        pullDistance,
        shotId: crypto.randomUUID?.() ?? `shot-${Date.now()}`,
      });
      if (!response.ok) {
        toast.show(response.error);
        resetCueDrag();
        return;
      }
      scene.animateCueStrike({
        pullDistance,
        onContact: () => {
          soundSystem.unlock();
          soundSystem.playCue();
        },
      });
      resetCueDrag();
    }

    function updateCueDrag(event) {
      if (!dragActive || event.pointerId !== dragPointerId) return;
      const maxPullPixels = getMaxPullPixels(
        sensitivityPreset,
        customPullDistance,
      );
      dragPullDistance = calculatePullDistance(
        event.clientY - dragStartY,
        maxPullPixels,
      );
      const power = mapPullDistanceToPower(dragPullDistance);
      setLocalAim({
        ...aim,
        power,
        pullDistance: dragPullDistance,
        preparing: true,
      });
    }

    const handleCueDragDown = (event) => {
      if (!isMyTurn() || currentMatch.shotInProgress) return;
      event.preventDefault();
      dragActive = true;
      activeDragZone = event.currentTarget;
      dragPointerId = event.pointerId;
      dragStartY = event.clientY;
      dragPullDistance = 0;
      activeDragZone.setPointerCapture?.(event.pointerId);
      dragZones.forEach((zone) => zone.classList.remove('dragging'));
      activeDragZone.classList.add('dragging');
      setLocalAim({
        ...aim,
        power: 0.08,
        pullDistance: 0,
        preparing: true,
      });
    };
    const handleCueDragMove = (event) => {
      event.preventDefault();
      updateCueDrag(event);
    };
    const handleCueDragUp = (event) => {
      if (event.pointerId !== dragPointerId) return;
      updateCueDrag(event);
      releaseCueShot();
    };
    const handleCueDragCancel = () => resetCueDrag();

    dragZones.forEach((zone) => {
      zone.addEventListener('pointerdown', handleCueDragDown);
      zone.addEventListener('pointermove', handleCueDragMove);
      zone.addEventListener('pointerup', handleCueDragUp);
      zone.addEventListener('pointercancel', handleCueDragCancel);
    });
    cleanups.push(() => {
      dragZones.forEach((zone) => {
        zone.removeEventListener('pointerdown', handleCueDragDown);
        zone.removeEventListener('pointermove', handleCueDragMove);
        zone.removeEventListener('pointerup', handleCueDragUp);
        zone.removeEventListener('pointercancel', handleCueDragCancel);
      });
    });

    sensitivitySelect.value = sensitivityPreset;
    customPullControl.hidden = sensitivityPreset !== 'custom';
    customPullInput.value = customPullDistance;
    customPullValue.textContent = `${customPullDistance}px`;
    const handleSensitivity = () => {
      sensitivityPreset = sensitivitySelect.value;
      customPullControl.hidden = sensitivityPreset !== 'custom';
      saveSettings({
        cueSensitivity: sensitivityPreset,
        customPullDistance,
      });
    };

    const handleAimMode = () => {
      scene.setAimingMode(aimModeSelect.value);
      saveSettings({ aimingMode: aimModeSelect.value });
    };
    const handleOrientationStart = async () => {
      const result = await scene.requestOrientationPermission();
      if (!result.ok && !result.unavailable) {
        toast.show(result.denied
          ? 'ยังไม่ได้อนุญาตให้ใช้เซ็นเซอร์อุปกรณ์'
          : 'ไม่สามารถใช้เซ็นเซอร์อุปกรณ์ได้');
      }
    };
    const handleOrientationCalibrate = () => {
      if (!scene.calibrateOrientation()) {
        toast.show('ยังไม่มีข้อมูลเซ็นเซอร์สำหรับปรับทิศทาง');
      }
    };
    const handleCameraSensitivity = () => {
      const value = Number(cameraSensitivityInput.value);
      cameraSensitivityValue.textContent = `${value}%`;
      scene.setCameraSensitivity(value);
      saveSettings({ cameraSensitivity: value });
    };
    const handleAimingSensitivity = () => {
      const value = Number(aimingSensitivityInput.value);
      aimingSensitivityValue.textContent = `${value}%`;
      scene.setAimingSensitivity(value / 100);
      saveSettings({ aimingSensitivity: value / 100 });
    };
    aimModeSelect.addEventListener('change', handleAimMode);
    orientationStart.addEventListener('click', handleOrientationStart);
    orientationCalibrate.addEventListener('click', handleOrientationCalibrate);
    cameraSensitivityInput.addEventListener('input', handleCameraSensitivity);
    aimingSensitivityInput.addEventListener('input', handleAimingSensitivity);
    cleanups.push(() => {
      aimModeSelect.removeEventListener('change', handleAimMode);
      orientationStart.removeEventListener('click', handleOrientationStart);
      orientationCalibrate.removeEventListener('click', handleOrientationCalibrate);
      cameraSensitivityInput.removeEventListener('input', handleCameraSensitivity);
      aimingSensitivityInput.removeEventListener('input', handleAimingSensitivity);
    });
    const handleCustomPull = () => {
      customPullDistance = Number(customPullInput.value);
      customPullValue.textContent = `${customPullDistance}px`;
      saveSettings({
        cueSensitivity: sensitivityPreset,
        customPullDistance,
      });
    };
    sensitivitySelect.addEventListener('change', handleSensitivity);
    customPullInput.addEventListener('input', handleCustomPull);
    cleanups.push(() => {
      sensitivitySelect.removeEventListener('change', handleSensitivity);
      customPullInput.removeEventListener('input', handleCustomPull);
    });

    element.querySelectorAll('[data-mode]').forEach((button) => {
      const handleMode = () => scene.setMode(button.dataset.mode);
      button.addEventListener('click', handleMode);
      cleanups.push(() => button.removeEventListener('click', handleMode));
    });

    element.querySelectorAll('[data-camera]').forEach((button) => {
      const handleCamera = () => scene.setCameraPreset(button.dataset.camera);
      button.addEventListener('click', handleCamera);
      cleanups.push(() => button.removeEventListener('click', handleCamera));
    });
    const resetCamera = () => scene.resetCamera();
    element.querySelector('[data-camera-reset]').addEventListener('click', resetCamera);
    cleanups.push(() => {
      element.querySelector('[data-camera-reset]')
        .removeEventListener('click', resetCamera);
    });

    const handleBack = () => onBack();
    element.querySelector('[data-back]').addEventListener('click', handleBack);
    cleanups.push(() => {
      element.querySelector('[data-back]').removeEventListener('click', handleBack);
    });

    const cleanupChat = mountChatPanel(
      element.querySelector('.game-chat'),
      socketClient,
    );
    cleanups.push(cleanupChat);

    arManager = new ARManager({
      renderer: scene.getRenderer(),
      scene: scene.getScene(),
      tableGroup: scene.getTableGroup(),
      socketClient,
      videoElement: arVideo,
      onCameraActive: (active, mode) => {
        cameraActive.hidden = !active;
        cameraActive.classList.toggle('xr-active', active && mode === 'xr');
        cameraActive.setAttribute('aria-hidden', active ? 'false' : 'true');
        if (active && canvas.parentElement !== cameraActive) {
          cameraActive.appendChild(canvas);
          scene.setRenderStage(cameraActive);
        } else if (!active && canvas.parentElement !== gameStage) {
          gameStage.appendChild(canvas);
          scene.setRenderStage(gameStage);
        }
      },
      onStatus: (message) => {
        arStatus.textContent = message;
      },
    });
    let autoCameraStarted = false;
    async function startARCamera({ requestOrientation = false } = {}) {
      cameraPermit.disabled = true;
      cameraPermit.textContent = 'กำลังเปิดกล้องหลัง...';
      cameraError.textContent = '';
      if (requestOrientation) {
        await scene.requestOrientationPermission();
      }
      const cameraResult = await arManager.requestRearCamera();
      if (!cameraResult.ok) {
        cameraError.textContent = cameraResult.error;
        cameraPermit.disabled = false;
        cameraPermit.textContent = 'ลองอีกครั้ง';
        return false;
      }
      const result = await arManager.start();
      if (result.ok) {
        cameraPermission.hidden = true;
        arPlace.hidden = false;
        arRotateLeft.hidden = false;
        arRotateRight.hidden = false;
        arCancel.hidden = false;
        arPlaceCamera.hidden = false;
        arRotateLeftCamera.hidden = false;
        arRotateRightCamera.hidden = false;
        arCancelCamera.hidden = false;
        return true;
      }
      if (result.cameraPreview) {
        cameraPermission.hidden = true;
        arStatus.textContent = `${result.error} · ใช้โหมด 3D ปกติ`;
        return true;
      }
      cameraError.textContent = result.error;
      cameraPermit.disabled = false;
      cameraPermit.textContent = 'ลองอีกครั้ง';
      return false;
    }
    const handleArStart = async () => {
      cameraPermission.hidden = false;
      cameraError.textContent = '';
    };
    const handleCameraPermit = async () => {
      await startARCamera({ requestOrientation: true });
    };
    const handleCameraBack = () => {
      cameraPermission.hidden = true;
      arManager.stopCamera();
      cameraActive.hidden = true;
    };
    const handleArPlace = async () => {
      const result = await arManager.placeAtHitTest();
      if (result.ok) {
        publishedAnchor = result.anchor;
        arPlace.hidden = true;
        arRotateLeft.hidden = true;
        arRotateRight.hidden = true;
        arReposition.hidden = false;
        arCancel.hidden = true;
        arPlaceCamera.hidden = true;
        arRotateLeftCamera.hidden = true;
        arRotateRightCamera.hidden = true;
        arRepositionCamera.hidden = false;
        arCancelCamera.hidden = true;
        arPublish.hidden = !isHostValue;
        arResolve.hidden = isHostValue;
      } else {
        arStatus.textContent = result.error;
      }
    };
    const handleArRotateLeft = () => arManager.rotate(-Math.PI / 18);
    const handleArRotateRight = () => arManager.rotate(Math.PI / 18);
    const handleArReposition = () => {
      arManager.reposition();
      arPlace.hidden = false;
      arRotateLeft.hidden = false;
      arRotateRight.hidden = false;
      arReposition.hidden = true;
      arCancel.hidden = false;
      arPlaceCamera.hidden = false;
      arRotateLeftCamera.hidden = false;
      arRotateRightCamera.hidden = false;
      arRepositionCamera.hidden = true;
      arCancelCamera.hidden = false;
    };
    const handleArCancel = () => {
      arManager.cancel();
      arPlace.hidden = true;
      arRotateLeft.hidden = true;
      arRotateRight.hidden = true;
      arReposition.hidden = false;
      arCancel.hidden = true;
      arPlaceCamera.hidden = true;
      arRotateLeftCamera.hidden = true;
      arRotateRightCamera.hidden = true;
      arRepositionCamera.hidden = false;
      arCancelCamera.hidden = true;
      arManager.stopCamera();
      cameraActive.hidden = true;
    };
    const handleArPublish = async () => {
      if (!publishedAnchor) return;
      const response = await arManager.publish(publishedAnchor);
      if (!response.ok) arStatus.textContent = response.error;
    };
    const handleArResolve = async () => {
      const response = await arManager.resolve();
      if (!response.ok) arStatus.textContent = response.error;
    };
    arStart.addEventListener('click', handleArStart);
    cameraPermit.addEventListener('click', handleCameraPermit);
    cameraBack.addEventListener('click', handleCameraBack);
    arPlace.addEventListener('click', handleArPlace);
    arRotateLeft.addEventListener('click', handleArRotateLeft);
    arRotateRight.addEventListener('click', handleArRotateRight);
    arReposition.addEventListener('click', handleArReposition);
    arCancel.addEventListener('click', handleArCancel);
    arPublish.addEventListener('click', handleArPublish);
    arResolve.addEventListener('click', handleArResolve);
    arPlaceCamera.addEventListener('click', handleArPlace);
    arRotateLeftCamera.addEventListener('click', handleArRotateLeft);
    arRotateRightCamera.addEventListener('click', handleArRotateRight);
    arRepositionCamera.addEventListener('click', handleArReposition);
    arCancelCamera.addEventListener('click', handleArCancel);
    cleanups.push(() => {
      arStart.removeEventListener('click', handleArStart);
      cameraPermit.removeEventListener('click', handleCameraPermit);
      cameraBack.removeEventListener('click', handleCameraBack);
      arPlace.removeEventListener('click', handleArPlace);
      arRotateLeft.removeEventListener('click', handleArRotateLeft);
      arRotateRight.removeEventListener('click', handleArRotateRight);
      arReposition.removeEventListener('click', handleArReposition);
      arCancel.removeEventListener('click', handleArCancel);
      arPublish.removeEventListener('click', handleArPublish);
      arResolve.removeEventListener('click', handleArResolve);
      arPlaceCamera.removeEventListener('click', handleArPlace);
      arRotateLeftCamera.removeEventListener('click', handleArRotateLeft);
      arRotateRightCamera.removeEventListener('click', handleArRotateRight);
      arRepositionCamera.removeEventListener('click', handleArReposition);
      arCancelCamera.removeEventListener('click', handleArCancel);
    });

    Promise.all([
      arManager.detect(),
      arManager.detectCamera(),
    ]).then(([arDetection, cameraDetection]) => {
      arStatus.textContent = cameraDetection.supported
        ? arDetection.message
        : cameraDetection.message;
    });

    if (room.mode === 'ar') {
      cameraPermission.hidden = false;
      arManager.getCameraPermissionState().then(async (permissionState) => {
        if (permissionState === 'granted' && !autoCameraStarted) {
          autoCameraStarted = true;
          await startARCamera();
        } else if (permissionState === 'denied') {
          cameraError.textContent =
            'คุณยังไม่ได้อนุญาตให้ใช้กล้อง กรุณาเปิดสิทธิ์กล้องในการตั้งค่าเบราว์เซอร์';
          cameraPermit.textContent = 'ลองอีกครั้ง';
        }
      });
    }

    scene.setARManager(arManager);

    updateHUD();
    return () => {
      cleanups.splice(0).forEach((cleanup) => cleanup());
      opponentAiming.clear();
      arManager?.stop();
      scene.destroy();
    };
  });
}
