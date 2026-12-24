import { Toast } from './components/Toast.js';
import { createAppStore } from './state/appStore.js';
import { createTablePreview } from './three/TablePreview.js';
import { SocketClient } from './multiplayer/SocketClient.js';
import { ScreenManager } from './ui/ScreenManager.js';
import { OrientationManager } from './ui/OrientationManager.js';
import { installTouchGuard } from './ui/TouchGuard.js';
import {
  renderCreateRoomScreen,
  renderJoinRoomScreen,
  renderLobbyScreen,
} from './ui/RoomScreens.js';
import { renderGameScreen } from './ui/GameScreen.js';
import { SoundSystem } from './game/SoundSystem.js';
import { LocalMatchClient } from './multiplayer/LocalMatchClient.js';
import {
  renderBotSetupScreen,
  renderOnlineModeScreen,
} from './ui/ModeScreens.js';

const actionMessages = {
  friends: 'ยังไม่มีข้อความหรือคำเชิญเพื่อน',
  notifications: 'ยังไม่มีการแจ้งเตือนห้อง',
  settings: 'กำลังเปิดการตั้งค่า...',
};

function getInstantBotConfig() {
  let playerName = 'LEGEND_01';
  try {
    playerName = localStorage.getItem('snooker-display-name') || playerName;
  } catch {
    // Local storage is optional.
  }
  return {
    playerName,
    difficulty: 'normal',
    cueStyle: 'classic-wood',
  };
}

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
  void orientationManager.startImmediately();
  const removeTouchGuard = installTouchGuard({
    root,
    windowObject,
  });

  function reportError(message, error) {
    console.error(message, error);
    toast.show('เกิดข้อผิดพลาด กรุณาลองใหม่อีกครั้ง');
  }

  function handleAction(event) {
    const button = event.currentTarget;
    const action = button.dataset.action;
    button.classList.add('pressed');
    windowObject.setTimeout(() => button.classList.remove('pressed'), 180);

    store.setState({ activeAction: action });
    soundSystem.playButton();
    if (action === 'online') {
      orientationManager.enterGameplay();
      openOnlineMode();
    } else if (action === 'bot') {
      orientationManager.enterGameplay();
      openBotMatch(getInstantBotConfig());
    } else {
      toast.show(actionMessages[action] ?? 'กำลังเตรียมหน้าจอ...');
    }

    function openOnlineMode() {
      renderOnlineModeScreen({
        screenManager,
        onBack: () => screenManager.back(),
        onCreateRoom: openCreateRoom,
        onJoinRoom: openJoinRoom,
      });
    }

    function openBotSetup() {
      renderBotSetupScreen({
        screenManager,
        onBack: () => screenManager.back(),
        onStart: (config) => {
          openBotMatch(config);
        },
      });
    }

    function openBotMatch(config) {
      const localClient = new LocalMatchClient(config);
      const started = localClient.start();
      renderGameScreen({
        screenManager,
        socketClient: localClient,
        toast,
        room: started.room,
        match: started.match,
        onBack: () => {
          localClient.disconnect();
          screenManager.back();
        },
        soundSystem,
        settings: {},
      });
    }
  }

  async function ensureConnected() {
    try {
      await socketClient.connect();
      return true;
    } catch (error) {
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
      onBack: () => screenManager.back(),
      onGameStart: () => orientationManager.enterGameplay(true),
      onGame: (currentRoom, currentMatch) => {
        renderGameScreen({
          screenManager,
          socketClient,
          toast,
          room: currentRoom,
          match: currentMatch,
          onBack: () => screenManager.back(),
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
      onBack: () => screenManager.back(),
      onLobby: openLobby,
    });
  }

  async function openJoinRoom() {
    if (!(await ensureConnected())) return;
    renderJoinRoomScreen({
      screenManager,
      socketClient,
      toast,
      onBack: () => screenManager.back(),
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
      removeTouchGuard();
      screenManager.close();
      orientationManager.destroy();
      socketClient.disconnect();
      soundSystem.destroy();
      toast.destroy();
    },
  };
}
