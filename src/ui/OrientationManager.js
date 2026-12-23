export class OrientationManager {
  constructor({ root, windowObject = window }) {
    this.root = root;
    this.windowObject = windowObject;
    this.overlay = root.querySelector('.orientation-overlay');
    this.active = true;
    this.lockRequested = false;
    this.cleanups = [];

    const handleOrientationChange = () => this.update();
    windowObject.addEventListener('orientationchange', handleOrientationChange);
    windowObject.addEventListener('resize', handleOrientationChange);
    this.cleanups.push(() => {
      windowObject.removeEventListener('orientationchange', handleOrientationChange);
      windowObject.removeEventListener('resize', handleOrientationChange);
    });

    const orientation = windowObject.screen?.orientation;
    orientation?.addEventListener?.('change', handleOrientationChange);
    this.cleanups.push(() => {
      orientation?.removeEventListener?.('change', handleOrientationChange);
    });

    this.update();
  }

  isPortrait() {
    return this.windowObject.matchMedia?.('(orientation: portrait)').matches
      ?? this.windowObject.innerHeight > this.windowObject.innerWidth;
  }

  update() {
    if (!this.overlay) return;
    const showInstruction = this.active && this.isPortrait();
    this.overlay.hidden = !showInstruction;
    this.overlay.setAttribute('aria-hidden', showInstruction ? 'false' : 'true');
  }

  async enterGameplay(force = false) {
    this.active = true;
    this.update();
    await this.requestLandscape(force);
  }

  async startImmediately() {
    this.active = true;
    this.update();
    await this.requestLandscape(true);
  }

  async requestLandscape(force = false) {
    if (this.lockRequested && !force) return;
    this.lockRequested = true;
    const orientation = this.windowObject.screen?.orientation;
    if (!orientation?.lock) {
      this.update();
      return;
    }

    try {
      await orientation.lock('landscape');
    } catch (error) {
      console.warn('Landscape orientation lock is unavailable:', error);
    } finally {
      this.update();
    }
  }

  leaveGameplay() {
    this.active = true;
    this.update();
  }

  destroy() {
    this.cleanups.splice(0).forEach((cleanup) => cleanup());
    this.active = false;
    this.update();
    try {
      this.windowObject.screen?.orientation?.unlock?.();
    } catch (error) {
      console.warn('Landscape orientation unlock is unavailable:', error);
    }
  }
}
