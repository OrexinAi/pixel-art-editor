import { $, state, hooks, activeTab } from '../state/store.js';
import { mkLayer } from './canvas.js';
import { commitSelection } from './selection.js';
import { ico } from '../ui/icons.js';

export function newFrame(copyCurrent) {
  return {
    ms: state.fr[state.fi].ms,
    layers: state.layers.map((l) => {
      const n = mkLayer(l.name);
      n.vis = l.vis;
      n.op = l.op;
      n.blend = l.blend;
      if (copyCurrent) n.x.drawImage(l.c, 0, 0);
      return n;
    }),
  };
}

export function stopAnim() {
  clearTimeout(state.timer);
  state.timer = null;
  renderTimeline();
}

export function selectFrame(k) {
  commitSelection();
  state.fi = k;
  state.ipa = k + 1;
  state.ipb = Math.min(k + 2, state.fr.length);
  state.layers = state.fr[k].layers;
  state.cur = Math.min(state.cur, state.layers.length - 1);
  hooks.render();
  renderTimeline();
  if (activeTab() === 'lay' || activeTab() === 'anm') hooks.sheet();
}

export function togglePlay() {
  if (state.timer) {
    stopAnim();
    hooks.render();
    return;
  }
  if (state.fr.length < 2) {
    hooks.toast('再生するには2コマ以上必要です');
    return;
  }
  const step = () => {
    selectFrame((state.fi + 1) % state.fr.length);
    state.timer = setTimeout(step, state.fr[state.fi].ms);
  };
  state.timer = setTimeout(step, state.fr[state.fi].ms);
  renderTimeline();
}

export function deleteFrame(idx = state.fi) {
  if (state.fr.length <= 1) {
    hooks.toast('最後の1コマは削除できません');
    return false;
  }
  if (state.timer) stopAnim();
  const target = Math.max(0, Math.min(state.fr.length - 1, idx));
  state.fr.splice(target, 1);
  selectFrame(Math.min(target, state.fr.length - 1));
  hooks.push();
  hooks.toast(`${target + 1}コマ目を削除しました`);
  return true;
}

export function renderTimeline() {
  const tl = $('#tl');
  if (!tl) return;
  const framesHtml = state.fr
    .map(
      (f, i) =>
        `<button class="frame-btn ${i === state.fi ? 'on' : ''}" data-f="${i}" title="${i + 1}コマ目 (${f.ms}ms)">${i + 1}</button>`
    )
    .join('');

  tl.innerHTML = `
    <button data-f="play" class="${state.timer ? 'on' : ''}" title="再生/停止">${ico(state.timer ? 'stop' : 'play')}</button>
    <button data-f="onion" class="${state.onion ? 'studio-on' : ''}" title="オニオンスキン">${ico('onion')}</button>
    <div class="hud-divider"></div>
    ${framesHtml}
    <button data-f="add" title="空のコマを追加">${ico('plus')}</button>
    <button data-f="del" class="danger-btn" title="選択中のコマを削除" aria-label="選択中のコマを削除" ${state.fr.length <= 1 ? 'disabled' : ''}>${ico('trash')}</button>
    <div class="timeline-meta desktop-only">
      <span class="mono-pill">${state.fi + 1}/${state.fr.length} コマ · ${state.fps} FPS</span>
    </div>
  `;
}

export function bindTimeline() {
  $('#tl').addEventListener('click', (e) => {
    const b = e.target.closest('[data-f]');
    if (!b || b.disabled) return;
    const k = b.dataset.f;
    if (k === 'play') {
      togglePlay();
      return;
    }
    if (k === 'onion') {
      state.onion = !state.onion;
      hooks.render();
      renderTimeline();
      if (activeTab() === 'anm') hooks.sheet();
      return;
    }
    if (state.timer) stopAnim();
    if (k === 'add') {
      state.fr.splice(state.fi + 1, 0, newFrame(false));
      selectFrame(state.fi + 1);
      hooks.push();
    } else if (k === 'del') {
      deleteFrame(state.fi);
    } else {
      selectFrame(+k);
    }
  });
}
