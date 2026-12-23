import { $, SHAPES, SIZE_OPTIONS, isDesktop, state, hooks } from '../state/store.js';
import { fit, layout, rotView } from '../engine/canvas.js';
import { exportSingleImage } from '../engine/export.js';
import { redo, undo } from '../engine/history.js';
import { drawSr, selectionActions } from '../engine/selection.js';
import { autosave, projectName, saveNow, saveSlot } from '../engine/storage.js';
import { ico } from './icons.js';
import { openTab, positionMobileSheet, renderSheet } from './panels.js';
import { mountAdSlot } from './ads.js';

const TOOL_LIST = [
  ['pen', 'ペン', 'B'],
  ['eraser', '消しゴム', 'E'],
  ['pick', 'スポイト', 'I'],
  ['fill', '塗り', 'G'],
  ['shape', '図形', 'R'],
  ['sel', '選択', 'M'],
];

const DESKTOP_TABS = [
  ['col', 'カラー'],
  ['lay', 'レイヤー'],
  ['anm', 'アニメ'],
  ['ref', '下敷き'],
  ['ol', '縁どり'],
  ['ln', '線画'],
  ['pv', 'プレビュー'],
  ['set', '設定'],
];

const MOBILE_TABS = [
  ['sel', '選択'],
  ['lay', 'レイヤー'],
  ['anm', 'アニメ'],
  ['ref', '下敷き'],
  ['ol', '縁どり'],
  ['ln', '線画'],
  ['pv', 'プレビュー'],
  ['set', '設定'],
];

const SEL_CTX_BTNS = [
  ['sc', 'コピー'],
  ['sx', '切取'],
  ['sp', '貼付'],
  ['sd', '削除'],
  ['sh', '左右反転'],
  ['sv', '上下反転'],
  ['su', '解除'],
];

let toastTimer = null;

export function showToast(msg) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
}

export function openModal(title, html, options = {}) {
  const modal = $('#modal');
  const titleEl = $('#modal-title');
  const mc = $('#mc');
  const adSlot = $('#ad-slot-modal');
  if (!modal || !mc) return;
  if (titleEl) titleEl.textContent = title;
  mc.innerHTML = html;
  if (adSlot) {
    if (options.showAd) {
      mountAdSlot(adSlot, 'exportModal', { format: 'horizontal' });
    } else {
      adSlot.hidden = true;
      adSlot.innerHTML = '';
    }
  }
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
}

export function closeModal() {
  const modal = $('#modal');
  if (!modal) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
}

export function applyTheme() {
  const root = document.documentElement;
  if (state.theme === 'dark' || state.theme === 'light') {
    root.setAttribute('data-theme', state.theme);
  } else {
    root.removeAttribute('data-theme');
  }
  const btn = $('#theme-btn');
  if (btn) {
    btn.innerHTML = ico(state.theme === 'dark' ? 'moon' : state.theme === 'light' ? 'sun' : 'themeAuto');
    btn.title = `テーマ: ${state.theme === 'dark' ? 'ダーク' : state.theme === 'light' ? 'ライト' : '自動'}`;
  }
  try {
    localStorage.setItem('dottheme', state.theme);
  } catch {
    // ignore
  }
}

export function renderTabs() {
  const tabsEl = $('#tabs');
  if (!tabsEl) return;
  const list = isDesktop() ? DESKTOP_TABS : MOBILE_TABS;
  tabsEl.innerHTML = list
    .map(([t, label]) => `<button class="tab-btn" data-t="${t}" role="tab">${ico(t)}<span>${label}</span></button>`)
    .join('');
}

function shapeSelectHtml(cls = '') {
  return `
    <select id="shp" class="${cls}" aria-label="図形の種類">
      ${[
        ['line', '直線'],
        ['rect', '四角'],
        ['ell', '円'],
      ]
        .map(([v, n]) => `<option value="${v}" ${v === state.tool ? 'selected' : ''}>${n}</option>`)
        .join('')}
    </select>
  `;
}

function sizeSelectHtml(kind, cls = '') {
  const v = kind === 'pen' ? state.szP : kind === 'eraser' ? state.szE : state.szS;
  return `
    <label class="inline-ctrl ${cls}">
      <span>太さ</span>
      <select data-sz="${kind}" aria-label="太さ">
        ${SIZE_OPTIONS.map((n) => `<option value="${n}" ${n === v ? 'selected' : ''}>${n}px</option>`).join('')}
      </select>
    </label>
  `;
}

export function renderTools() {
  const nav = $('#tools');
  const ctx = $('#tool-context');
  if (!nav) return;

  const isShape = SHAPES.includes(state.tool);

  const colorBtnHtml = `
    <button id="cc" class="color-chip-btn" title="カラーパネルを開く (${state.color.toUpperCase()})" aria-label="カラー選択">
      <span class="color-chip-fill" style="background:${state.color};opacity:${state.alpha}"></span>
    </button>
  `;

  nav.innerHTML =
    TOOL_LIST.map(([k, label, key]) => {
      const active = state.tool === k || (k === 'shape' && isShape);
      let extra = '';
      if (k === 'pen') extra += colorBtnHtml;
      if (k === 'shape' && isShape) extra += shapeSelectHtml('mobile-only-ctrl');
      if (((k === 'pen' || k === 'eraser') && state.tool === k) || (k === 'shape' && isShape)) {
        extra += sizeSelectHtml(k, 'mobile-only-ctrl');
      }
      return `<button data-k="${k}" class="tool-btn ${active ? 'on' : ''}" title="${label} (${key})">${ico(k)}<span>${label}</span></button>${extra}`;
    }).join('') +
    `<button id="fs" class="mobile-only-ctrl ${state.fillShape ? 'on' : ''}" style="flex:none">${state.fillShape ? '塗り図形' : '枠のみ'}</button>` +
    (state.follow && state.ul ? `<span class="follow-badge mobile-only-ctrl">追従中</span>` : '');

  // Desktop floating contextual options bar
  if (ctx) {
    const parts = [];
    if (state.tool === 'pen') {
      parts.push(sizeSelectHtml('pen'));
      if (state.follow && state.ul) {
        parts.push('<span class="follow-badge">下敷き追従モード ON</span>');
      }
    } else if (state.tool === 'eraser') {
      parts.push(sizeSelectHtml('eraser'));
    } else if (isShape) {
      parts.push(shapeSelectHtml());
      parts.push(sizeSelectHtml('shape'));
      parts.push(
        `<button id="fs-ctx" class="${state.fillShape ? 'on' : ''}" style="min-height:30px;padding:0 10px;font-size:12px">${state.fillShape ? '塗りつぶし' : '枠のみ'}</button>`
      );
    } else if (state.tool === 'sel') {
      parts.push(
        SEL_CTX_BTNS.map(([k, n]) => `<button data-s="${k}" style="min-height:30px;padding:0 9px;font-size:12px">${n}</button>`).join('')
      );
    }
    ctx.innerHTML = parts.join('');
  }
}

export function initChrome(openShortcutsModal) {
  // Header & HUD icons
  $('#undo').innerHTML = ico('undo');
  $('#redo').innerHTML = ico('redo');
  $('#help-btn').innerHTML = ico('help');
  $('#sv').innerHTML = `${ico('save')}<span class="btn-label">保存</span>`;
  $('#exp').innerHTML = `${ico('exp')}<span class="btn-label">書出</span>`;
  $('#fit').innerHTML = ico('fit');
  $('#gt').innerHTML = ico('grid');
  $('#rt').innerHTML = ico('rot');
  $('#inspector-toggle').innerHTML = ico('sidebar');

  document.documentElement.style.setProperty('--mo', state.mo + '%');
  applyTheme();
  renderTabs();

  // Header buttons
  $('#undo').addEventListener('click', undo);
  $('#redo').addEventListener('click', redo);
  $('#exp').addEventListener('click', exportSingleImage);
  $('#mx').addEventListener('click', closeModal);
  $('#modal').addEventListener('click', (e) => {
    if (e.target.id === 'modal') closeModal();
  });

  $('#help-btn').addEventListener('click', openShortcutsModal);

  $('#theme-btn').addEventListener('click', () => {
    const order = ['auto', 'dark', 'light'];
    state.theme = order[(order.indexOf(state.theme) + 1) % order.length];
    applyTheme();
    showToast(`テーマ: ${state.theme === 'dark' ? 'ダーク' : state.theme === 'light' ? 'ライト' : '自動'}`);
  });

  $('#sv').addEventListener('click', async () => {
    try {
      await saveSlot(projectName());
      showToast(`「${projectName()}」を保存しました`);
    } catch {
      showToast('保存に失敗しました');
    }
  });

  $('#pname').addEventListener('change', autosave);

  // Canvas HUD buttons
  $('#fit').addEventListener('click', fit);
  $('#gt').addEventListener('click', (e) => {
    state.grid = !state.grid;
    e.currentTarget.classList.toggle('on', state.grid);
    layout();
  });
  $('#rt').addEventListener('click', () => rotView(Math.PI / 2));

  $('#inspector-toggle').addEventListener('click', (e) => {
    state.inspectorCollapsed = !state.inspectorCollapsed;
    $('#inspector').classList.toggle('collapsed', state.inspectorCollapsed);
    e.currentTarget.classList.toggle('on', !state.inspectorCollapsed);
    setTimeout(fit, 220);
  });

  // Mobile sheet close bar
  $('#shx').addEventListener('click', () => {
    state.tab = null;
    if (state.tool === 'sel') {
      state.tool = 'pen';
      renderTools();
      drawSr();
    }
    renderSheet();
  });

  // Tabs click
  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-t]');
    if (b) openTab(b.dataset.t);
  });

  // Tools dock click & change
  $('#tools').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.k) {
      state.tool = b.dataset.k === 'shape' ? state.shp : b.dataset.k;
      if (state.tab === 'sel' && state.tool !== 'sel' && !isDesktop()) {
        state.tab = null;
        renderSheet();
      }
      renderTools();
      drawSr();
      return;
    }
    if (b.id === 'fs') {
      state.fillShape = !state.fillShape;
      renderTools();
      return;
    }
    if (b.id === 'cc') {
      openTab('col');
    }
  });

  const onToolOptionChange = (e) => {
    const t = e.target;
    if (t.id === 'shp') {
      state.shp = t.value;
      state.tool = t.value;
      renderTools();
    } else if (t.dataset.sz) {
      const k = t.dataset.sz;
      const v = +t.value;
      if (k === 'pen') state.szP = v;
      else if (k === 'eraser') state.szE = v;
      else state.szS = v;
      renderTools();
    }
  };

  $('#tools').addEventListener('change', onToolOptionChange);
  $('#tool-context').addEventListener('change', onToolOptionChange);

  $('#tool-context').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.id === 'fs-ctx') {
      state.fillShape = !state.fillShape;
      renderTools();
    } else if (b.dataset.s) {
      selectionActions[b.dataset.s]?.();
      drawSr();
    }
  });

  // Responsive resize
  let wasDesktop = isDesktop();
  window.addEventListener('resize', () => {
    const nowDesktop = isDesktop();
    if (nowDesktop !== wasDesktop) {
      wasDesktop = nowDesktop;
      renderTabs();
      renderSheet();
    }
    positionMobileSheet();
    fit();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      clearTimeout(state.autosaveTimer);
      saveNow();
    }
  });
}
