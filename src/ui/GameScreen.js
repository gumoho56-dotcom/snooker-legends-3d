import { createSnookerScene } from '../game/SnookerScene.js';
import { ARManager } from '../ar/ARManager.js';
import { mountChatPanel } from './ChatPanel.js';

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
          <label class="power-control">
            <span>แรงแทง <b data-power-value>50%</b></span>
            <input data-power type="range" min="8" max="100" value="50" />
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
          <div class="shot-actions">
            <button class="primary-button" type="button" data-shoot>แทงลูก</button>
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
    let aim = {
      angle: 0,
      power: 0.5,
      spin: { x: 0, y: 0 },
    };
    let lastAimSent = 0;
    let lastPhysicsEvent = '';
    let arManager = null;
    let publishedAnchor = null;
    const isHost = currentRoom.hostId === socketClient.session.playerId;

    const turnElement = element.querySelector('[data-turn]');
    const targetElement = element.querySelector('[data-target]');
    const scoreboard = element.querySelector('[data-scoreboard]');
    const aimingIndicator = element.querySelector('[data-aiming]');
    const powerInput = element.querySelector('[data-power]');
    const powerValue = element.querySelector('[data-power-value]');
    const shootButton = element.querySelector('[data-shoot]');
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
      shootButton.disabled = !isMyTurn() || currentMatch.shotInProgress;
      shootButton.textContent = currentMatch.shotInProgress
        ? 'ลูกกำลังเคลื่อนที่'
        : isMyTurn() ? 'แทงลูก' : 'รอคู่ต่อสู้';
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
      };
      scene.setAim(aim);
      powerInput.value = Math.round(aim.power * 100);
      powerValue.textContent = `${powerInput.value}%`;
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
    scene.updateMatch(match);
    scene.setAim(aim);

    const handleMatchState = (nextMatch) => applyMatch(nextMatch);
    const handleMatchAim = (payload) => {
      if (payload.playerId === socketClient.session.playerId) return;
      scene.setOpponentAim(payload.aim);
      aimingIndicator.textContent = `${payload.playerId === currentRoom.hostId ? 'เจ้าของห้อง' : 'เพื่อน'} กำลังเล็ง`;
      aimingIndicator.classList.add('visible');
      clearTimeout(handleMatchAim.timer);
      handleMatchAim.timer = setTimeout(
        () => aimingIndicator.classList.remove('visible'),
        1400,
      );
    };
    const handleMatchShot = () => {
      soundSystem.playCue();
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

    const handlePower = () => {
      aim.power = Number(powerInput.value) / 100;
      powerValue.textContent = `${powerInput.value}%`;
      setLocalAim(aim);
    };
    powerInput.addEventListener('input', handlePower);
    cleanups.push(() => powerInput.removeEventListener('input', handlePower));

    const updateSpin = (event) => {
      const rect = contactPad.getBoundingClientRect();
      const x = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
      const y = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
      aim.spin.x = (x - 0.5) * 2;
      aim.spin.y = (0.5 - y) * 2;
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

    const handleShoot = async () => {
      if (!isMyTurn() || currentMatch.shotInProgress) return;
      soundSystem.unlock();
      soundSystem.playCue();
      const response = await socketClient.shoot({
        angle: aim.angle,
        power: aim.power,
        spin: aim.spin,
        shotId: crypto.randomUUID?.() ?? `shot-${Date.now()}`,
      });
      if (!response.ok) toast.show(response.error);
    };
    shootButton.addEventListener('click', handleShoot);
    cleanups.push(() => shootButton.removeEventListener('click', handleShoot));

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
      onStatus: (message) => {
        arStatus.textContent = message;
      },
    });
    const handleArStart = async () => {
      const result = await arManager.start();
      if (result.ok) {
        arPlace.hidden = false;
        arRotateLeft.hidden = false;
        arRotateRight.hidden = false;
        arCancel.hidden = false;
      }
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
    };
    const handleArCancel = () => {
      arManager.cancel();
      arPlace.hidden = true;
      arRotateLeft.hidden = true;
      arRotateRight.hidden = true;
      arReposition.hidden = false;
      arCancel.hidden = true;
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
    arPlace.addEventListener('click', handleArPlace);
    arRotateLeft.addEventListener('click', handleArRotateLeft);
    arRotateRight.addEventListener('click', handleArRotateRight);
    arReposition.addEventListener('click', handleArReposition);
    arCancel.addEventListener('click', handleArCancel);
    arPublish.addEventListener('click', handleArPublish);
    arResolve.addEventListener('click', handleArResolve);
    cleanups.push(() => {
      arStart.removeEventListener('click', handleArStart);
      arPlace.removeEventListener('click', handleArPlace);
      arRotateLeft.removeEventListener('click', handleArRotateLeft);
      arRotateRight.removeEventListener('click', handleArRotateRight);
      arReposition.removeEventListener('click', handleArReposition);
      arCancel.removeEventListener('click', handleArCancel);
      arPublish.removeEventListener('click', handleArPublish);
      arResolve.removeEventListener('click', handleArResolve);
    });

    arManager.detect().then((detection) => {
      arStatus.textContent = detection.message;
      arStart.disabled = !detection.supported;
    });

    scene.setARManager(arManager);

    updateHUD();
    return () => {
      cleanups.splice(0).forEach((cleanup) => cleanup());
      arManager?.stop();
      scene.destroy();
    };
  });
}
