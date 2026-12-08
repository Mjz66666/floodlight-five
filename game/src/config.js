export const WIDTH = 1280;
export const HEIGHT = 800;
export const PITCH = { left: 114, right: 1166, top: 154, bottom: 666, cx: 640, cy: 410, mouth: 76, depth: 34, bar: 59 };
export const MATCH_SECONDS = 120;
export const TEAMS = [
  { name: 'CINDER FOXES', short: 'CF', color: '#ff735f', light: '#ffd2aa', dark: '#762e41', shorts: '#382337', dir: 1 },
  { name: 'TIDELINE GULLS', short: 'TG', color: '#71ebe3', light: '#d4fff2', dark: '#245471', shorts: '#1c354d', dir: -1 }
];
export const NUMBERS = [[1, 4, 6, 10, 9], [1, 5, 7, 11, 8]];
export const FORMATION = [[39, 0], [233, -147], [233, 147], [360, -15], [453, 102]];
export const MOTION = { run: 179, sprint: 254, pass: 540, shot: 785, gravity: 445, radius: 16 };
export const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export function direction(x, y) {
  const length = Math.hypot(x, y);
  return length ? { x: x / length, y: y / length } : { x: 0, y: 0 };
}
export function randomFrom(seed) {
  let value = seed >>> 0;
  return () => {
    value = (Math.imul(1664525, value) + 1013904223) >>> 0;
    return value / 4294967296;
  };
}
