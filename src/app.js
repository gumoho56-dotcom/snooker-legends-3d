import { Toast } from './components/Toast.js';
import { createAppStore } from './state/appStore.js';
import { createTablePreview } from './three/TablePreview.js';

const actionMessages = {
  'create-room': 'ระบบสร้างห้องจะพร้อมใช้งานในขั้นถัดไป',
  'join-room': 'ระบบเข้าร่วมห้องจะพร้อมใช้งานในขั้นถัดไป',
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
    toast.show(actionMessages[action] ?? 'กำลังเตรียมหน้าจอ...');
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
      toast.destroy();
    },
  };
}
