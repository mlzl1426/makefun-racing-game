// Keyboard and pointer input. One state object the race reads each step;
// discrete presses (start, pause, restart) are queued as events so a tap
// between frames is never lost.

export function createInput(canvas) {
  const state = {
    left: false, right: false, up: false, down: false, drift: false,
    steerAxis: 0,
    pressed: [],
    pointer: { x: 0, y: 0, down: false, clicked: false },
  };
  const keys = new Set();

  function refresh() {
    state.left = keys.has('ArrowLeft') || keys.has('KeyA');
    state.right = keys.has('ArrowRight') || keys.has('KeyD');
    state.up = keys.has('ArrowUp') || keys.has('KeyW');
    state.down = keys.has('ArrowDown') || keys.has('KeyS');
    state.drift = keys.has('Space') || keys.has('ShiftLeft') || keys.has('ShiftRight');
    state.steerAxis = (state.right ? 1 : 0) - (state.left ? 1 : 0);
  }

  window.addEventListener('keydown', (e) => {
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Space'].includes(e.code)) e.preventDefault();
    if (!keys.has(e.code)) state.pressed.push(e.code);
    keys.add(e.code);
    refresh();
  });
  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
    refresh();
  });
  window.addEventListener('blur', () => {
    keys.clear();
    refresh();
  });

  function toCanvas(e) {
    const r = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - r.left) * canvas.width / r.width,
      y: (e.clientY - r.top) * canvas.height / r.height,
    };
  }
  canvas.addEventListener('pointermove', (e) => {
    const p = toCanvas(e);
    state.pointer.x = p.x; state.pointer.y = p.y;
  });
  canvas.addEventListener('pointerdown', (e) => {
    const p = toCanvas(e);
    state.pointer.x = p.x; state.pointer.y = p.y;
    state.pointer.down = true;
    state.pointer.clicked = true;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointerup', () => { state.pointer.down = false; });

  return {
    state,
    takePressed() {
      const out = state.pressed;
      state.pressed = [];
      return out;
    },
    takeClick() {
      const c = state.pointer.clicked;
      state.pointer.clicked = false;
      return c ? { x: state.pointer.x, y: state.pointer.y } : null;
    },
    // Touch steering: holding the left or right third of the screen steers,
    // the middle accelerates. Keyboard always wins when it is in use.
    touchSteer() {
      if (!state.pointer.down) return null;
      const third = canvas.width / 3;
      if (state.pointer.x < third) return { steer: -1, throttle: true };
      if (state.pointer.x > third * 2) return { steer: 1, throttle: true };
      return { steer: 0, throttle: true };
    },
  };
}
