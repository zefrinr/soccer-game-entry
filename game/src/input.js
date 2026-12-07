// Pocket Cup Soccer — input.js
// One job: turn keyboard and mouse into one clean state the game reads each frame.
// Keys are tracked by code (layout independent); `pressed` is true for exactly the
// frame the key went down, so actions fire once per press.

export class Input {
  constructor(canvas) {
    this.down = new Set(); // keys currently held, by e.code
    this.pressed = new Set(); // keys pressed since the last frame was read
    this.mouse = { x: 0, y: 0, clicked: false, clickX: 0, clickY: 0 };
    this.anyKey = false; // any key pressed since last read (menu "press any key")

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) {
        this.down.add(e.code);
        this.pressed.add(e.code);
        this.anyKey = true;
      }
    });
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => {
      this.down.clear();
      this.pressed.clear();
    });

    const toLocal = (e) => {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / r.width) * canvas.width,
        y: ((e.clientY - r.top) / r.height) * canvas.height,
      };
    };
    canvas.addEventListener('mousemove', (e) => {
      const p = toLocal(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
    });
    canvas.addEventListener('mousedown', (e) => {
      const p = toLocal(e);
      this.mouse.x = p.x;
      this.mouse.y = p.y;
      this.mouse.clicked = true;
      this.mouse.clickX = p.x;
      this.mouse.clickY = p.y;
    });
  }

  /** Movement vector from WASD or arrows, normalised. */
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.down.has('KeyA') || this.down.has('ArrowLeft')) x -= 1;
    if (this.down.has('KeyD') || this.down.has('ArrowRight')) x += 1;
    if (this.down.has('KeyW') || this.down.has('ArrowUp')) y -= 1;
    if (this.down.has('KeyS') || this.down.has('ArrowDown')) y += 1;
    if (x !== 0 && y !== 0) {
      const inv = 1 / Math.hypot(x, y);
      x *= inv;
      y *= inv;
    }
    return { x, y };
  }

  get sprint() {
    return this.down.has('ShiftLeft') || this.down.has('ShiftRight');
  }

  get shootHeld() {
    return this.down.has('Space') || this.down.has('KeyJ');
  }

  /** True once when any of the given codes is pressed; consumes the press. */
  wasPressed(...codes) {
    for (const c of codes) {
      if (this.pressed.has(c)) {
        this.pressed.delete(c);
        return true;
      }
    }
    return false;
  }

  /** True once when the mouse was clicked inside rect {x,y,w,h}; consumes it. */
  clickedIn(rect) {
    if (!this.mouse.clicked) return false;
    const inside =
      this.mouse.clickX >= rect.x && this.mouse.clickX <= rect.x + rect.w &&
      this.mouse.clickY >= rect.y && this.mouse.clickY <= rect.y + rect.h;
    if (inside) this.mouse.clicked = false;
    return inside;
  }

  /** True once when the mouse was clicked anywhere; consumes it. */
  anyClick() {
    if (!this.mouse.clicked) return false;
    this.mouse.clicked = false;
    return true;
  }

  /** Call at the end of each frame: one-frame presses expire. */
  endFrame() {
    this.pressed.clear();
    this.anyKey = false;
    this.mouse.clicked = false;
  }
}
