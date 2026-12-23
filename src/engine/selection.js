import { $, state, hooks, clampCell } from '../state/store.js';

export const inSr = (c) =>
  state.sr &&
  c.x >= state.sr.x1 &&
  c.x <= state.sr.x2 &&
  c.y >= state.sr.y1 &&
  c.y <= state.sr.y2;

const selRectOrAll = () => state.sr || { x1: 0, y1: 0, x2: state.W - 1, y2: state.H - 1 };

export function grab(r) {
  const w = r.x2 - r.x1 + 1;
  const h = r.y2 - r.y1 + 1;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  c.getContext('2d').drawImage(state.layers[state.cur].c, r.x1, r.y1, w, h, 0, 0, w, h);
  return c;
}

export function drawSr() {
  const d = $('#sr');
  if (!state.sr || state.tool !== 'sel') {
    d.style.display = 'none';
    return;
  }
  d.style.display = 'block';
  d.style.left = (state.sr.x1 / state.W) * 100 + '%';
  d.style.top = (state.sr.y1 / state.H) * 100 + '%';
  d.style.width = ((state.sr.x2 - state.sr.x1 + 1) / state.W) * 100 + '%';
  d.style.height = ((state.sr.y2 - state.sr.y1 + 1) / state.H) * 100 + '%';
}

export function selDown(c) {
  if (inSr(c)) {
    state.sm = 'move';
    state.sd = {
      c,
      sn: state.layers[state.cur].x.getImageData(0, 0, state.W, state.H),
      r: { ...state.sr },
      tc: grab(state.sr),
      m: false,
    };
  } else {
    state.sm = 'new';
    state.sd = { c };
    state.sr = { x1: c.x, y1: c.y, x2: c.x, y2: c.y };
    drawSr();
  }
}

export function selMove(p) {
  if (state.sm === 'new') {
    const c = clampCell(p);
    const o = state.sd.c;
    state.sr = {
      x1: Math.min(o.x, c.x),
      y1: Math.min(o.y, c.y),
      x2: Math.max(o.x, c.x),
      y2: Math.max(o.y, c.y),
    };
    drawSr();
  } else if (state.sm === 'move') {
    const dx = p.x - state.sd.c.x;
    const dy = p.y - state.sd.c.y;
    const r = state.sd.r;
    const x = state.layers[state.cur].x;
    state.sd.m = Boolean(dx || dy);
    x.putImageData(state.sd.sn, 0, 0);
    x.clearRect(r.x1, r.y1, r.x2 - r.x1 + 1, r.y2 - r.y1 + 1);
    x.drawImage(state.sd.tc, r.x1 + dx, r.y1 + dy);
    state.sr = { x1: r.x1 + dx, y1: r.y1 + dy, x2: r.x2 + dx, y2: r.y2 + dy };
    hooks.render();
    drawSr();
  }
}

export function selUp() {
  if (state.sm === 'move' && state.sd?.m) {
    hooks.push();
  }
  state.sm = null;
  state.sd = null;
}

export function selCancel() {
  if (state.sm === 'move' && state.sd) {
    state.layers[state.cur].x.putImageData(state.sd.sn, 0, 0);
    state.sr = state.sd.r;
    hooks.render();
    drawSr();
  }
  state.sm = null;
  state.sd = null;
}

export function flip(horizontal) {
  const r = selRectOrAll();
  const w = r.x2 - r.x1 + 1;
  const hh = r.y2 - r.y1 + 1;
  const t = grab(r);
  const x = state.layers[state.cur].x;
  x.clearRect(r.x1, r.y1, w, hh);
  x.save();
  if (horizontal) {
    x.translate(r.x1 + w, r.y1);
    x.scale(-1, 1);
  } else {
    x.translate(r.x1, r.y1 + hh);
    x.scale(1, -1);
  }
  x.drawImage(t, 0, 0);
  x.restore();
  hooks.render();
  hooks.push();
}

export const selectionActions = {
  sc() {
    state.clip = grab(selRectOrAll());
    hooks.toast('選択範囲をコピーしました');
  },
  sx() {
    if (!state.sr) return;
    state.clip = grab(state.sr);
    state.layers[state.cur].x.clearRect(
      state.sr.x1,
      state.sr.y1,
      state.sr.x2 - state.sr.x1 + 1,
      state.sr.y2 - state.sr.y1 + 1
    );
    hooks.render();
    hooks.push();
    hooks.toast('選択範囲を切り取りました');
  },
  sp() {
    if (!state.clip) {
      hooks.toast('クリップボードが空です');
      return;
    }
    const x0 = state.sr ? state.sr.x1 : 0;
    const y0 = state.sr ? state.sr.y1 : 0;
    state.layers[state.cur].x.drawImage(state.clip, x0, y0);
    state.sr = {
      x1: x0,
      y1: y0,
      x2: x0 + state.clip.width - 1,
      y2: y0 + state.clip.height - 1,
    };
    hooks.render();
    hooks.push();
    drawSr();
    hooks.toast('貼り付けました');
  },
  sd() {
    if (!state.sr) return;
    state.layers[state.cur].x.clearRect(
      state.sr.x1,
      state.sr.y1,
      state.sr.x2 - state.sr.x1 + 1,
      state.sr.y2 - state.sr.y1 + 1
    );
    hooks.render();
    hooks.push();
  },
  sh: () => flip(true),
  sv: () => flip(false),
  su() {
    state.sr = null;
    drawSr();
  },
};
