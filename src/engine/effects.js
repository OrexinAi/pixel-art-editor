import { $, N4, N8, TONE_PRESETS, hex2rgb, state, hooks } from '../state/store.js';
import { comp, mkLayer, ulPix, framePixels } from './canvas.js';
import { commitSelection } from './selection.js';

export function applyColorReplace() {
  commitSelection();
  const [a, b, c] = hex2rgb(state.rf);
  const [r, g, bb] = hex2rgb(state.rt);
  let n = 0;
  const targets = state.rsLayer ? [state.layers[state.cur]] : state.layers;

  for (const l of targets) {
    const im = l.x.getImageData(0, 0, state.W, state.H);
    const d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] && d[i] === a && d[i + 1] === b && d[i + 2] === c) {
        d[i] = r;
        d[i + 1] = g;
        d[i + 2] = bb;
        n++;
      }
    }
    l.x.putImageData(im, 0, 0);
  }

  if (n) {
    hooks.render();
    hooks.push();
  }
  hooks.sheet();
  const m = $('#rmsg');
  if (m) m.textContent = n ? `${n}ドットを置換しました` : '該当する色がありません';
}

export function applyOutline() {
  commitSelection();
  const a = state.oa ? { ...state.oa } : { x1: 0, y1: 0, x2: state.W - 1, y2: state.H - 1 };
  a.x2 = Math.min(a.x2, state.W - 1);
  a.y2 = Math.min(a.y2, state.H - 1);

  const all = state.olScope === 'all';
  let src;
  if (all) {
    const t = document.createElement('canvas');
    t.width = state.W;
    t.height = state.H;
    const tx = t.getContext('2d');
    comp(tx, state.layers);
    src = tx.getImageData(0, 0, state.W, state.H);
  } else {
    src = state.layers[state.cur].x.getImageData(0, 0, state.W, state.H);
  }

  const d = src.data;
  const out = new Uint8ClampedArray(state.W * state.H * 4);
  const nb = state.olNb === 8 ? N8 : N4;
  const [fr0, fg, fb] = hex2rgb(state.oc);
  const k = 1 - state.olDark;
  let cnt = 0;

  for (let y = a.y1; y <= a.y2; y++) {
    for (let x = a.x1; x <= a.x2; x++) {
      const i = (y * state.W + x) * 4;
      if (d[i + 3] > 0) continue;
      let r = 0, g = 0, b = 0, n = 0;
      for (const [dx, dy] of nb) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < a.x1 || ny < a.y1 || nx > a.x2 || ny > a.y2) continue;
        const j = (ny * state.W + nx) * 4;
        if (d[j + 3] > 0) {
          r += d[j];
          g += d[j + 1];
          b += d[j + 2];
          n++;
        }
      }
      if (!n) continue;
      if (state.olAuto) {
        out[i] = (r / n) * k;
        out[i + 1] = (g / n) * k;
        out[i + 2] = (b / n) * k;
      } else {
        out[i] = fr0;
        out[i + 1] = fg;
        out[i + 2] = fb;
      }
      out[i + 3] = 255;
      cnt++;
    }
  }

  if (cnt) {
    if (all) {
      const nl = mkLayer('縁どり');
      nl.x.putImageData(new ImageData(out, state.W, state.H), 0, 0);
      state.layers.unshift(nl);
      state.cur++;
    } else {
      for (let i = 0; i < out.length; i += 4) {
        if (out[i + 3]) {
          d[i] = out[i];
          d[i + 1] = out[i + 1];
          d[i + 2] = out[i + 2];
          d[i + 3] = 255;
        }
      }
      state.layers[state.cur].x.putImageData(src, 0, 0);
    }
    hooks.render();
    hooks.push();
  }

  hooks.sheet();
  const m = $('#omsg');
  if (m) m.textContent = cnt ? `${cnt}ドットの縁を追加しました` : '縁どり対象がありません';
}

export function extractLineArt() {
  let d;
  if (state.lnSrc === 'ul') {
    if (!state.ul) {
      const m = $('#lnm');
      if (m) m.textContent = '下敷きがありません';
      return;
    }
    d = ulPix();
  } else {
    d = framePixels({
      layers:
        state.lnSrc === 'all'
          ? state.layers
          : [{ ...state.layers[state.cur], vis: true, op: 1, blend: 'normal' }],
    });
  }

  const L = new Float32Array(state.W * state.H);
  for (let i = 0; i < state.W * state.H; i++) {
    const a = d[i * 4 + 3] / 255;
    L[i] = (0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]) * a + 255 * (1 - a);
  }

  let m = new Uint8Array(state.W * state.H);
  for (let y = 0; y < state.H; y++) {
    for (let x = 0; x < state.W; x++) {
      const v = L[y * state.W + x];
      let mx = v;
      for (const [dx, dy] of N4) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= state.W || ny >= state.H) continue;
        const u = L[ny * state.W + nx];
        if (u > mx) mx = u;
      }
      if (mx - v > state.lnT) m[y * state.W + x] = 1;
    }
  }

  if (state.lnW === 2) {
    const m2 = m.slice();
    for (let y = 0; y < state.H; y++) {
      for (let x = 0; x < state.W; x++) {
        if (m[y * state.W + x]) {
          for (const [dx, dy] of N4) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < state.W && ny < state.H) {
              m2[ny * state.W + nx] = 1;
            }
          }
        }
      }
    }
    m = m2;
  }

  const fixed =
    state.lnMode === 'black'
      ? [0, 0, 0]
      : state.lnMode === 'col'
      ? hex2rgb(state.lnCol)
      : hex2rgb(state.color);
  const out = new Uint8ClampedArray(state.W * state.H * 4);
  const kk = 1 - state.lnDark;
  let n = 0;

  for (let i = 0; i < state.W * state.H; i++) {
    if (!m[i]) continue;
    let c = fixed;
    if (state.lnMode === 'auto') {
      const x = i % state.W;
      const y = (i / state.W) | 0;
      let R = 0, G = 0, B = 0, cnt = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= state.W || ny >= state.H) continue;
          const j = (ny * state.W + nx) * 4;
          if (d[j + 3] >= 128) {
            R += d[j];
            G += d[j + 1];
            B += d[j + 2];
            cnt++;
          }
        }
      }
      c = cnt ? [(R / cnt) * kk, (G / cnt) * kk, (B / cnt) * kk] : [0, 0, 0];
    }
    out[i * 4] = c[0];
    out[i * 4 + 1] = c[1];
    out[i * 4 + 2] = c[2];
    out[i * 4 + 3] = 255;
    n++;
  }

  if (n) {
    const nl = mkLayer('線画');
    nl.x.putImageData(new ImageData(out, state.W, state.H), 0, 0);
    state.layers.splice(state.cur + 1, 0, nl);
    state.cur++;
    hooks.render();
    hooks.push();
  }

  hooks.sheet();
  const mm = $('#lnm');
  if (mm) {
    mm.textContent = n
      ? `${n}ドットの線画レイヤーを作成しました`
      : '線が見つかりませんでした（感度を下げてください）';
  }
}

export function convertUnderlayToLayer() {
  if (!state.ul) return;
  const d = ulPix();
  const m = state.ucm;
  const out = new Uint8ClampedArray(state.W * state.H * 4);
  const pc = state.upal.map(hex2rgb);
  let n = 0;

  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    let r = d[i];
    let g = d[i + 1];
    let b = d[i + 2];

    if (TONE_PRESETS[m]) {
      let Y = 0.299 * r + 0.587 * g + 0.114 * b;
      if (+state.ucl) {
        const L = +state.ucl - 1;
        Y = (Math.round((Y / 255) * L) * 255) / L;
      }
      [r, g, b] = TONE_PRESETS[m](Y);
    } else if (m === 'p' && pc.length) {
      let bd = 1e9;
      let q = pc[0];
      for (const c of pc) {
        const e = (c[0] - r) ** 2 + (c[1] - g) ** 2 + (c[2] - b) ** 2;
        if (e < bd) {
          bd = e;
          q = c;
        }
      }
      [r, g, b] = q;
    } else if (+state.ucl) {
      const L = +state.ucl - 1;
      const f = (v) => (Math.round((v / 255) * L) * 255) / L;
      r = f(r);
      g = f(g);
      b = f(b);
    }

    out[i] = r;
    out[i + 1] = g;
    out[i + 2] = b;
    out[i + 3] = 255;
    n++;
  }

  const nl = mkLayer('下敷き変換');
  nl.x.putImageData(new ImageData(out, state.W, state.H), 0, 0);
  state.layers.splice(state.cur + 1, 0, nl);
  state.cur++;
  hooks.render();
  hooks.push();
  hooks.sheet();
  const mm = $('#umsg');
  if (mm) mm.textContent = `${n}ドットのレイヤーを作成しました`;
}

export function rotateAllCanvas(mode) {
  commitSelection();
  hooks.stop();
  const ow = state.W;
  const oh = state.H;
  const sw = mode !== '180';
  const nw = sw ? oh : ow;
  const nh = sw ? ow : oh;
  const old = state.fr;

  state.W = nw;
  state.H = nh;
  state.fr = old.map((f) => ({
    ms: f.ms,
    layers: f.layers.map((o) => {
      const n = mkLayer(o.name);
      n.vis = o.vis;
      n.op = o.op;
      n.blend = o.blend;
      const x = n.x;
      x.imageSmoothingEnabled = false;
      x.save();
      if (mode === 'cw') {
        x.translate(nw, 0);
        x.rotate(Math.PI / 2);
      } else if (mode === 'ccw') {
        x.translate(0, nh);
        x.rotate(-Math.PI / 2);
      } else {
        x.translate(nw, nh);
        x.rotate(Math.PI);
      }
      x.drawImage(o.c, 0, 0);
      x.restore();
      return n;
    }),
  }));

  state.layers = state.fr[state.fi].layers;
  state.selFloat = null;
  state.sr = null;
  state.oa = null;
  hooks.drawSr();
  hooks.drawOa();
  hooks.render();
  hooks.fit();
  hooks.tl();
  hooks.push();
  hooks.sheet();
}

export function insertInbetween(selectFrameFn) {
  const n = state.fr.length;
  let a = Math.min(Math.max(1, state.ipa), n) - 1;
  let b = Math.min(Math.max(1, state.ipb), n) - 1;
  let msg = '';

  if (a === b) {
    msg = '違う２コマを指定してください';
  } else {
    if (a > b) [a, b] = [b, a];
    const pa = framePixels(state.fr[a]);
    const pb = framePixels(state.fr[b]);
    const newFrames = [1, 2].map((k) => {
      const t = k / 3;
      const o = new Uint8ClampedArray(state.W * state.H * 4);
      for (let i = 0; i < o.length; i += 4) {
        const wa = pa[i + 3] * (1 - t);
        const wb = pb[i + 3] * t;
        const al = wa + wb;
        if (al < 1) continue;
        for (let c = 0; c < 3; c++) {
          o[i + c] = (pa[i + c] * wa + pb[i + c] * wb) / al;
        }
        o[i + 3] = al;
      }
      const l = mkLayer(`補完${k}`);
      l.x.putImageData(new ImageData(o, state.W, state.H), 0, 0);
      return { ms: state.fr[a].ms, layers: [l] };
    });
    state.fr.splice(a + 1, 0, ...newFrames);
    selectFrameFn(a + 1);
    hooks.push();
    msg = `${a + 1}コマ目の後ろに2コマ挿入しました`;
  }

  hooks.sheet();
  const m = $('#imsg');
  if (m) m.textContent = msg;
}
