import { mountChatPanel } from './ChatPanel.js';

const CLOTH_OPTIONS = [
  ['classic-green', 'เขียวคลาสสิก'],
  ['emerald', 'เขียวมรกต'],
  ['dark-green', 'เขียวเข้ม'],
  ['blue', 'น้ำเงิน'],
  ['burgundy', 'แดงเข้ม'],
  ['black', 'ดำ'],
];

const CUE_OPTIONS = [
  ['classic-wood', 'ไม้คลาสสิก'],
  ['professional-dark', 'ไม้ดำมืออาชีพ'],
  ['premium-gold', 'ไม้ทองพรีเมียม'],
  ['carbon', 'คาร์บอนไฟเบอร์'],
];

function escapeHtml(value) {
  const element = document.createElement('span');
  element.textContent = value;
  return element.innerHTML;
}

function statusLabel(status) {
  return {
    waiting: 'กำลังรอผู้เล่น',
    full: 'ห้องเต็ม',
    ready: 'พร้อมเริ่ม',
    playing: 'กำลังเล่น',
    complete: 'จบเกม',
    closed: 'ห้องปิดแล้ว',
  }[status] ?? status;
}

function getStoredName() {
  try {
    return localStorage.getItem('snooker-display-name') ?? 'LEGEND_01';
  } catch {
    return 'LEGEND_01';
  }
}

function saveStoredName(name) {
  try {
    localStorage.setItem('snooker-display-name', name);
  } catch {
    // Storage is optional.
  }
}

export function renderCreateRoomScreen({
  screenManager,
  socketClient,
  toast,
  onBack,
  onLobby,
}) {
  screenManager.open(`
    <section class="screen-panel room-create-screen">
      <header class="screen-header">
        <button class="back-button" type="button" data-back>‹ กลับ</button>
        <div>
          <p>สร้างห้องเล่นกับเพื่อน</p>
          <h2>สร้างห้องสนุกเกอร์</h2>
        </div>
      </header>
      <form class="room-form" novalidate>
        <label>
          <span>ชื่อห้อง</span>
          <input name="roomName" maxlength="24" required value="ห้องสนุกเกอร์ของเรา" />
        </label>
        <label>
          <span>ชื่อผู้เล่น</span>
          <input name="playerName" maxlength="24" required value="${escapeHtml(getStoredName())}" />
        </label>
        <div class="form-row">
          <label>
            <span>ประเภทห้อง</span>
            <select name="isPublic">
              <option value="true">ห้องสาธารณะ</option>
              <option value="false">ห้องส่วนตัว</option>
            </select>
          </label>
          <label>
            <span>รหัสผ่านห้อง (ไม่บังคับ)</span>
            <input name="password" maxlength="24" autocomplete="new-password" />
          </label>
        </div>
        <div class="form-row">
          <label>
            <span>โหมดเกม</span>
            <select name="mode">
              <option value="3d">เล่น 3D ปกติ</option>
              <option value="ar">โหมด AR ที่รองรับ</option>
            </select>
          </label>
          <label>
            <span>จำนวนผู้เล่น</span>
            <input value="2 ผู้เล่น" disabled />
          </label>
        </div>
        <div class="form-row">
          <label>
            <span>สีผ้าโต๊ะ</span>
            <select name="clothColor">
              ${CLOTH_OPTIONS.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}
            </select>
          </label>
          <label>
            <span>รูปแบบไม้คิว</span>
            <select name="cueStyle">
              ${CUE_OPTIONS.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}
            </select>
          </label>
        </div>
        <p class="form-note">ห้องจะมีผู้เล่นสูงสุด 2 คน และรหัสห้องจะถูกสร้างโดยเซิร์ฟเวอร์</p>
        <button class="primary-button" type="submit">สร้างห้อง</button>
      </form>
    </section>
  `, (element) => {
    const form = element.querySelector('.room-form');
    const back = element.querySelector('[data-back]');
    const handleBack = () => onBack();
    back.addEventListener('click', handleBack);

    const handleSubmit = async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const roomName = String(data.get('roomName') ?? '').trim();
      const playerName = String(data.get('playerName') ?? '').trim();
      if (!roomName || !playerName) {
        toast.show('กรุณากรอกชื่อห้องและชื่อผู้เล่น');
        return;
      }

      const submitButton = form.querySelector('[type="submit"]');
      submitButton.disabled = true;
      submitButton.textContent = 'กำลังสร้างห้อง...';
      saveStoredName(playerName);
      try {
        const response = await socketClient.createRoom({
          roomName,
          playerName,
          isPublic: data.get('isPublic') === 'true',
          password: String(data.get('password') ?? '').trim(),
          mode: data.get('mode'),
          clothColor: data.get('clothColor'),
          cueStyle: data.get('cueStyle'),
        });
        if (!response.ok) {
          toast.show(response.error ?? 'ไม่สามารถสร้างห้องได้');
          return;
        }
        onLobby(response.room);
      } catch (error) {
        toast.show(error.message || 'ไม่สามารถเชื่อมต่อเซิร์ฟเวอร์');
      } finally {
        submitButton.disabled = false;
        submitButton.textContent = 'สร้างห้อง';
      }
    };
    form.addEventListener('submit', handleSubmit);

    return () => {
      back.removeEventListener('click', handleBack);
      form.removeEventListener('submit', handleSubmit);
    };
  });
}

function roomCardHtml(room) {
  const passwordInput = room.passwordRequired
    ? '<input class="card-password" maxlength="24" placeholder="รหัสผ่านห้อง" />'
    : '';
  return `
    <article class="room-card" data-code="${room.code}">
      <div class="room-card-top">
        <div>
          <p>${escapeHtml(room.name)}</p>
          <h3>รหัสห้อง: ${room.code}</h3>
        </div>
        <span class="status-badge status-${room.status}">${statusLabel(room.status)}</span>
      </div>
      <div class="room-card-meta">
        <span>เจ้าของ: ${escapeHtml(room.hostName)}</span>
        <span>${room.playerCount}/${room.maxPlayers} ผู้เล่น</span>
        <span>${room.mode === 'ar' ? 'โหมด AR' : 'โหมด 3D'}</span>
      </div>
      ${passwordInput}
      <button class="join-card-button" type="button" data-join="${room.code}">
        เข้าร่วมห้อง
      </button>
    </article>
  `;
}

export function renderJoinRoomScreen({
  screenManager,
  socketClient,
  toast,
  onBack,
  onLobby,
}) {
  screenManager.open(`
    <section class="screen-panel join-room-screen">
      <header class="screen-header">
        <button class="back-button" type="button" data-back>‹ กลับ</button>
        <div>
          <p>เข้าร่วมกับเพื่อน</p>
          <h2>เข้าร่วมห้อง</h2>
        </div>
      </header>
      <form class="join-code-form">
        <label>
          <span>รหัสห้อง</span>
          <input name="code" maxlength="7" autocomplete="off" autocapitalize="characters" placeholder="SN-4821" />
        </label>
        <label>
          <span>รหัสผ่าน (ถ้ามี)</span>
          <input name="password" maxlength="24" autocomplete="current-password" />
        </label>
        <button class="primary-button" type="submit">เข้าร่วมห้อง</button>
      </form>
      <section class="room-browser">
        <div class="browser-toolbar">
          <div>
            <p>ห้องที่เปิดอยู่บนเซิร์ฟเวอร์</p>
            <h3>ห้องสาธารณะ</h3>
          </div>
          <button class="secondary-button" type="button" data-refresh>รีเฟรช</button>
        </div>
        <div class="browser-filters">
          <input class="room-search" placeholder="ค้นหา ชื่อห้อง หรือรหัสห้อง" />
          <label>
            <input class="hide-full" type="checkbox" checked />
            ซ่อนห้องเต็ม
          </label>
        </div>
        <div class="room-list" aria-live="polite">
          <p class="empty-state">กำลังโหลดรายชื่อห้อง...</p>
        </div>
      </section>
    </section>
  `, (element) => {
    const back = element.querySelector('[data-back]');
    const form = element.querySelector('.join-code-form');
    const refresh = element.querySelector('[data-refresh]');
    const roomList = element.querySelector('.room-list');
    const search = element.querySelector('.room-search');
    const hideFull = element.querySelector('.hide-full');
    let rooms = [];

    const renderRooms = () => {
      const query = search.value.trim().toLowerCase();
      const filtered = rooms.filter((room) => {
        const matches = `${room.name} ${room.code}`.toLowerCase().includes(query);
        const available = !hideFull.checked || room.playerCount < room.maxPlayers;
        return matches && available;
      });
      roomList.innerHTML = filtered.length
        ? filtered.map(roomCardHtml).join('')
        : '<p class="empty-state">ไม่มีห้องที่ตรงกับการค้นหา</p>';
    };

    const loadRooms = async () => {
      roomList.innerHTML = '<p class="empty-state">กำลังโหลดรายชื่อห้อง...</p>';
      try {
        const response = await socketClient.listRooms();
        if (response.ok) {
          rooms = response.rooms;
          renderRooms();
        } else {
          roomList.innerHTML = '<p class="empty-state">ไม่สามารถโหลดห้องได้</p>';
        }
      } catch (error) {
        roomList.innerHTML = `<p class="empty-state">${escapeHtml(error.message)}</p>`;
      }
    };

    const joinByCode = async (code, password = '') => {
      const playerName = getStoredName();
      const response = await socketClient.joinRoom({
        code,
        password,
        playerName,
      });
      if (!response.ok) {
        toast.show(response.error ?? 'ไม่สามารถเข้าร่วมห้องได้');
        return;
      }
      onLobby(response.room);
    };

    const handleFormSubmit = async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const code = String(data.get('code') ?? '').trim().toUpperCase();
      const password = String(data.get('password') ?? '').trim();
      await joinByCode(code, password);
    };

    const handleCardJoin = (event) => {
      const button = event.target.closest('[data-join]');
      if (!button) return;
      const card = button.closest('.room-card');
      const passwordInput = card.querySelector('.card-password');
      joinByCode(button.dataset.join, passwordInput?.value ?? '');
    };

    const handleRoomList = (newRooms) => {
      rooms = newRooms;
      renderRooms();
    };
    const removeRoomListListener = socketClient.on('room:list', handleRoomList);

    back.addEventListener('click', onBack);
    form.addEventListener('submit', handleFormSubmit);
    refresh.addEventListener('click', loadRooms);
    search.addEventListener('input', renderRooms);
    hideFull.addEventListener('change', renderRooms);
    roomList.addEventListener('click', handleCardJoin);

    loadRooms();

    return () => {
      removeRoomListListener();
      back.removeEventListener('click', onBack);
      form.removeEventListener('submit', handleFormSubmit);
      refresh.removeEventListener('click', loadRooms);
      search.removeEventListener('input', renderRooms);
      hideFull.removeEventListener('change', renderRooms);
      roomList.removeEventListener('click', handleCardJoin);
    };
  });
}

export function renderLobbyScreen({
  screenManager,
  socketClient,
  toast,
  initialRoom,
  onBack,
  onGame,
  onGameStart,
}) {
  screenManager.open(`
    <section class="screen-panel lobby-screen">
      <header class="screen-header">
        <button class="back-button" type="button" data-back>‹ กลับ</button>
        <div>
          <p>ห้องออนไลน์</p>
          <h2 class="lobby-title"></h2>
        </div>
      </header>
      <div class="lobby-layout">
        <section class="lobby-main">
          <div class="room-code-card">
            <div>
              <span>รหัสห้อง</span>
              <strong class="room-code"></strong>
            </div>
            <button class="secondary-button" type="button" data-copy>คัดลอก</button>
            <button class="secondary-button" type="button" data-share>แชร์</button>
          </div>
          <div class="room-status-card">
            <span>สถานะห้อง</span>
            <strong class="room-status"></strong>
          </div>
          <div class="player-slots"></div>
          <div class="lobby-actions">
            <button class="primary-button" type="button" data-ready>พร้อมเล่น</button>
            <button class="primary-button" type="button" data-start hidden>เริ่มเกม</button>
            <button class="danger-button" type="button" data-leave>ออกจากห้อง</button>
            <button class="danger-button" type="button" data-close hidden>ปิดห้อง</button>
          </div>
        </section>
        <aside class="chat-panel">
          <header>
            <p>แชทกับเพื่อนในห้อง</p>
            <span>ข้อความส่งผ่านเซิร์ฟเวอร์</span>
          </header>
          <div class="chat-list"></div>
          <form class="chat-form">
            <input class="chat-input" maxlength="180" placeholder="พิมพ์ข้อความ..." />
            <button type="submit">ส่ง</button>
          </form>
        </aside>
      </div>
    </section>
  `, (element) => {
    let room = initialRoom;
    const title = element.querySelector('.lobby-title');
    const code = element.querySelector('.room-code');
    const status = element.querySelector('.room-status');
    const slots = element.querySelector('.player-slots');
    const readyButton = element.querySelector('[data-ready]');
    const startButton = element.querySelector('[data-start]');
    const leaveButton = element.querySelector('[data-leave]');
    const closeButton = element.querySelector('[data-close]');
    const copyButton = element.querySelector('[data-copy]');
    const shareButton = element.querySelector('[data-share]');
    const back = element.querySelector('[data-back]');
    let isReady = false;

    const renderRoom = () => {
      title.textContent = room.name;
      code.textContent = room.code;
      status.textContent = statusLabel(room.status);
      const self = room.players.find((player) => player.id === socketClient.session.playerId);
      const host = room.players.find((player) => player.id === room.hostId);
      isReady = Boolean(self?.ready);
      readyButton.textContent = isReady ? 'ยกเลิกพร้อม' : 'พร้อมเล่น';
      readyButton.hidden = room.status === 'playing';
      startButton.hidden = !host || host.id !== socketClient.session.playerId
        || room.status !== 'ready';
      closeButton.hidden = !host || host.id !== socketClient.session.playerId;
      slots.innerHTML = room.players.map((player, index) => `
        <article class="player-slot ${player.connected ? '' : 'disconnected'}">
          <div class="player-avatar">${escapeHtml(player.name.slice(0, 2).toUpperCase())}</div>
          <div>
            <span>ผู้เล่น ${index + 1}</span>
            <h3>${escapeHtml(player.name)}</h3>
            <p>${player.isHost ? 'เจ้าของห้อง · ' : ''}${player.connected ? 'เชื่อมต่อแล้ว' : 'ขาดการเชื่อมต่อ'} · ${player.ready ? 'พร้อม' : 'รอพร้อม'}</p>
          </div>
        </article>
      `).join('');
    };

    const handleRoomState = (newRoom) => {
      room = newRoom;
      renderRoom();
    };
    const handleMatchState = (match) => {
      if (match?.frameStatus === 'playing') onGame(room, match);
    };
    const removeRoomListener = socketClient.on('room:state', handleRoomState);
    const removeMatchListener = socketClient.on('match:state', handleMatchState);
    const removeClosedListener = socketClient.on('room:closed', () => {
      toast.show('เจ้าของห้องปิดห้องแล้ว');
      onBack();
    });

    const handleReady = async () => {
      const response = await socketClient.ready(!isReady);
      if (!response.ok) toast.show(response.error);
    };
    const handleStart = async () => {
      onGameStart?.();
      const response = await socketClient.startMatch();
      if (!response.ok) toast.show(response.error);
      else if (response.match) onGame(response.room, response.match);
    };
    const handleLeave = async () => {
      await socketClient.leaveRoom();
      onBack();
    };
    const handleClose = async () => {
      const response = await socketClient.closeRoom();
      if (response.ok) onBack();
      else toast.show(response.error);
    };
    const handleCopy = async () => {
      try {
        await navigator.clipboard.writeText(room.code);
        toast.show('คัดลอกรหัสห้องแล้ว');
      } catch {
        toast.show(`รหัสห้อง: ${room.code}`);
      }
    };
    const handleShare = async () => {
      const shareData = {
        title: 'SNOOKER LEGENDS 3D',
        text: `เข้าร่วมห้อง ${room.code}`,
        url: `${window.location.origin}/?room=${room.code}`,
      };
      if (navigator.share) {
        await navigator.share(shareData);
      } else {
        await navigator.clipboard?.writeText(shareData.url);
        toast.show('คัดลอกลิงก์เข้าห้องแล้ว');
      }
    };

    readyButton.addEventListener('click', handleReady);
    startButton.addEventListener('click', handleStart);
    leaveButton.addEventListener('click', handleLeave);
    closeButton.addEventListener('click', handleClose);
    copyButton.addEventListener('click', handleCopy);
    shareButton.addEventListener('click', handleShare);
    back.addEventListener('click', onBack);

    const cleanupChat = mountChatPanel(element.querySelector('.chat-panel'), socketClient);
    renderRoom();

    return () => {
      removeRoomListener();
      removeMatchListener();
      removeClosedListener();
      cleanupChat();
      readyButton.removeEventListener('click', handleReady);
      startButton.removeEventListener('click', handleStart);
      leaveButton.removeEventListener('click', handleLeave);
      closeButton.removeEventListener('click', handleClose);
      copyButton.removeEventListener('click', handleCopy);
      shareButton.removeEventListener('click', handleShare);
      back.removeEventListener('click', onBack);
    };
  });
}
