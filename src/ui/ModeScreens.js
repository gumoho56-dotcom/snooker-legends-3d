const CUE_OPTIONS = [
  ['classic-wood', 'ไม้คลาสสิก'],
  ['professional-dark', 'ไม้ดำมืออาชีพ'],
  ['premium-gold', 'ไม้ทองพรีเมียม'],
  ['carbon', 'คาร์บอนไฟเบอร์'],
];

const DIFFICULTIES = [
  ['easy', 'ง่าย', 'เหมาะสำหรับผู้เริ่มต้น'],
  ['normal', 'ปานกลาง', 'เล่นสมดุลและเข้าใจง่าย'],
  ['hard', 'ยาก', 'วางตำแหน่งและเลือกช็อตดีขึ้น'],
  ['expert', 'เซียน', 'วิเคราะห์หลายช็อตและวางแผนรอบคอบ'],
];

function escapeHtml(value) {
  const element = document.createElement('span');
  element.textContent = value;
  return element.innerHTML;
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

export function renderOnlineModeScreen({
  screenManager,
  onBack,
  onCreateRoom,
  onJoinRoom,
}) {
  screenManager.open(`
    <section class="screen-panel mode-screen">
      <header class="screen-header">
        <button class="back-button" type="button" data-back>‹ กลับ</button>
        <div>
          <p>โหมดออนไลน์</p>
          <h2>เล่นออนไลน์กับเพื่อน</h2>
        </div>
      </header>
      <div class="mode-card-grid">
        <button class="mode-card" type="button" data-create>
          <span aria-hidden="true">＋</span>
          <b>สร้างห้อง</b>
          <small>สร้างห้องและแชร์รหัสให้เพื่อน</small>
        </button>
        <button class="mode-card" type="button" data-join>
          <span aria-hidden="true">⌁</span>
          <b>เข้าร่วมห้อง</b>
          <small>กรอกรหัสห้องหรือเลือกห้องสาธารณะ</small>
        </button>
      </div>
    </section>
  `, (element) => {
    const back = element.querySelector('[data-back]');
    const create = element.querySelector('[data-create]');
    const join = element.querySelector('[data-join]');
    back.addEventListener('click', onBack);
    create.addEventListener('click', onCreateRoom);
    join.addEventListener('click', onJoinRoom);
    return () => {
      back.removeEventListener('click', onBack);
      create.removeEventListener('click', onCreateRoom);
      join.removeEventListener('click', onJoinRoom);
    };
  });
}

export function renderBotSetupScreen({
  screenManager,
  onBack,
  onStart,
}) {
  screenManager.open(`
    <section class="screen-panel bot-setup-screen">
      <header class="screen-header">
        <button class="back-button" type="button" data-back>‹ กลับ</button>
        <div>
          <p>เล่นกับบอท</p>
          <h2>ตั้งค่าแมตช์กับ AI</h2>
        </div>
      </header>
      <form class="bot-setup-form">
        <label>
          <span>ชื่อผู้เล่น</span>
          <input name="playerName" maxlength="24" required value="${escapeHtml(getStoredName())}" />
        </label>
        <label>
          <span>ไม้คิวของคุณ</span>
          <select name="cueStyle">
            ${CUE_OPTIONS.map(([value, label]) => `<option value="${value}">${label}</option>`).join('')}
          </select>
        </label>
        <fieldset>
          <legend>ระดับความยากของบอท</legend>
          <div class="difficulty-grid">
            ${DIFFICULTIES.map(([value, label, description], index) => `
              <label class="difficulty-card">
                <input type="radio" name="difficulty" value="${value}" ${index === 1 ? 'checked' : ''} />
                <span><b>${label}</b><small>${description}</small></span>
              </label>
            `).join('')}
          </div>
        </fieldset>
        <p class="form-note">โหมดบอททำงานในเครื่องและไม่ต้องรอผู้เล่นคนที่สอง</p>
        <button class="primary-button" type="submit">เริ่มแมตช์กับบอท</button>
      </form>
    </section>
  `, (element) => {
    const form = element.querySelector('.bot-setup-form');
    const back = element.querySelector('[data-back]');
    const handleBack = () => onBack();
    const handleSubmit = (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const playerName = String(data.get('playerName') ?? '').trim();
      if (!playerName) return;
      saveStoredName(playerName);
      onStart({
        playerName,
        difficulty: data.get('difficulty') ?? 'normal',
        cueStyle: data.get('cueStyle') ?? 'classic-wood',
      });
    };
    back.addEventListener('click', handleBack);
    form.addEventListener('submit', handleSubmit);
    return () => {
      back.removeEventListener('click', handleBack);
      form.removeEventListener('submit', handleSubmit);
    };
  });
}
