import { Toast } from './components/Toast.js';
import { createAppStore } from './state/appStore.js';
import { createTablePreview } from './three/TablePreview.js';
import { SocketClient } from './multiplayer/SocketClient.js';
import { ScreenManager } from './ui/ScreenManager.js';
import { OrientationManager } from './ui/OrientationManager.js';
import {
  renderCreateRoomScreen,
  renderJoinRoomScreen,
  renderLobbyScreen,
} from './ui/RoomScreens.js';
import { renderGameScreen } from './ui/GameScreen.js';
import { SoundSystem } from './game/SoundSystem.js';

const actionMessages = {
  friends: 'ยังไม่มีข้อความหรือคำเชิญเพื่อน',
  notifications: 'ยังไม่มีการแจ้งเตือนห้อง',
  settings: 'กำลังเปิดการตั้งค่า...',
};

export function bootstrapApplication({ root = document, windowObject = window } = {}) {
  const store = createAppStore({
    screen: 'home',
    connection: 'ready',
    ready: false,
  });
  const toastElement = root.querySelector('.toast');
  const toast = new Toast(toastElement);
  const cleanupCallbacks = [];
  const socketClient = new SocketClient();
  const soundSystem = new SoundSystem();
  const screenManager = new ScreenManager({
    menuElement: root.querySelector('.menu-shell'),
    layerElement: root.querySelector('.screen-layer'),
  });
  const orientationManager = new OrientationManager({
    root,
    windowObject,
  });
  const actionTimes = new WeakMap();
  const repeatActionInterval = 350;

  function reportError(message, error) {
    console.error(message, error);
    toast.show('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
  }

  function handleAction(event) {
    const button = event.currentTarget;
    const action = button.dataset.action;
    const now = windowObject.performance.now();
    const previousActionTime = actionTimes.get(button) ?? 0;

    if (event.detail > 1 || now - previousActionTime < repeatActionInterval) {
      event.preventDefault();
      return;
    }

    actionTimes.set(button, now);

    button.classList.add('pressed');
    windowObject.setTimeout(() => button.classList.remove('pressed'), 180);

    store.setState({ activeAction: action });
    soundSystem.playButton();
    if (action === 'create-room') {
      orientationManager.enterGameplay();
      openCreateRoom();
    } else if (action === 'join-room') {
      orientationManager.enterGameplay();
      openJoinRoom();
    } else {
      toast.show(actionMessages[action] ?? 'กำลังเตรียมหน้าจอ...');
    }
  }

  async function ensureConnected() {
    try {
      await socketClient.connect();
      return true;
    } catch (error) {
      orientationManager.leaveGameplay();
      toast.show(error.message || 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์');
      return false;
    }
  }

  function openLobby(room) {
    renderLobbyScreen({
      screenManager,
      socketClient,
      toast,
      initialRoom: room,
      onBack: () => {
        orientationManager.leaveGameplay();
        screenManager.back();
      },
      onGameStart: () => orientationManager.enterGameplay(true),
      onGame: (currentRoom, currentMatch) => {
        renderGameScreen({
          screenManager,
          socketClient,
          toast,
          room: currentRoom,
          match: currentMatch,
          onBack: () => {
            orientationManager.leaveGameplay();
            screenManager.back();
          },
          soundSystem,
          settings: {},
        });
      },
    });
  }

  async function openCreateRoom() {
    if (!(await ensureConnected())) return;
    renderCreateRoomScreen({
      screenManager,
      socketClient,
      toast,
      onBack: () => {
        orientationManager.leaveGameplay();
        screenManager.back();
      },
      onLobby: openLobby,
    });
  }

  async function openJoinRoom() {
    if (!(await ensureConnected())) return;
    renderJoinRoomScreen({
      screenManager,
      socketClient,
      toast,
      onBack: () => {
        orientationManager.leaveGameplay();
        screenManager.back();
      },
      onLobby: openLobby,
    });
  }

  root.querySelectorAll('[data-action]').forEach((button) => {
    button.addEventListener('click', handleAction);
    cleanupCallbacks.push(() => button.removeEventListener('click', handleAction));
  });

  const handleWindowError = (event) => {
    reportError('ไม่สามารถเริ่มส่วนประกอบของเกมได้', event.error ?? event.message);
  };
  const handleUnhandledRejection = (event) => {
    reportError('เกิดข้อผิดพลาดที่ไม่ได้รับการจัดการ', event.reason);
  };
  windowObject.addEventListener('error', handleWindowError);
  windowObject.addEventListener('unhandledrejection', handleUnhandledRejection);
  cleanupCallbacks.push(() => {
    windowObject.removeEventListener('error', handleWindowError);
    windowObject.removeEventListener('unhandledrejection', handleUnhandledRejection);
  });

  try {
    const previewCleanup = createTablePreview(root.querySelector('#table-preview'));
    if (previewCleanup) {
      cleanupCallbacks.push(previewCleanup);
    }
  } catch (error) {
    reportError('ไม่สามารถเริ่มภาพตัวอย่างโต๊ะสนุกเกอร์', error);
  }

  store.setState({ ready: true });

  return {
    store,
    destroy() {
      cleanupCallbacks.splice(0).forEach((cleanup) => cleanup());
      screenManager.close();
      orientationManager.destroy();
      socketClient.disconnect();
      soundSystem.destroy();
      toast.destroy();
    },
  };
}
