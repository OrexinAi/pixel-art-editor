import { $, state, hooks, activeTab } from '../state/store.js';
import { mkLayer } from './canvas.js';

const snapLayers = (ls) =>
  ls.map((l) => ({
    name: l.name,
    vis: l.vis,
    op: l.op,
    blend: l.blend,
    d: l.x.getImageData(0, 0, state.W, state.H),
  }));

const takeSnap = () => ({
  W: state.W,
  H: state.H,
  cur: state.cur,
  fi: state.fi,
  frames: state.fr.map((f) => ({ ms: f.ms, ls: snapLayers(f.layers) })),
});

const restoreLayers = (arr) =>
  arr.map((o) => {
    const l = mkLayer(o.name);
    l.vis = o.vis;
    l.op = o.op;
    l.blend = o.blend;
    l.x.putImageData(o.d, 0, 0);
    return l;
  });

export function updateHistoryButtons() {
  const u = $('#undo');
  const r = $('#redo');
  if (u) u.disabled = state.hi < 1;
  if (r) r.disabled = state.hi >= state.hist.length - 1;
}

export function restoreSnap(s) {
  hooks.stop();
  state.selFloat = null;
  state.sm = null;
  state.sd = null;
  state.W = s.W;
  state.H = s.H;
  state.cur = s.cur;
  state.fi = s.fi;
  state.fr = s.frames.map((f) => ({ ms: f.ms, layers: restoreLayers(f.ls) }));
  state.layers = state.fr[state.fi].layers;
  hooks.render();
  hooks.layout();
  hooks.drawSr();
  hooks.tl();
  if (activeTab()) hooks.sheet();
  hooks.autosave();
}

export function pushHistory() {
  state.hist = state.hist.slice(0, state.hi + 1);
  state.hist.push(takeSnap());
  if (state.hist.length > 60) state.hist.shift();
  state.hi = state.hist.length - 1;
  updateHistoryButtons();
  hooks.autosave();
}

export function undo() {
  if (state.hi > 0) {
    state.hi--;
    restoreSnap(state.hist[state.hi]);
    updateHistoryButtons();
  }
}

export function redo() {
  if (state.hi < state.hist.length - 1) {
    state.hi++;
    restoreSnap(state.hist[state.hi]);
    updateHistoryButtons();
  }
}
