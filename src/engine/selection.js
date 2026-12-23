import { $, state, hooks, clampCell } from '../state/store.js';

export const inSr = (c) =>
  Boolean(
    state.sr &&
      c.x >= state.sr.x1 &&
      c.x <= state.sr.x2 &&
      c.y >= state.sr.y1 &&
      c.y <= state.sr.y2
  );

const selRectOrAll = () => state.sr || { x1: 0, y1: 0, x2: state.W - 1, y2: state.H - 1 };

function cloneCanvas(src) {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0);
  return c;
}

/**
 * Safely grabs pixels from the current layer within rectangle r,
 * clipping to canvas bounds [0, W] x [0, H] so out-of-bounds coordinates
 * never distort or erase pixels.
 */
export function grab(r) {
  const w = Math.max(1, r.x2 - r.x1 + 1);
  const h = Math.max(1, r.y2 - r.y1 + 1);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const sx1 = Math.max(0, r.x1);
  const sy1 = Math.max(0, r.y1);
  const sx2 = Math.min(state.W - 1, r.x2);
  const sy2 = Math.min(state.H - 1, r.y2);

  if (sx1 <= sx2 && sy1 <= sy2) {
    const sw = sx2 - sx1 + 1;
    const sh = sy2 - sy1 + 1;
    ctx.drawImage(
      state.layers[state.cur].c,
      sx1,
      sy1,
      sw,
      sh,
      sx1 - r.x1,
      sy1 - r.y1,
      sw,
      sh
    );
  }
  return c;
}

export function drawSr() {
  const d = $('#sr');
  if (!d) return;
  if (!state.sr || state.tool !== 'sel') {
    d.style.display = 'none';
    d.classList.remove('floating', 'moving');
    return;
  }
  d.style.display = 'block';
  d.classList.toggle('floating', Boolean(state.selFloat));
  d.classList.toggle('moving', state.sm === 'move');
  d.style.left = (state.sr.x1 / state.W) * 100 + '%';
  d.style.top = (state.sr.y1 / state.H) * 100 + '%';
  d.style.width = ((state.sr.x2 - state.sr.x1 + 1) / state.W) * 100 + '%';
  d.style.height = ((state.sr.y2 - state.sr.y1 + 1) / state.H) * 100 + '%';
}

function renderFloat() {
  if (!state.selFloat) return;
  const layer = state.layers[state.cur];
  if (!layer) return;
  const x = layer.x;
  x.putImageData(state.selFloat.base, 0, 0);
  x.imageSmoothingEnabled = false;
  x.drawImage(state.selFloat.canvas, state.selFloat.r.x1, state.selFloat.r.y1);
  hooks.render();
}

function liftSelection() {
  if (state.selFloat || !state.sr) return;
  const layer = state.layers[state.cur];
  if (!layer) return;

  const r = { ...state.sr };
  const canvas = grab(r);

  // Clear the lifted rectangle from the layer to build the untouched base
  const x = layer.x;
  const cx1 = Math.max(0, r.x1);
  const cy1 = Math.max(0, r.y1);
  const cx2 = Math.min(state.W - 1, r.x2);
  const cy2 = Math.min(state.H - 1, r.y2);
  if (cx1 <= cx2 && cy1 <= cy2) {
    x.clearRect(cx1, cy1, cx2 - cx1 + 1, cy2 - cy1 + 1);
  }
  const base = x.getImageData(0, 0, state.W, state.H);

  state.selFloat = { base, canvas, r };
  renderFloat();
}

export function commitSelection() {
  if (!state.selFloat) return;
  // Layer already contains base + floating pixels
  state.selFloat = null;
  drawSr();
}

export function clearSelectionState() {
  state.selFloat = null;
  state.sr = null;
  state.sm = null;
  state.sd = null;
  drawSr();
}

export function selDown(c) {
  if (inSr(c)) {
    liftSelection();
    state.sm = 'move';
    state.sd = {
      c,
      startR: { ...state.selFloat.r },
      moved: false,
    };
    drawSr();
  } else {
    commitSelection();
    if (c.x >= 0 && c.y >= 0 && c.x < state.W && c.y < state.H) {
      state.sm = 'new';
      state.sd = { c };
      state.sr = { x1: c.x, y1: c.y, x2: c.x, y2: c.y };
    } else {
      state.sr = null;
      state.sm = null;
      state.sd = null;
    }
    drawSr();
  }
}

export function selMove(p) {
  if (state.sm === 'new' && state.sd) {
    const c = clampCell(p);
    const o = state.sd.c;
    state.sr = {
      x1: Math.min(o.x, c.x),
      y1: Math.min(o.y, c.y),
      x2: Math.max(o.x, c.x),
      y2: Math.max(o.y, c.y),
    };
    drawSr();
  } else if (state.sm === 'move' && state.sd && state.selFloat) {
    const dx = p.x - state.sd.c.x;
    const dy = p.y - state.sd.c.y;
    const r = state.sd.startR;
    state.sd.moved = Boolean(dx || dy);
    const nextR = {
      x1: r.x1 + dx,
      y1: r.y1 + dy,
      x2: r.x2 + dx,
      y2: r.y2 + dy,
    };
    state.selFloat.r = nextR;
    state.sr = { ...nextR };
    renderFloat();
    drawSr();
  }
}

export function selUp() {
  const moved = state.sm === 'move' && Boolean(state.sd?.moved);
  state.sm = null;
  state.sd = null;
  drawSr();
  if (moved) {
    hooks.push();
  }
}

export function selCancel() {
  if (state.sm === 'move' && state.sd && state.selFloat) {
    state.selFloat.r = { ...state.sd.startR };
    state.sr = { ...state.sd.startR };
    renderFloat();
  }
  state.sm = null;
  state.sd = null;
  drawSr();
}

export function nudgeSelection(dx, dy) {
  if (state.tool !== 'sel' || !state.sr) return false;
  liftSelection();
  if (!state.selFloat) return false;
  const r = state.selFloat.r;
  const nextR = {
    x1: r.x1 + dx,
    y1: r.y1 + dy,
    x2: r.x2 + dx,
    y2: r.y2 + dy,
  };
  state.selFloat.r = nextR;
  state.sr = { ...nextR };
  renderFloat();
  drawSr();
  hooks.push();
  return true;
}

export function flip(horizontal) {
  if (state.selFloat) {
    const src = state.selFloat.canvas;
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.save();
    if (horizontal) {
      ctx.translate(src.width, 0);
      ctx.scale(-1, 1);
    } else {
      ctx.translate(0, src.height);
      ctx.scale(1, -1);
    }
    ctx.drawImage(src, 0, 0);
    ctx.restore();
    state.selFloat.canvas = c;
    renderFloat();
    hooks.push();
    return;
  }

  const r = selRectOrAll();
  const w = r.x2 - r.x1 + 1;
  const hh = r.y2 - r.y1 + 1;
  const t = grab(r);
  const x = state.layers[state.cur].x;
  x.clearRect(r.x1, r.y1, w, hh);
  x.imageSmoothingEnabled = false;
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
    state.clip = state.selFloat ? cloneCanvas(state.selFloat.canvas) : grab(selRectOrAll());
    hooks.toast('選択範囲をコピーしました');
  },
  sx() {
    if (!state.sr) return;
    if (state.selFloat) {
      state.clip = cloneCanvas(state.selFloat.canvas);
      state.layers[state.cur].x.putImageData(state.selFloat.base, 0, 0);
      state.selFloat = null;
      state.sr = null;
      hooks.render();
      hooks.push();
      drawSr();
      hooks.toast('選択範囲を切り取りました');
      return;
    }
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
    commitSelection();
    const layer = state.layers[state.cur];
    const base = layer.x.getImageData(0, 0, state.W, state.H);
    const x0 = state.sr ? state.sr.x1 : Math.max(0, Math.floor((state.W - state.clip.width) / 2));
    const y0 = state.sr ? state.sr.y1 : Math.max(0, Math.floor((state.H - state.clip.height) / 2));
    const r = {
      x1: x0,
      y1: y0,
      x2: x0 + state.clip.width - 1,
      y2: y0 + state.clip.height - 1,
    };
    state.tool = 'sel';
    state.selFloat = { base, canvas: cloneCanvas(state.clip), r };
    state.sr = { ...r };
    renderFloat();
    hooks.tools();
    drawSr();
    hooks.push();
    hooks.toast('貼り付けました（ドラッグで移動できます）');
  },
  sd() {
    if (!state.sr) return;
    if (state.selFloat) {
      state.layers[state.cur].x.putImageData(state.selFloat.base, 0, 0);
      state.selFloat = null;
      state.sr = null;
      hooks.render();
      hooks.push();
      drawSr();
      return;
    }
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
    commitSelection();
    state.sr = null;
    drawSr();
  },
};
