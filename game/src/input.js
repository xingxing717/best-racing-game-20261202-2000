// Keyboard and pointer input. The game reads a plain state object each step:
// arrows / WASD drive, Space brakes hard, P or Esc pauses, Enter confirms.
export function createInput() {
  const state = {
    left: false, right: false, up: false, down: false,
    brake: false, confirm: false, pause: false,
    confirmPressed: false, pausePressed: false,
  };
  const down = new Set();

  const KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    Space: 'brake',
  };

  window.addEventListener('keydown', (ev) => {
    if (ev.code === 'Enter') {
      if (!down.has('Enter')) state.confirmPressed = true;
      state.confirm = true;
    }
    if (ev.code === 'KeyP' || ev.code === 'Escape') {
      if (!down.has(ev.code)) state.pausePressed = true;
      state.pause = true;
    }
    const name = KEYMAP[ev.code];
    if (name) {
      state[name] = true;
      ev.preventDefault();
    }
    down.add(ev.code);
  });
  window.addEventListener('keyup', (ev) => {
    if (ev.code === 'Enter') state.confirm = false;
    if (ev.code === 'KeyP' || ev.code === 'Escape') state.pause = false;
    const name = KEYMAP[ev.code];
    if (name) state[name] = false;
    down.delete(ev.code);
  });

  // Pointer: left/right thirds steer, a press anywhere confirms on menus.
  let pointerX = null;
  window.addEventListener('pointerdown', (ev) => {
    pointerX = ev.clientX;
    if (!down.has('Pointer')) state.confirmPressed = true;
    state.confirm = true;
    down.add('Pointer');
    applyPointer(ev.clientX);
  });
  window.addEventListener('pointermove', (ev) => {
    if (pointerX !== null) applyPointer(ev.clientX);
  });
  window.addEventListener('pointerup', () => {
    pointerX = null;
    state.left = state.right = false;
    state.confirm = false;
    down.delete('Pointer');
  });
  function applyPointer(x) {
    const w = window.innerWidth || 1;
    state.left = x < w * 0.38;
    state.right = x > w * 0.62;
    state.up = true;
  }

  // Called once per rendered frame by the loop: edge triggers are one-shot.
  state.consumeEdges = () => {
    const edges = { confirm: state.confirmPressed, pause: state.pausePressed };
    state.confirmPressed = false;
    state.pausePressed = false;
    return edges;
  };
  return state;
}
