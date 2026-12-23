export class Toast {
  constructor(element) {
    if (!element) {
      throw new Error('Toast requires a valid element');
    }

    this.element = element;
    this.timer = null;
  }

  show(message, duration = 2400) {
    this.element.textContent = message;
    this.element.classList.add('visible');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.hide(), duration);
  }

  hide() {
    this.element.classList.remove('visible');
  }

  destroy() {
    clearTimeout(this.timer);
    this.hide();
  }
}
