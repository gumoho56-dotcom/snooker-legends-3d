```js
import './styles/global.css';
import './style.css';
import './styles/screens.css';

import { bootstrapApplication } from './app.js';
import { startRearCamera } from './camera.js';

// ป้องกันการเริ่มระบบซ้ำ
let appStarted = false;

// ป้องกันการเรียกปุ่มซ้ำระหว่างเปิดกล้อง
let cameraStarting = false;

// ใช้สำหรับให้ปุ่มทำงานต่อหลังเปิดกล้องสำเร็จ
let allowNextClick = false;

/**
 * เริ่มระบบเกม
 */
function startGameApplication() {
  if (appStarted) return;

  appStarted = true;
  bootstrapApplication();
}

/**
 * เปิดกล้องหลังทันทีเมื่อกดเล่น
 */
async function openCameraAndContinue(button) {
  if (cameraStarting) return;

  cameraStarting = true;

  const video = document.querySelector('#cameraVideo');

  try {
    if (!video) {
      throw new Error('ไม่พบ video element #cameraVideo ใน index.html');
    }

    // แสดงภาพกล้อง
    video.hidden = false;
    video.style.display = 'block';

    // เปิดกล้องหลัง
    await startRearCamera(video);

    // เปิดกล้องสำเร็จ ให้ปุ่มเดิมทำงานต่อ
    allowNextClick = true;
    button.click();

  } catch (error) {
    console.error('Camera error:', error);

    alert(
      'ไม่สามารถเปิดกล้องได้\n\n' +
      'กรุณาอนุญาตให้เว็บไซต์ใช้กล้อง และเปิดเว็บไซต์ผ่าน HTTPS'
    );

  } finally {
    cameraStarting = false;
  }
}

/**
 * ตรวจจับการกดปุ่มเล่น
 */
document.addEventListener(
  'click',
  (event) => {
    const button = event.target.closest(
      '[data-action="play"],' +
      '[data-action="online"],' +
      '[data-action="bot"]'
    );

    if (!button) return;

    // เป็นการคลิกต่อจากการเปิดกล้องสำเร็จ
    if (allowNextClick) {
      allowNextClick = false;
      return;
    }

    // หยุดการทำงานเดิมชั่วคราว
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();

    // เปิดกล้องก่อน แล้วค่อยให้ระบบเกมทำงาน
    openCameraAndContinue(button);
  },
  true
);

// เริ่มระบบเกมตามปกติ
startGameApplication();
```
