import { $, esc, state, hooks, activeTab } from '../state/store.js';
import { mkLayer, applyBg, setUl } from './canvas.js';

const serializeLayers = (ls) => {
  const activeLayer = ls === state.layers ? state.layers[state.cur] : null;
  return ls.map((l) => {
    let png;
    if (l === activeLayer && state.selFloat) {
      const t = document.createElement('canvas');
      t.width = state.W;
      t.height = state.H;
      const tx = t.getContext('2d');
      tx.imageSmoothingEnabled = false;
      tx.drawImage(l.c, 0, 0);
      tx.drawImage(state.selFloat.canvas, state.selFloat.r.x1, state.selFloat.r.y1);
      png = t.toDataURL();
    } else {
      png = l.c.toDataURL();
    }
    return {
      name: l.name,
      vis: l.vis,
      op: l.op,
      blend: l.blend,
      png,
    };
  });
};

export function serializeProject() {
  return {
    v: 2,
    name: $('#pname')?.value || '',
    W: state.W,
    H: state.H,
    cur: state.cur,
    fi: state.fi,
    fps: state.fps,
    pal: state.pal,
    upal: state.upal,
    bg: { m: state.bgMode, c: state.bgCol, e: state.bgExp },
    ul: state.ul
      ? {
          src: state.ul.src,
          x: state.ul.x,
          y: state.ul.y,
          s: state.ul.s,
          r: state.ul.r,
          op: state.ul.op,
          vis: state.ul.vis,
        }
      : null,
    frames: state.fr.map((f) => ({ ms: f.ms, layers: serializeLayers(f.layers) })),
  };
}

export async function loadProject(p) {
  hooks.stop();
  const fs = p.frames || [{ ms: 125, layers: p.layers }];
  const readImg = (o) =>
    new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res([o, im]);
      im.onerror = rej;
      im.src = o.png;
    });

  const all = await Promise.all(fs.map((f) => Promise.all(f.layers.map(readImg))));
  state.W = p.W;
  state.H = p.H;
  state.fr = all.map((ls, k) => ({
    ms: fs[k].ms || 125,
    layers: ls.map(([o, im]) => {
      const l = mkLayer(o.name);
      l.vis = o.vis;
      l.op = o.op;
      l.blend = o.blend;
      l.x.drawImage(im, 0, 0);
      return l;
    }),
  }));
  state.fi = Math.min(p.fi || 0, state.fr.length - 1);
  state.layers = state.fr[state.fi].layers;
  state.cur = Math.min(p.cur || 0, state.layers.length - 1);
  if (p.pal) state.pal = p.pal;
  state.fps = p.fps || 8;
  if (p.upal) state.upal = p.upal;
  if (p.bg) {
    state.bgMode = p.bg.m;
    state.bgCol = p.bg.c;
    state.bgExp = p.bg.e;
    applyBg();
  }
  await setUl(p.ul);
  const pn = $('#pname');
  if (pn) pn.value = p.name || '';
  state.hist = [];
  state.hi = -1;
  hooks.render();
  hooks.fit();
  hooks.tl();
  hooks.push();
  if (activeTab()) hooks.sheet();
}

export function idbx(mode, fn) {
  return new Promise((res, rej) => {
    const r = indexedDB.open('dotedit', 1);
    r.onupgradeneeded = () => {
      if (!r.result.objectStoreNames.contains('p')) {
        r.result.createObjectStore('p');
      }
    };
    r.onerror = () => rej(r.error);
    r.onsuccess = () => {
      const t = r.result.transaction('p', mode);
      const q = fn(t.objectStore('p'));
      q.onsuccess = () => res(q.result);
      q.onerror = () => rej(q.error);
    };
  });
}

export function setAutosaveStatus(text) {
  const el = $('#asv');
  if (el) el.textContent = text || `自動保存 ${new Date().toTimeString().slice(0, 5)}`;
}

export async function saveNow() {
  if (!state.ready) return;
  try {
    await idbx('readwrite', (s) => s.put({ auto: 1, t: Date.now(), data: serializeProject() }, 'auto'));
    setAutosaveStatus();
  } catch {
    // ignore storage quota errors
  }
}

export function autosave() {
  clearTimeout(state.autosaveTimer);
  state.autosaveTimer = setTimeout(saveNow, 1500);
}

export async function restoreAuto() {
  try {
    const o = await idbx('readonly', (s) => s.get('auto'));
    if (o && o.data) {
      await loadProject(o.data);
      setAutosaveStatus('前回の作業を復元');
    }
  } catch {
    // ignore
  }
  state.ready = true;
}

export function projectName() {
  return ($('#pname')?.value || '無題').trim() || '無題';
}

export async function saveSlot(name) {
  await idbx('readwrite', (s) => s.put({ name, t: Date.now(), data: serializeProject() }, 'slot:' + name));
}

export async function deleteSlot(name) {
  await idbx('readwrite', (s) => s.delete('slot:' + name));
}

export async function loadSlot(name) {
  return idbx('readonly', (s) => s.get('slot:' + name));
}

export async function renderSlotsList() {
  const el = $('#slots');
  if (!el) return;
  try {
    const all = (await idbx('readonly', (s) => s.getAll()))
      .filter((v) => v && v.name)
      .sort((a, b) => b.t - a.t);
    el.innerHTML = all.length
      ? all
          .map(
            (v) => `
        <div class="slot-card">
          <div class="slot-info">
            <div class="slot-name">${esc(v.name)}</div>
            <div class="slot-time">${new Date(v.t).toLocaleString('ja-JP')}</div>
          </div>
          <button data-a="slo" data-n="${esc(v.name)}">開く</button>
          <button class="danger-btn" data-a="sld" data-n="${esc(v.name)}">削除</button>
        </div>`
          )
          .join('')
      : '<p class="hint-text">保存データはまだありません</p>';
  } catch {
    el.innerHTML = '<p class="hint-text">ブラウザの保存が使えません</p>';
  }
}

export function downloadProjectJson() {
  const json = JSON.stringify(serializeProject());
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${projectName().replace(/[\\/:*?"<>|\s]/g, '_')}.dotedit.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  hooks.toast('プロジェクトJSONをダウンロードしました');
}
