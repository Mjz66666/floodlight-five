import { direction } from './config.js';

export function createInput(canvas, activate) {
  const keys = new Set();
  const input = { pressed: false, released: false, click: null, pointer: null, start: false };
  const action = key => key === 'Space' || key === 'KeyJ';
  const used = /^(Arrow(Up|Down|Left|Right)|Key[WASDJ]|Shift(Left|Right)|Space|Enter)$/;
  addEventListener('keydown', event => {
    if (!used.test(event.code)) return;
    event.preventDefault();
    if (event.repeat) return;
    keys.add(event.code);
    if (action(event.code)) input.pressed = true;
    if (event.code === 'Enter') input.start = true;
    activate();
  });
  addEventListener('keyup', event => {
    if (!keys.delete(event.code)) return;
    if (action(event.code) && !input.held()) input.released = true;
  });
  addEventListener('blur', () => {
    keys.clear();
    input.clear();
  });
  function position(event) {
    const rect = canvas.getBoundingClientRect();
    return { x: (event.clientX - rect.left) * canvas.width / rect.width, y: (event.clientY - rect.top) * canvas.height / rect.height };
  }
  canvas.addEventListener('pointermove', event => { input.pointer = position(event); });
  canvas.addEventListener('pointerleave', () => { input.pointer = null; });
  canvas.addEventListener('pointerdown', event => {
    if (event.button !== 0) return;
    input.click = position(event);
    activate();
  });
  const down = (...codes) => codes.some(code => keys.has(code));
  input.move = () => direction(Number(down('KeyD', 'ArrowRight')) - Number(down('KeyA', 'ArrowLeft')),
    Number(down('KeyS', 'ArrowDown')) - Number(down('KeyW', 'ArrowUp')));
  input.sprint = () => down('ShiftLeft', 'ShiftRight');
  input.held = () => down('Space', 'KeyJ');
  input.clear = () => {
    input.pressed = input.released = input.start = false;
    input.click = null;
  };
  return input;
}
