import { $, BLEND_OPS, state, hooks, sizeOf, SHAPES } from '../state/store.js';

export function mkLayer(name) {
  const c = document.createElement('canvas');
  c.width = state.W;
  c.height = state.H;
  return {
    name,
    vis: true,
    op: 1,
    blend: 'normal',
    c,
    x: c.getContext('2d', { willReadFrequently: true }),
  };
}

export function comp(ctx, ls, alphaMul = 1) {
  const activeLayer = ls === state.layers ? state.layers[state.cur] : null;
  for (const l of ls) {
    if (!l.vis) continue;
    ctx.globalAlpha = l.op * alphaMul;
    ctx.globalCompositeOperation = BLEND_OPS[l.blend] || 'source-over';
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(l.c, 0, 0);
    if (l === activeLayer && state.selFloat) {
      ctx.drawImage(state.selFloat.canvas, state.selFloat.r.x1, state.selFloat.r.y1);
    }
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
}

export function render() {
  const view = $('#view');
  const vx = view.getContext('2d', { willReadFrequently: true });
  if (view.width !== state.W || view.height !== state.H) {
    view.width = state.W;
    view.height = state.H;
  }
  vx.clearRect(0, 0, state.W, state.H);
  if (state.onion && !state.timer) {
    if (state.fi > 0) comp(vx, state.fr[state.fi - 1].layers, state.onP);
    if (state.fi < state.fr.length - 1) comp(vx, state.fr[state.fi + 1].layers, state.onN);
  }
  comp(vx, state.layers);
  hooks.pvRender();
}

export function applyBg() {
  const cv = $('#cv');
  cv.style.backgroundImage = state.bgMode === 'solid' ? 'none' : '';
  cv.style.backgroundColor = state.bgMode === 'solid' ? state.bgCol : '';
}

export function drawUl() {
  const c = $('#ul');
  const q = Math.max(1, Math.min(8, Math.round(state.zoom)));
  if (c.width !== state.W * q || c.height !== state.H * q) {
    c.width = state.W * q;
    c.height = state.H * q;
  }
  const x = c.getContext('2d');
  x.clearRect(0, 0, c.width, c.height);
  if (!state.ul || !state.ul.vis) return;
  x.save();
  x.globalAlpha = state.ul.op;
  x.translate(state.ul.x * q, state.ul.y * q);
  x.rotate((state.ul.r * Math.PI) / 180);
  x.scale(q * state.ul.s, q * state.ul.s);
  x.drawImage(state.ul.img, -state.ul.img.width / 2, -state.ul.img.height / 2);
  x.restore();
}

export function setUl(o) {
  return new Promise((res) => {
    if (!o) {
      state.ul = null;
      state.ulc = null;
      return res();
    }
    const im = new Image();
    im.onload = () => {
      state.ul = { ...o, img: im };
      state.ulc = null;
      res();
    };
    im.onerror = () => {
      state.ul = null;
      state.ulc = null;
      res();
    };
    im.src = o.src;
  });
}

export function drawCursor() {
  const c = $('#cursor-cv');
  if (!c) return;
  if (c.width !== state.W || c.height !== state.H) {
    c.width = state.W;
    c.height = state.H;
  }
  const x = c.getContext('2d');
  x.clearRect(0, 0, state.W, state.H);

  const cell = state.hoverCell;
  const readout = $('#coord-readout');
  if (readout) {
    readout.textContent = cell
      ? `${state.W}×${state.H}  (${cell.x}, ${cell.y})`
      : `${state.W}×${state.H}`;
  }

  if (!cell || state.timer || state.tool === 'sel' || state.oPick || state.ulEdit) return;
  if (cell.x < 0 || cell.y < 0 || cell.x >= state.W || cell.y >= state.H) return;

  const s = (state.tool === 'pick' || state.tool === 'fill') ? 1 : sizeOf();
  const x0 = cell.x - (s >> 1);
  const y0 = cell.y - (s >> 1);

  if (state.tool === 'eraser') {
    x.fillStyle = 'rgba(239, 68, 68, 0.35)';
    x.fillRect(x0, y0, s, s);
  } else if (state.tool === 'pick' || state.tool === 'fill') {
    x.fillStyle = 'rgba(245, 158, 11, 0.45)';
    x.fillRect(cell.x, cell.y, 1, 1);
  } else if (state.tool === 'pen' || SHAPES.includes(state.tool)) {
    x.fillStyle = 'rgba(59, 130, 246, 0.38)';
    x.fillRect(x0, y0, s, s);
  }
}

export function layout() {
  const cv = $('#cv');
  cv.style.width = state.W * state.zoom + 'px';
  cv.style.height = state.H * state.zoom + 'px';
  cv.style.left = state.ox + 'px';
  cv.style.top = state.oy + 'px';
  cv.style.transform = state.rot ? `rotate(${state.rot}rad)` : '';

  const g = $('#grid');
  g.style.backgroundImage =
    state.grid && state.zoom >= 6
      ? 'linear-gradient(to right,rgba(128,128,128,.38) 1px,transparent 1px),linear-gradient(to bottom,rgba(128,128,128,.38) 1px,transparent 1px)'
      : 'none';
  g.style.backgroundSize = `${state.zoom}px ${state.zoom}px`;

  const zl = $('#zl');
  if (zl) zl.textContent = `${Math.round(state.zoom * 100)}%  ${state.W}×${state.H}`;
  drawUl();
  drawCursor();
}

export function fit() {
  const stage = $('#stage');
  const r = stage.getBoundingClientRect();
  if (!r.width || !r.height) return;
  const bw = Math.abs(state.W * Math.cos(state.rot)) + Math.abs(state.H * Math.sin(state.rot));
  const bh = Math.abs(state.W * Math.sin(state.rot)) + Math.abs(state.H * Math.cos(state.rot));
  const desktop = window.innerWidth >= 960;
  const padX = desktop ? 64 : 24;
  const padTop = desktop ? 64 : 60;
  const padBottom = desktop ? 64 : 112;
  const availW = Math.max(32, r.width - padX * 2);
  const availH = Math.max(32, r.height - padTop - padBottom);
  state.zoom = Math.max(1, Math.min(64, Math.floor(Math.min(availW / bw, availH / bh))));
  state.ox = (r.width - state.W * state.zoom) / 2;
  state.oy = padTop + (availH - state.H * state.zoom) / 2;
  layout();
}

export function zoomAt(sx, sy, nz) {
  const c = Math.cos(state.rot);
  const s = Math.sin(state.rot);
  const dx = sx - (state.ox + (state.W * state.zoom) / 2);
  const dy = sy - (state.oy + (state.H * state.zoom) / 2);
  const qx = (dx * c + dy * s) / state.zoom;
  const qy = (-dx * s + dy * c) / state.zoom;
  state.zoom = nz;
  state.ox = sx - state.zoom * (qx * c - qy * s) - (state.W * state.zoom) / 2;
  state.oy = sy - state.zoom * (qx * s + qy * c) - (state.H * state.zoom) / 2;
  layout();
}

export function stepZoom(factor) {
  const stage = $('#stage');
  if (!stage) return;
  const r = stage.getBoundingClientRect();
  const next = Math.min(64, Math.max(1, state.zoom * factor));
  zoomAt(r.width / 2, r.height / 2, next);
}

export function rotView(deltaRad) {
  state.rot = (((state.rot + deltaRad + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  fit();
}

export function frameCanvas(f, scale) {
  const t = document.createElement('canvas');
  t.width = state.W;
  t.height = state.H;
  comp(t.getContext('2d'), f.layers);
  const c = document.createElement('canvas');
  c.width = state.W * scale;
  c.height = state.H * scale;
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = false;
  x.drawImage(t, 0, 0, c.width, c.height);
  return c;
}

export function framePixels(f) {
  const t = document.createElement('canvas');
  t.width = state.W;
  t.height = state.H;
  const x = t.getContext('2d');
  comp(x, f.layers);
  return x.getImageData(0, 0, state.W, state.H).data;
}

export function ulPix() {
  const ul = state.ul;
  const key = [
    state.W, state.H, ul.x, ul.y, ul.s, ul.r,
    ul.src.length, ul.img.width, ul.img.height,
  ].join();
  if (state.ulc && state.ulc.k === key) return state.ulc.d;

  const K = 4;
  const c = document.createElement('canvas');
  c.width = state.W * K;
  c.height = state.H * K;
  const x = c.getContext('2d');
  x.imageSmoothingQuality = 'high';
  x.translate(ul.x * K, ul.y * K);
  x.rotate((ul.r * Math.PI) / 180);
  x.scale(K * ul.s, K * ul.s);
  x.drawImage(ul.img, -ul.img.width / 2, -ul.img.height / 2);

  const s = x.getImageData(0, 0, state.W * K, state.H * K).data;
  const d = new Uint8ClampedArray(state.W * state.H * 4);
  for (let y = 0; y < state.H; y++) {
    for (let X = 0; X < state.W; X++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let j = 0; j < K; j++) {
        for (let i = 0; i < K; i++) {
          const p = ((y * K + j) * state.W * K + X * K + i) * 4;
          const al = s[p + 3];
          r += s[p] * al;
          g += s[p + 1] * al;
          b += s[p + 2] * al;
          a += al;
        }
      }
      const o = (y * state.W + X) * 4;
      if (a) {
        d[o] = r / a;
        d[o + 1] = g / a;
        d[o + 2] = b / a;
      }
      d[o + 3] = a / (K * K);
    }
  }
  state.ulc = { k: key, d };
  return d;
}

export function drawOa() {
  const d = $('#oa');
  if (!state.oa) {
    d.style.display = 'none';
    return;
  }
  d.style.display = 'block';
  d.style.left = (state.oa.x1 / state.W) * 100 + '%';
  d.style.top = (state.oa.y1 / state.H) * 100 + '%';
  d.style.width = ((state.oa.x2 - state.oa.x1 + 1) / state.W) * 100 + '%';
  d.style.height = ((state.oa.y2 - state.oa.y1 + 1) / state.H) * 100 + '%';
}
