import { state, hooks, hex2rgb, h2, rgba, sizeOf, activeTab, recordRecentColor } from '../state/store.js';
import { comp, ulPix } from './canvas.js';

export function erasePlot(x, y) {
  const l = state.layers[state.cur];
  const s = state.szE;
  const x0 = x - (s >> 1);
  const y0 = y - (s >> 1);
  l.x.clearRect(x0, y0, s, s);
}

export function plot(x, y) {
  const l = state.layers[state.cur];
  const s = sizeOf();
  const x0 = x - (s >> 1);
  const y0 = y - (s >> 1);

  if (state.tool === 'eraser') {
    l.x.clearRect(x0, y0, s, s);
    return;
  }

  if (state.follow && state.ul) {
    const d = ulPix();
    for (let j = 0; j < s; j++) {
      for (let i = 0; i < s; i++) {
        const cx = x0 + i;
        const cy = y0 + j;
        if (cx < 0 || cy < 0 || cx >= state.W || cy >= state.H) continue;
        const p = (cy * state.W + cx) * 4;
        if (d[p + 3] < 8) continue;
        l.x.clearRect(cx, cy, 1, 1);
        l.x.fillStyle = `rgba(${d[p]},${d[p + 1]},${d[p + 2]},${state.alpha})`;
        l.x.fillRect(cx, cy, 1, 1);
      }
    }
    return;
  }

  l.x.clearRect(x0, y0, s, s);
  l.x.fillStyle = rgba();
  l.x.fillRect(x0, y0, s, s);
}

export function line(a, b, c, d, fn) {
  let dx = Math.abs(c - a);
  let dy = -Math.abs(d - b);
  const sx = a < c ? 1 : -1;
  const sy = b < d ? 1 : -1;
  let err = dx + dy;

  for (;;) {
    fn(a, b);
    if (a === c && b === d) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      a += sx;
    }
    if (e2 <= dx) {
      err += dx;
      b += sy;
    }
  }
}

export function shape(p, q) {
  const f = plot;
  if (state.tool === 'line') {
    line(p.x, p.y, q.x, q.y, f);
  } else if (state.tool === 'rect') {
    const x1 = Math.min(p.x, q.x);
    const x2 = Math.max(p.x, q.x);
    const y1 = Math.min(p.y, q.y);
    const y2 = Math.max(p.y, q.y);
    for (let y = y1; y <= y2; y++) {
      for (let x = x1; x <= x2; x++) {
        if (state.fillShape || x === x1 || x === x2 || y === y1 || y === y2) {
          f(x, y);
        }
      }
    }
  } else if (state.tool === 'ell') {
    const x1 = Math.min(p.x, q.x);
    const x2 = Math.max(p.x, q.x);
    const y1 = Math.min(p.y, q.y);
    const y2 = Math.max(p.y, q.y);
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const rx = (x2 - x1) / 2 + 0.5;
    const ry = (y2 - y1) / 2 + 0.5;
    const ins = (x, y, a, b) => a > 0 && b > 0 && ((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 <= 1;

    for (let y = y1; y <= y2; y++) {
      for (let x = x1; x <= x2; x++) {
        if (ins(x, y, rx, ry) && (state.fillShape || !ins(x, y, rx - 1, ry - 1))) {
          f(x, y);
        }
      }
    }
  }
}

export function flood(x, y) {
  const l = state.layers[state.cur];
  const im = l.x.getImageData(0, 0, state.W, state.H);
  const d = im.data;
  const i0 = (y * state.W + x) * 4;
  const t = [d[i0], d[i0 + 1], d[i0 + 2], d[i0 + 3]];
  const [r, g, b] = hex2rgb(state.color);
  const a = Math.round(state.alpha * 255);
  if (t[0] === r && t[1] === g && t[2] === b && t[3] === a) return;

  const st = [[x, y]];
  while (st.length) {
    const [px, py] = st.pop();
    if (px < 0 || py < 0 || px >= state.W || py >= state.H) continue;
    const i = (py * state.W + px) * 4;
    if (d[i] !== t[0] || d[i + 1] !== t[1] || d[i + 2] !== t[2] || d[i + 3] !== t[3]) continue;
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
    d[i + 3] = a;
    st.push([px + 1, py], [px - 1, py], [px, py + 1], [px, py - 1]);
  }
  l.x.putImageData(im, 0, 0);
}

export function pick(x, y, switchToPen = true) {
  const t = document.createElement('canvas');
  t.width = state.W;
  t.height = state.H;
  const tx = t.getContext('2d');
  comp(tx, state.layers);
  const d = tx.getImageData(x, y, 1, 1).data;
  if (!d[3]) return;
  state.color = '#' + h2(d[0]) + h2(d[1]) + h2(d[2]);
  state.alpha = +(d[3] / 255).toFixed(2);
  recordRecentColor(state.color);
  if (switchToPen) state.tool = 'pen';
  hooks.tools();
  if (activeTab() === 'col') hooks.sheet();
  hooks.toast(`色を取得: ${state.color.toUpperCase()}`);
}
