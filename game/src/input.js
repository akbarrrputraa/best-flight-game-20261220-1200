// input.js — keyboard + mouse-drag flight controls, one-shot action queue.
export function createInput(canvas, onAction) {
  const keys = new Set();
  const state = { bank: 0, pitch: 0, rudder: 0, throttleUp: false, throttleDown: false, brake: false };
  let dragging = false, dragX = 0, dragY = 0, mouseBank = 0, mousePitch = 0;

  const ACTIONS = {
    KeyF: 'flaps', KeyG: 'gear', KeyB: 'drop', KeyC: 'camera', KeyP: 'pause',
    KeyM: 'mute', KeyR: 'restart', Enter: 'confirm', Space: 'confirm',
    Digit1: 'sortie1', Digit2: 'sortie2', Digit3: 'sortie3', Escape: 'menu',
  };
  addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
    if (!e.repeat && ACTIONS[e.code]) onAction(ACTIONS[e.code]);
    keys.add(e.code);
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());

  canvas.addEventListener('pointerdown', (e) => {
    dragging = true; dragX = e.clientX; dragY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    mouseBank = Math.max(-1, Math.min(1, (e.clientX - dragX) / 130));
    mousePitch = Math.max(-1, Math.min(1, (dragY - e.clientY) / 130));
  });
  const endDrag = () => { dragging = false; mouseBank = 0; mousePitch = 0; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  document.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', () => onAction(btn.dataset.action));
  });

  return {
    poll() {
      const left = keys.has('ArrowLeft') ? 1 : 0, right = keys.has('ArrowRight') ? 1 : 0;
      const up = keys.has('ArrowUp') ? 1 : 0, down = keys.has('ArrowDown') ? 1 : 0;
      state.bank = Math.max(-1, Math.min(1, right - left + mouseBank));
      state.pitch = Math.max(-1, Math.min(1, up - down + mousePitch));
      state.rudder = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
      state.throttleUp = keys.has('KeyW');
      state.throttleDown = keys.has('KeyS');
      state.brake = keys.has('KeyX') || keys.has('ShiftLeft');
      return state;
    },
  };
}
