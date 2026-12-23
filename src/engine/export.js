import { $, esc, state, hooks } from '../state/store.js';
import { frameCanvas } from './canvas.js';

function safeBaseName() {
  return ($('#pname')?.value || 'dot').replace(/[\\/:*?"<>|\s]/g, '_') || 'dot';
}

function showBlobModal(blob, title, subtitle, filename) {
  const url = URL.createObjectURL(blob);
  const html = `
    <p class="hint-text" style="margin:0;text-align:center">${esc(subtitle)} / 画像を長押しまたはボタンで保存</p>
    <img src="${url}" alt="${esc(title)}" />
    <div class="modal-actions">
      <a class="download-link" href="${url}" download="${esc(filename)}">ダウンロード (${esc(filename)})</a>
    </div>
  `;
  hooks.openModal(title, html, { showAd: true });
}

export function exportSingleImage() {
  const s = +(($('#sc') || {}).value || state.expScale || 8);
  const f = ($('#fm') || {}).value || state.expFormat || 'png';
  state.expScale = s;
  state.expFormat = f;

  const o = document.createElement('canvas');
  o.width = state.W * s;
  o.height = state.H * s;
  const x = o.getContext('2d');
  if (f === 'jpeg' || (state.bgExp && state.bgMode === 'solid')) {
    x.fillStyle = state.bgMode === 'solid' ? state.bgCol : '#ffffff';
    x.fillRect(0, 0, o.width, o.height);
  }
  x.imageSmoothingEnabled = false;
  x.drawImage(frameCanvas({ layers: state.layers }, 1), 0, 0, o.width, o.height);

  o.toBlob(
    (b) => {
      if (!b) return;
      const ext = f === 'png' ? 'png' : 'jpg';
      showBlobModal(b, '画像書き出し', `${o.width}×${o.height}px (${ext.toUpperCase()})`, `${safeBaseName()}.${ext}`);
    },
    'image/' + f,
    0.95
  );
}

export function exportSpriteSheet() {
  const s = +(($('#xs') || {}).value || state.expAnimScale || 4);
  state.expAnimScale = s;
  const c = document.createElement('canvas');
  c.width = state.W * s * state.fr.length;
  c.height = state.H * s;
  const x = c.getContext('2d');
  state.fr.forEach((f, i) => x.drawImage(frameCanvas(f, s), i * state.W * s, 0));
  c.toBlob((b) => {
    if (!b) return;
    showBlobModal(b, 'スプライトシート書き出し', `${c.width}×${c.height}px (${state.fr.length}コマ)`, `${safeBaseName()}_sheet.png`);
  }, 'image/png');
}

export async function exportSequencePng() {
  const s = +(($('#xs') || {}).value || state.expAnimScale || 4);
  state.expAnimScale = s;
  const nm = safeBaseName();
  const blobs = await Promise.all(
    state.fr.map((f) => new Promise((r) => frameCanvas(f, s).toBlob(r, 'image/png')))
  );

  const items = blobs
    .map((b, i) => {
      const u = URL.createObjectURL(b);
      const fname = `${nm}_${String(i + 1).padStart(4, '0')}.png`;
      return `
        <figure class="seq-item">
          <a href="${u}" download="${esc(fname)}" title="クリックで保存">
            <img src="${u}" alt="${esc(fname)}" />
          </a>
          <figcaption>${esc(fname)}</figcaption>
        </figure>
      `;
    })
    .join('');

  hooks.openModal(
    '連番PNG書き出し',
    `<p class="hint-text" style="margin:0;text-align:center">連番PNG ${blobs.length}枚 / 各画像をクリックまたは長押しで保存</p><div class="seq-grid">${items}</div>`,
    { showAd: true }
  );
}

function lzw(px) {
  const o = [];
  let a = 0;
  let n = 0;
  let cs = 9;
  let nx = 258;
  const d = new Map();
  const put = (c) => {
    a |= c << n;
    n += cs;
    while (n >= 8) {
      o.push(a & 255);
      a >>>= 8;
      n -= 8;
    }
  };
  put(256);
  let p = px[0];
  for (let i = 1; i < px.length; i++) {
    const k = px[i];
    const key = p * 256 + k;
    const v = d.get(key);
    if (v !== undefined) {
      p = v;
    } else {
      put(p);
      if (nx >= 4096) {
        put(256);
        d.clear();
        nx = 258;
        cs = 9;
      } else {
        d.set(key, nx++);
        if (nx > 1 << cs) cs++;
      }
      p = k;
    }
  }
  put(p);
  put(257);
  if (n > 0) o.push(a & 255);
  return o;
}

export function exportGif() {
  const s = +(($('#xs') || {}).value || state.expAnimScale || 4);
  state.expAnimScale = s;
  const w = state.W * s;
  const h = state.H * s;
  const fs = state.fr.map((f) => frameCanvas(f, s).getContext('2d').getImageData(0, 0, w, h).data);
  const q = (v) => Math.round(v / 51) * 51;
  const key = (d, i, ex) =>
    ex
      ? (d[i] << 16) | (d[i + 1] << 8) | d[i + 2]
      : (q(d[i]) << 16) | (q(d[i + 1]) << 8) | q(d[i + 2]);

  let ex = true;
  let pm = new Map();
  for (let t = 0; t < 2; t++) {
    pm = new Map();
    for (const d of fs) {
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] >= 128) pm.set(key(d, i, ex), 0);
      }
    }
    if (pm.size <= 255) break;
    ex = false;
  }

  let n = 1;
  const pal = [0, 0, 0];
  const u = (v) => [v & 255, v >> 8];
  const o = [...'GIF89a'].map((c) => c.charCodeAt(0));

  for (const k of pm.keys()) {
    pm.set(k, n++);
    pal.push(k >> 16, (k >> 8) & 255, k & 255);
  }
  while (pal.length < 768) pal.push(0);

  o.push(
    ...u(w),
    ...u(h),
    0xf7,
    0,
    0,
    ...pal,
    0x21,
    0xff,
    11,
    ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)),
    3,
    1,
    0,
    0,
    0
  );

  state.fr.forEach((f, k) => {
    const d = fs[k];
    const px = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < d.length; i += 4, j++) {
      if (d[i + 3] >= 128) px[j] = pm.get(key(d, i, ex));
    }
    o.push(
      0x21,
      0xf9,
      4,
      9,
      ...u(Math.max(2, Math.round(f.ms / 10))),
      0,
      0,
      0x2c,
      0,
      0,
      0,
      0,
      ...u(w),
      ...u(h),
      0,
      8
    );
    const c = lzw(px);
    for (let i = 0; i < c.length; i += 255) {
      const b = c.slice(i, i + 255);
      o.push(b.length);
      for (const v of b) o.push(v);
    }
    o.push(0);
  });

  o.push(0x3b);
  showBlobModal(
    new Blob([new Uint8Array(o)], { type: 'image/gif' }),
    'GIFアニメーション書き出し',
    `GIF ${w}×${h}px (${state.fr.length}コマ)`,
    `${safeBaseName()}.gif`
  );
}
