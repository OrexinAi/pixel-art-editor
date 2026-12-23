import { $, PREVIEW_BGS, state, hooks, activeTab } from '../state/store.js';
import { comp } from '../engine/canvas.js';

const pvAuto = () => Math.max(1, Math.floor(120 / Math.max(state.W, state.H)));

export function pvDraw(ls) {
  const c = $('#pvc');
  const pv = $('#pv');
  const pw = $('#pvw');
  if (!c || !pv || !pw) return;

  if (c.width !== state.W || c.height !== state.H) {
    c.width = state.W;
    c.height = state.H;
  }
  const x = c.getContext('2d');
  x.clearRect(0, 0, state.W, state.H);
  comp(x, ls);

  const s =
    state.pvS ||
    (state.pvWd
      ? Math.max(1, Math.floor(Math.min((state.pvWd - 16) / state.W, (state.pvHt - 12) / state.H)))
      : pvAuto());
  state.pvCur = s;
  c.style.width = state.W * s + 'px';
  c.style.height = state.H * s + 'px';
  pv.style.width = state.pvWd ? state.pvWd + 'px' : '';
  pw.style.height = state.pvWd ? state.pvHt + 'px' : '';
  pw.style.maxHeight = state.pvWd ? 'none' : '';
  pw.style.background = PREVIEW_BGS[state.pvB][0];
}

export function pvRender() {
  if (activeTab() === 'lay') hooks.thumbs();
  if (!state.pt) pvDraw(state.layers);
}

export function pvRef() {
  pvDraw(state.pt ? state.fr[state.pf % state.fr.length].layers : state.layers);
}

export function pvPlay() {
  if (state.pt) {
    clearTimeout(state.pt);
    state.pt = null;
    pvRender();
    return;
  }
  if (state.fr.length < 2) {
    hooks.toast('プレビュー再生には2コマ以上必要です');
    return;
  }
  state.pf = state.fi;
  const step = () => {
    state.pf = (state.pf + 1) % state.fr.length;
    pvDraw(state.fr[state.pf].layers);
    state.pt = setTimeout(step, state.fr[state.pf].ms);
  };
  state.pt = setTimeout(step, state.fr[state.pf].ms);
}

export function bindPreviewWindow() {
  const pv = $('#pv');
  const ph = $('#pvh');
  const rz = $('#pvrz');
  const stage = $('#stage');

  let drag = null;
  let resizeDrag = null;

  pv.addEventListener('wheel', (e) => e.stopPropagation());

  ph.addEventListener('pointerdown', (e) => {
    ph.setPointerCapture(e.pointerId);
    const r = pv.getBoundingClientRect();
    const sr = stage.getBoundingClientRect();
    drag = { x: e.clientX, y: e.clientY, l: r.left - sr.left, t: r.top - sr.top, m: false };
  });

  ph.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 4) drag.m = true;
    if (!drag.m) return;
    const sr = stage.getBoundingClientRect();
    pv.style.right = 'auto';
    pv.style.bottom = 'auto';
    pv.style.left = Math.max(0, Math.min(sr.width - pv.offsetWidth, drag.l + dx)) + 'px';
    pv.style.top = Math.max(0, Math.min(sr.height - pv.offsetHeight, drag.t + dy)) + 'px';
  });

  ph.addEventListener('pointerup', () => {
    if (drag && !drag.m) pv.classList.toggle('min');
    drag = null;
  });
  ph.addEventListener('pointercancel', () => {
    drag = null;
  });

  function pvAbs() {
    const r = pv.getBoundingClientRect();
    const sr = stage.getBoundingClientRect();
    pv.style.left = r.left - sr.left + 'px';
    pv.style.top = r.top - sr.top + 'px';
    pv.style.right = 'auto';
    pv.style.bottom = 'auto';
  }

  rz.addEventListener('pointerdown', (e) => {
    rz.setPointerCapture(e.pointerId);
    pvAbs();
    resizeDrag = {
      x: e.clientX,
      y: e.clientY,
      w: pv.offsetWidth,
      h: $('#pvw').offsetHeight,
    };
  });

  rz.addEventListener('pointermove', (e) => {
    if (!resizeDrag) return;
    const sr = stage.getBoundingClientRect();
    const r = pv.getBoundingClientRect();
    state.pvWd = Math.round(Math.max(88, Math.min(sr.right - r.left - 4, resizeDrag.w + e.clientX - resizeDrag.x)));
    state.pvHt = Math.round(Math.max(40, Math.min(sr.bottom - r.top - 90, resizeDrag.h + e.clientY - resizeDrag.y)));
    pvRef();
  });

  rz.addEventListener('pointerup', () => {
    resizeDrag = null;
  });
  rz.addEventListener('pointercancel', () => {
    resizeDrag = null;
  });
}
