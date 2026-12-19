// Keyboard and mouse input. Keys are tracked as a set; the game polls
// axes each frame and consumes one-shot presses (camera, flaps, pause)
// from a queue so a tap between frames is never lost.

export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.pressed = [];
    this.dragging = false;
    this.dragDX = 0;
    this.dragDY = 0;
    window.addEventListener('keydown', (e) => {
      const k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.push(k);
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.keys.clear());
    canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.lastX = e.clientX; this.lastY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      this.dragDX += e.clientX - this.lastX;
      this.dragDY += e.clientY - this.lastY;
      this.lastX = e.clientX; this.lastY = e.clientY;
    });
    window.addEventListener('pointerup', () => { this.dragging = false; });
  }

  down(...names) { return names.some((n) => this.keys.has(n)); }

  takePressed() {
    const p = this.pressed;
    this.pressed = [];
    return p;
  }

  // Flight axes: pitch + = nose up (S / Down, like a stick), roll + =
  // bank right, yaw + = nose right, throttleDelta per second.
  axes() {
    const pitch = (this.down('s', 'arrowdown') ? 1 : 0) - (this.down('w', 'arrowup') ? 1 : 0);
    const roll = (this.down('d', 'arrowright') ? 1 : 0) - (this.down('a', 'arrowleft') ? 1 : 0);
    const yaw = (this.down('e') ? 1 : 0) - (this.down('q') ? 1 : 0);
    const throttleDelta =
      (this.down('shift', '+', '=') ? 0.55 : 0) - (this.down('control', '-', '_') ? 0.55 : 0);
    return { pitch, roll, yaw, throttleDelta };
  }
}
