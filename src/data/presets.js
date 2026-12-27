import { state, hooks } from '../state/store.js';
import { fit, mkLayer, render } from '../engine/canvas.js';
import { clearSelectionState, commitSelection } from '../engine/selection.js';

export const PRESET_CANVAS_SIZE = 64;

/**
 * Layer stacking order from bottom to top so limbs sit naturally behind torso/clothes,
 * face sits on body, clothes over torso/limbs, and hair on top.
 */
export const PRESET_PARTS = [
  { key: 'limbs', label: '四肢' },
  { key: 'body', label: '身体' },
  { key: 'face', label: '顔パーツ' },
  { key: 'clothes', label: '服' },
  { key: 'hair', label: '髪' },
];

const presetModules = import.meta.glob('../assets/presets/*.png', {
  eager: true,
  import: 'default',
});

function presetAssetUrl(filename) {
  return presetModules[`../assets/presets/${filename}`] || '';
}

export function getPresetPartUrls(charId, selectedParts, targetSize = 64) {
  const suffix = targetSize === 32 ? '_32' : '';
  return PRESET_PARTS.filter((p) => selectedParts[p.key])
    .map((p) => ({
      key: p.key,
      label: p.label,
      url: presetAssetUrl(`${charId}_${p.key}${suffix}.png`),
    }))
    .filter((item) => Boolean(item.url));
}

export const PRESET_CHARACTERS = [
  {
    id: 'male_2',
    name: '男性（2頭身）',
    tag: '2頭身 · 男',
    preview: presetAssetUrl('male_2_preview.png'),
  },
  {
    id: 'female_2',
    name: '女性（2頭身）',
    tag: '2頭身 · 女',
    preview: presetAssetUrl('female_2_preview.png'),
  },
  {
    id: 'male_6',
    name: '男性（6頭身）',
    tag: '6頭身 · 男',
    preview: presetAssetUrl('male_6_preview.png'),
  },
  {
    id: 'female_6',
    name: '女性（6頭身）',
    tag: '6頭身 · 女',
    preview: presetAssetUrl('female_6_preview.png'),
  },
];

function loadImage(src) {
  return new Promise((resolve, reject) => {
    if (!src) return reject(new Error('Missing preset asset URL'));
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${src}`));
    img.src = src;
  });
}

/**
 * Loads selected preset parts as individual layers.
 * @param {string} charId - Preset character ID (male_2, female_2, male_6, female_6)
 * @param {Record<string, boolean>} selectedParts - Map of part key -> enabled
 * @param {'new'|'append'} mode - 'new' creates a fresh project of targetSize; 'append' adds layers to current frame
 * @param {32|64} targetSize - Preset pixel resolution (32 or 64)
 */
export async function applyPreset(charId, selectedParts, mode = 'new', targetSize = 64) {
  const charInfo = PRESET_CHARACTERS.find((c) => c.id === charId);
  if (!charInfo) return false;

  const size = targetSize === 32 ? 32 : 64;
  const suffix = size === 32 ? '_32' : '';

  const activeParts = PRESET_PARTS.filter((p) => selectedParts[p.key]);
  if (!activeParts.length) {
    hooks.toast('読み込むパーツを1つ以上選んでください');
    return false;
  }

  let loaded;
  try {
    loaded = await Promise.all(
      activeParts.map(async (p) => ({
        ...p,
        img: await loadImage(presetAssetUrl(`${charId}_${p.key}${suffix}.png`)),
      }))
    );
  } catch {
    hooks.toast('プリセット画像の読み込みに失敗しました');
    return false;
  }

  hooks.stop();

  if (mode === 'new') {
    clearSelectionState();
    state.W = size;
    state.H = size;
    state.ul = null;
    state.ulc = null;
    state.oa = null;
    hooks.drawOa();

    const newLayers = loaded.map((item) => {
      const l = mkLayer(item.label);
      l.x.imageSmoothingEnabled = false;
      l.x.drawImage(item.img, 0, 0);
      return l;
    });

    state.layers = newLayers;
    state.fr = [{ ms: 125, layers: newLayers }];
    state.fi = 0;
    state.cur = newLayers.length - 1;

    render();
    fit();
    hooks.tl();
    hooks.push();
    hooks.sheet();
    hooks.toast(`${charInfo.name}（${size}×${size}）を${newLayers.length}レイヤーで開きました`);
    return true;
  }

  // mode === 'append': add selected parts as new layers centered on the current canvas
  commitSelection();
  const ox = Math.floor((state.W - size) / 2);
  const oy = Math.floor((state.H - size) / 2);

  let insertAt = state.cur + 1;
  for (const item of loaded) {
    const l = mkLayer(item.label);
    l.x.imageSmoothingEnabled = false;
    l.x.drawImage(item.img, ox, oy);
    state.layers.splice(insertAt, 0, l);
    insertAt++;
  }
  state.cur = insertAt - 1;

  render();
  hooks.push();
  hooks.sheet();
  hooks.toast(`${charInfo.name}（${size}×${size}）の${loaded.length}パーツをレイヤー追加しました`);
  return true;
}

/* ============================================================
 * Multi-angle & Motion Presets (Female 2-head & 6-head)
 * ============================================================ */

const motionModules = import.meta.glob('../assets/presets/motions/*.png', {
  eager: true,
  import: 'default',
});

function motionAssetUrl(filename) {
  return motionModules[`../assets/presets/motions/${filename}`] || '';
}

export const MOTION_PARTS = [
  { key: 'body', label: '身体' },
  { key: 'face', label: '顔パーツ' },
  { key: 'clothes', label: '服' },
  { key: 'hair', label: '髪' },
];

export const MOTION_CHARACTERS = [
  {
    id: 'female_2',
    name: '女性（2頭身）',
    parts: ['body', 'face', 'clothes', 'hair'],
    angleLabels: ['左向き', '右向き', '正面', '斜め', '後ろ'],
    defaultAngleIdx: 2,
  },
  {
    id: 'female_6',
    name: '女性（6頭身）',
    parts: ['body', 'clothes', 'hair'],
    angleLabels: ['正面', '斜め左', '斜め右', '横向き', '後ろ'],
    defaultAngleIdx: 0,
  },
];

export const MOTION_TYPES = [
  { id: 'angle', label: '角度', frames: 5, isAnim: false },
  { id: 'walk', label: '歩行', frames: 4, isAnim: true },
  { id: 'run', label: '走行', frames: 4, isAnim: true },
  { id: 'jump', label: '跳躍', frames: 4, isAnim: true },
];

export function getMotionChar(charId) {
  return MOTION_CHARACTERS.find((c) => c.id === charId) || MOTION_CHARACTERS[0];
}

export function getMotionType(motionType) {
  return MOTION_TYPES.find((m) => m.id === motionType) || MOTION_TYPES[0];
}

export function getMotionFramePartUrls(charId, motionType, frameIdx, selectedParts, targetSize = 64) {
  const charInfo = getMotionChar(charId);
  const suffix = targetSize === 32 ? '_32' : '';
  return MOTION_PARTS.filter((p) => charInfo.parts.includes(p.key) && selectedParts[p.key])
    .map((p) => ({
      key: p.key,
      label: p.label,
      url: motionAssetUrl(`${charInfo.id}_${motionType}_${frameIdx}_${p.key}${suffix}.png`),
    }))
    .filter((item) => Boolean(item.url));
}

/**
 * Loads a single angle or multi-frame motion preset with separated part layers.
 * @param {string} charId - 'female_2' | 'female_6'
 * @param {string} motionType - 'angle' | 'walk' | 'run' | 'jump'
 * @param {Record<string, boolean>} selectedParts
 * @param {'new'|'append'} mode
 * @param {32|64} targetSize
 * @param {number|null} singleFrameIdx - If number, loads only that angle/frame; if null, loads all frames
 */
export async function applyMotionPreset(
  charId,
  motionType,
  selectedParts,
  mode = 'new',
  targetSize = 64,
  singleFrameIdx = null
) {
  const charInfo = getMotionChar(charId);
  const mInfo = getMotionType(motionType);
  const size = targetSize === 32 ? 32 : 64;

  const activeParts = MOTION_PARTS.filter(
    (p) => charInfo.parts.includes(p.key) && selectedParts[p.key]
  );
  if (!activeParts.length) {
    hooks.toast('読み込むパーツを1つ以上選んでください');
    return false;
  }

  const frameIndices =
    singleFrameIdx !== null
      ? [Math.max(0, Math.min(mInfo.frames - 1, singleFrameIdx))]
      : Array.from({ length: mInfo.frames }, (_, i) => i);

  let loadedFrames;
  try {
    loadedFrames = await Promise.all(
      frameIndices.map(async (fi) => {
        const parts = getMotionFramePartUrls(charInfo.id, mInfo.id, fi, selectedParts, size);
        const imgs = await Promise.all(
          parts.map(async (item) => ({
            ...item,
            img: await loadImage(item.url),
          }))
        );
        return { fi, imgs };
      })
    );
  } catch {
    hooks.toast('モーションプリセット画像の読み込みに失敗しました');
    return false;
  }

  hooks.stop();

  const labelDetail =
    singleFrameIdx !== null && mInfo.id === 'angle'
      ? charInfo.angleLabels[frameIndices[0]] || mInfo.label
      : `${mInfo.label}${frameIndices.length}コマ`;

  if (mode === 'new') {
    clearSelectionState();
    state.W = size;
    state.H = size;
    state.ul = null;
    state.ulc = null;
    state.oa = null;
    hooks.drawOa();

    const ms = Math.round(1000 / Math.max(1, state.fps || 8));
    const newFrames = loadedFrames.map(({ imgs }) => {
      const frameLayers = imgs.map((item) => {
        const l = mkLayer(item.label);
        l.x.imageSmoothingEnabled = false;
        l.x.drawImage(item.img, 0, 0);
        return l;
      });
      return { ms, layers: frameLayers };
    });

    state.fr = newFrames;
    state.fi = 0;
    state.layers = newFrames[0].layers;
    state.cur = state.layers.length - 1;

    render();
    fit();
    hooks.tl();
    hooks.push();
    hooks.sheet();
    hooks.toast(`${charInfo.name}・${labelDetail}（${size}×${size}）を開きました`);
    return true;
  }

  // mode === 'append'
  commitSelection();
  const ox = Math.floor((state.W - size) / 2);
  const oy = Math.floor((state.H - size) / 2);

  if (loadedFrames.length === 1) {
    // Single frame -> append layers onto current frame
    let insertAt = state.cur + 1;
    for (const item of loadedFrames[0].imgs) {
      const l = mkLayer(item.label);
      l.x.imageSmoothingEnabled = false;
      l.x.drawImage(item.img, ox, oy);
      state.layers.splice(insertAt, 0, l);
      insertAt++;
    }
    state.cur = insertAt - 1;

    render();
    hooks.push();
    hooks.sheet();
    hooks.toast(`${charInfo.name}・${labelDetail}（${size}×${size}）をレイヤー追加しました`);
    return true;
  }

  // Multi-frame -> append frames after current frame
  const ms = Math.round(1000 / Math.max(1, state.fps || 8));
  const insertPos = state.fi + 1;
  const appendedFrames = loadedFrames.map(({ imgs }) => {
    const frameLayers = imgs.map((item) => {
      const l = mkLayer(item.label);
      l.x.imageSmoothingEnabled = false;
      l.x.drawImage(item.img, ox, oy);
      return l;
    });
    return { ms, layers: frameLayers };
  });

  state.fr.splice(insertPos, 0, ...appendedFrames);
  state.fi = insertPos;
  state.layers = state.fr[state.fi].layers;
  state.cur = state.layers.length - 1;

  render();
  hooks.tl();
  hooks.push();
  hooks.sheet();
  hooks.toast(`${charInfo.name}・${labelDetail}（${size}×${size}）をコマ追加しました`);
  return true;
}
