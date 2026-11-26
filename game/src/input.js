// input.js — keyboard and mouse state for the pilot.
// Flight keys: W/S or Up/Down pitch, A/D or Left/Right roll, Q/E rudder,
// Shift/Ctrl throttle, Space brake, G gear, C camera, P pause, R restart.
// The mouse steers too: move it to bank and pitch, wheel for throttle.

export class Input {
  constructor(dom) {
    this.keys = new Set();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.mouseX = 0.5; // 0..1 across the window, 0.5 is centred
    this.mouseY = 0.5;
    this.wheelDelta = 0;
    this.pressed = new Set(); // keys that went down this frame
    this.enabled = true;

    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
      if (!e.repeat) this.pressed.add(e.code);
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());

    dom.addEventListener('mousemove', (e) => {
      this.mouseDX += e.movementX || 0;
      this.mouseDY += e.movementY || 0;
      this.mouseX = e.clientX / window.innerWidth;
      this.mouseY = e.clientY / window.innerHeight;
    });
    dom.addEventListener('wheel', (e) => {
      this.wheelDelta += Math.sign(e.deltaY);
    }, { passive: true });
  }

  down(code) {
    return this.keys.has(code);
  }

  justPressed(code) {
    return this.pressed.has(code);
  }

  // Flight axes in -1..1. Keyboard wins; the mouse adds a gentle steer
  // toward where the pointer sits relative to the screen centre.
  pitchAxis() {
    let v = 0;
    if (this.down('KeyW') || this.down('ArrowUp')) v -= 1;   // stick forward: nose down is S... see below
    if (this.down('KeyS') || this.down('ArrowDown')) v += 1;
    // Convention used by flight.js: +1 pulls the nose up.
    v = -v;
    const mouse = (0.5 - this.mouseY) * 0.9;
    return clamp(v + mouse, -1, 1);
  }

  rollAxis() {
    let v = 0;
    if (this.down('KeyA') || this.down('ArrowLeft')) v -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) v += 1;
    const mouse = (this.mouseX - 0.5) * 1.1;
    return clamp(v + mouse, -1, 1);
  }

  rudderAxis() {
    let v = 0;
    if (this.down('KeyQ')) v -= 1;
    if (this.down('KeyE')) v += 1;
    return v;
  }

  throttleDelta() {
    let v = 0;
    if (this.down('ShiftLeft') || this.down('ShiftRight') || this.down('KeyF')) v += 1;
    if (this.down('KeyV')) v -= 1;
    v -= this.wheelDelta * 0.6;
    return v;
  }

  brakeHeld() {
    return this.down('Space') || this.down('KeyB');
  }

  endFrame() {
    this.pressed.clear();
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheelDelta = 0;
  }
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}
