export class ScreenManager {
  constructor({ menuElement, layerElement }) {
    this.menuElement = menuElement;
    this.layerElement = layerElement;
    this.cleanup = null;
  }

  open(html, bind = null) {
    this.close();
    this.layerElement.hidden = false;
    this.menuElement.hidden = true;
    this.layerElement.innerHTML = html;
    this.cleanup = bind?.(this.layerElement) ?? null;
  }

  close() {
    if (typeof this.cleanup === 'function') {
      this.cleanup();
    }
    this.cleanup = null;
    this.layerElement.innerHTML = '';
    this.layerElement.hidden = true;
    this.menuElement.hidden = false;
  }

  back() {
    this.close();
  }
}
