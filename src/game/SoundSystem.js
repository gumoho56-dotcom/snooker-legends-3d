export class SoundSystem {
  constructor() {
    this.context = null;
    this.masterVolume = 0.7;
    this.effectsVolume = 0.7;
    this.muted = false;
  }

  unlock() {
    if (!this.context) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      this.context = new AudioContext();
    }
    if (this.context.state === 'suspended') {
      this.context.resume();
    }
  }

  setSettings(settings = {}) {
    this.masterVolume = Math.max(0, Math.min(1, Number(settings.masterVolume ?? 70) / 100));
    this.effectsVolume = Math.max(0, Math.min(1, Number(settings.effectsVolume ?? 70) / 100));
    this.muted = Boolean(settings.muted);
  }

  tone(frequency, duration, volume = 0.2, type = 'sine') {
    if (this.muted || !this.context) return;
    const now = this.context.currentTime;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(
      Math.max(0.0001, volume * this.masterVolume * this.effectsVolume),
      now + 0.008,
    );
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration + 0.02);
  }

  playCue() {
    this.unlock();
    this.tone(138, 0.08, 0.34, 'triangle');
  }

  playBallCollision(intensity = 0.5) {
    this.unlock();
    this.tone(420 + intensity * 180, 0.055, 0.09 + intensity * 0.18, 'sine');
  }

  playCushion(intensity = 0.5) {
    this.unlock();
    this.tone(220 + intensity * 80, 0.06, 0.08 + intensity * 0.12, 'triangle');
  }

  playPocket() {
    this.unlock();
    this.tone(180, 0.16, 0.32, 'sine');
    setTimeout(() => this.tone(125, 0.22, 0.22, 'sine'), 65);
  }

  playButton() {
    this.unlock();
    this.tone(520, 0.045, 0.12, 'sine');
  }

  playMatchStart() {
    this.unlock();
    this.tone(440, 0.12, 0.18, 'sine');
    setTimeout(() => this.tone(660, 0.16, 0.16, 'sine'), 90);
  }

  playMatchComplete() {
    this.unlock();
    [440, 554, 659].forEach((frequency, index) => {
      setTimeout(() => this.tone(frequency, 0.24, 0.16, 'sine'), index * 110);
    });
  }

  playNotification() {
    this.unlock();
    this.tone(760, 0.08, 0.11, 'sine');
  }

  destroy() {
    this.context?.close();
    this.context = null;
  }
}
