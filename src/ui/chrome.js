import {
  $,
  SHAPES,
  SIZE_OPTIONS,
  activeTab,
  hooks,
  isDesktop,
  recordRecentColor,
  state,
  swapColors,
} from '../state/store.js';
import { fit, layout, rotView, stepZoom } from '../engine/canvas.js';
import { exportSingleImage } from '../engine/export.js';
import { redo, undo } from '../engine/history.js';
import { commitSelection, drawSr, selectionActions } from '../engine/selection.js';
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
  ['pre', 'プリセット'],
  ['anm', 'アニメ'],
  ['ref', '下敷き'],
  ['ol', '縁どり'],
  ['ln', '線画'],
  ['pv', 'プレビュー'],
  ['set', '設定'],
];

const MOBILE_TABS = [
  ['col', 'カラー'],
  ['lay', 'レイヤー'],
  ['pre', 'プリセット'],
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
  toastTimer = setTimeout(() => el.classList.remove('show'), 2000);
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

export function syncPreviewToggleBtn() {
  const btn = $('#pv-toggle');
  if (!btn) return;
  btn.classList.toggle('on', !state.pvHide);
  btn.title = state.pvHide ? 'プレビュー小窓を表示' : 'プレビュー小窓を隠す';
}

export function renderModeBanner() {
  const el = $('#mode-banner');
  if (!el) return;

  if (state.oPick) {
    el.hidden = false;
    el.innerHTML = `
      <span class="mode-dot"></span>
      <span>縁どり範囲をドラッグで指定中</span>
      <button type="button" data-exit="opk">キャンセル</button>
    `;
  } else if (state.ulEdit && state.ul) {
    el.hidden = false;
    el.innerHTML = `
      <span class="mode-dot"></span>
      <span>下敷きをドラッグで移動中</span>
      <button type="button" data-exit="ue">移動を完了</button>
    `;
  } else if (state.follow && state.ul) {
    el.hidden = false;
    el.innerHTML = `
      <span class="mode-dot"></span>
      <span>下敷き追従モード ON（なぞると下敷きの色で描画）</span>
      <button type="button" data-exit="ufo">OFFにする</button>
    `;
  } else {
    el.hidden = true;
    el.innerHTML = '';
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

function sizePillsHtml(kind, compact = false) {
  const current = kind === 'pen' ? state.szP : kind === 'eraser' ? state.szE : state.szS;
  const sizes = compact ? [1, 2, 3, 4, 6, 8, 12, 16] : SIZE_OPTIONS;
  return `
    <div class="ctx-group" role="group" aria-label="太さ">
      <span class="ctx-label">太さ</span>
      <div class="pill-strip">
        ${sizes
          .map(
            (n) =>
              `<button type="button" class="pill-btn ${n === current ? 'on' : ''}" data-sz-kind="${kind}" data-sz-val="${n}" title="${n}px">${n}</button>`
          )
          .join('')}
      </div>
    </div>
  `;
}

function shapePillsHtml() {
  return `
    <div class="ctx-group" role="group" aria-label="図形の種類">
      <div class="pill-strip">
        ${[
          ['line', '直線', 'lineShape'],
          ['rect', '四角', 'rectShape'],
          ['ell', '円', 'ellShape'],
        ]
          .map(
            ([v, label, iconName]) =>
              `<button type="button" class="pill-btn ${v === state.tool ? 'on' : ''}" data-shp="${v}" title="${label}">${ico(iconName)}<span>${label}</span></button>`
          )
          .join('')}
      </div>
    </div>
    ${
      state.tool !== 'line'
        ? `<div class="ctx-group"><button type="button" class="pill-btn ${state.fillShape ? 'studio-on' : ''}" data-fill-toggle="1">${state.fillShape ? '塗りつぶし' : '枠のみ'}</button></div>`
        : ''
    }
  `;
}

function recentSwatchesHtml(limit = 6) {
  const list = state.recentColors.slice(0, limit);
  if (!list.length) return '';
  return `
    <div class="ctx-group" role="group" aria-label="最近使った色">
      <span class="ctx-label">履歴</span>
      <div class="quick-swatches">
        ${list
          .map(
            (c) =>
              `<button type="button" class="qsw ${c.toLowerCase() === state.color.toLowerCase() ? 'on' : ''}" data-qcol="${c}" style="background:${c}" title="${c.toUpperCase()}" aria-label="色 ${c}"></button>`
          )
          .join('')}
      </div>
    </div>
  `;
}

function buildToolContextHtml(forMobile = false) {
  const isShape = SHAPES.includes(state.tool);
  const parts = [];

  if (state.tool === 'pen') {
    parts.push(sizePillsHtml('pen', forMobile));
    parts.push(recentSwatchesHtml(forMobile ? 5 : 6));
  } else if (state.tool === 'eraser') {
    parts.push(sizePillsHtml('eraser', forMobile));
  } else if (isShape) {
    parts.push(shapePillsHtml());
    if (state.tool === 'line' || !state.fillShape) {
      parts.push(sizePillsHtml('shape', forMobile));
    }
  } else if (state.tool === 'fill' || state.tool === 'pick') {
    parts.push(recentSwatchesHtml(forMobile ? 7 : 8));
    parts.push(
      `<button type="button" class="pill-btn" data-swap-col="1" title="メイン色とサブ色を入替 (X)">${ico('swap')}<span>色入替</span></button>`
    );
  } else if (state.tool === 'sel') {
    parts.push(
      `<div class="pill-strip">${SEL_CTX_BTNS.map(
        ([k, n]) => `<button type="button" class="pill-btn" data-s="${k}">${n}</button>`
      ).join('')}</div>`
    );
  }

  return parts.join('<div class="ctx-sep"></div>');
}

export function renderTools() {
  const nav = $('#tools');
  const ctx = $('#tool-context');
  const subbar = $('#tool-subbar');
  if (!nav) return;

  const isShape = SHAPES.includes(state.tool);

  const dualColorHtml = `
    <div class="dual-color-widget" aria-label="描画色とサブ色">
      <button type="button" id="cc-sub" class="sub-color-btn" title="サブ色をクリックで入替 (X): ${state.subColor.toUpperCase()}" aria-label="サブ色と入替">
        <span class="color-chip-fill" style="background:${state.subColor}"></span>
      </button>
      <button type="button" id="cc" class="main-color-btn" title="メイン色 (クリックでカラーパネル): ${state.color.toUpperCase()}" aria-label="カラーパネルを開く">
        <span class="color-chip-fill" style="background:${state.color};opacity:${state.alpha}"></span>
      </button>
    </div>
  `;

  const desktopRecentHtml = `
    <div class="dock-recent desktop-only" aria-label="最近使った色">
      ${state.recentColors
        .slice(0, 6)
        .map(
          (c) =>
            `<button type="button" class="qsw ${c.toLowerCase() === state.color.toLowerCase() ? 'on' : ''}" data-qcol="${c}" style="background:${c}" title="${c.toUpperCase()}" aria-label="色 ${c}"></button>`
        )
        .join('')}
    </div>
  `;

  nav.innerHTML =
    dualColorHtml +
    TOOL_LIST.map(([k, label, key]) => {
      const active = state.tool === k || (k === 'shape' && isShape);
      return `<button type="button" data-k="${k}" class="tool-btn ${active ? 'on' : ''}" title="${label} (${key})">${ico(k)}<span>${label}</span></button>`;
    }).join('') +
    desktopRecentHtml;

  if (ctx) {
    ctx.innerHTML = buildToolContextHtml(false);
  }
  if (subbar) {
    subbar.innerHTML = buildToolContextHtml(true);
  }

  renderModeBanner();
  positionMobileSheet();
}

export function initChrome(openShortcutsModal) {
  // Header & HUD icons
  $('#undo').innerHTML = ico('undo');
  $('#redo').innerHTML = ico('redo');
  $('#help-btn').innerHTML = ico('help');
  $('#sv').innerHTML = `${ico('save')}<span class="btn-label">保存</span>`;
  $('#exp').innerHTML = `${ico('exp')}<span class="btn-label">書出</span>`;
  $('#zoom-out').innerHTML = ico('zoomOut');
  $('#zoom-in').innerHTML = ico('zoomIn');
  $('#fit').innerHTML = ico('fit');
  $('#gt').innerHTML = ico('grid');
  $('#rt').innerHTML = ico('rot');
  $('#pv-toggle').innerHTML = ico('pv');
  $('#inspector-toggle').innerHTML = ico('sidebar');

  document.documentElement.style.setProperty('--mo', state.mo + '%');
  applyTheme();
  syncPreviewToggleBtn();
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
  $('#zoom-out').addEventListener('click', () => stepZoom(0.8));
  $('#zoom-in').addEventListener('click', () => stepZoom(1.25));
  $('#fit').addEventListener('click', fit);
  $('#gt').addEventListener('click', (e) => {
    state.grid = !state.grid;
    e.currentTarget.classList.toggle('on', state.grid);
    layout();
  });
  $('#rt').addEventListener('click', () => rotView(Math.PI / 2));

  $('#pv-toggle').addEventListener('click', () => {
    state.pvHide = !state.pvHide;
    $('#pv').style.display = state.pvHide ? 'none' : '';
    syncPreviewToggleBtn();
    if (activeTab() === 'pv') renderSheet();
  });

  $('#inspector-toggle').addEventListener('click', (e) => {
    state.inspectorCollapsed = !state.inspectorCollapsed;
    $('#inspector').classList.toggle('collapsed', state.inspectorCollapsed);
    e.currentTarget.classList.toggle('on', !state.inspectorCollapsed);
    setTimeout(fit, 220);
  });

  // Mode banner exit buttons
  $('#mode-banner').addEventListener('click', (e) => {
    const b = e.target.closest('[data-exit]');
    if (!b) return;
    const mode = b.dataset.exit;
    if (mode === 'opk') {
      state.oPick = false;
      showToast('範囲指定をキャンセルしました');
    } else if (mode === 'ue') {
      state.ulEdit = false;
      showToast('下敷きの移動を完了しました');
    } else if (mode === 'ufo') {
      state.follow = false;
      showToast('追従モードをOFFにしました');
    }
    renderModeBanner();
    renderSheet();
  });

  // Mobile sheet close bar
  $('#shx').addEventListener('click', () => {
    state.tab = null;
    renderSheet();
  });

  // Tabs click
  $('#tabs').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-t]');
    if (b) openTab(b.dataset.t);
  });

  // Shared click handler for context bars (#tool-context and #tool-subbar)
  const onContextClick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;

    if (b.dataset.szKind) {
      const k = b.dataset.szKind;
      const v = +b.dataset.szVal;
      if (k === 'pen') state.szP = v;
      else if (k === 'eraser') state.szE = v;
      else state.szS = v;
      renderTools();
      hooks.drawCursor();
      return;
    }

    if (b.dataset.shp) {
      state.shp = b.dataset.shp;
      state.tool = b.dataset.shp;
      renderTools();
      hooks.drawCursor();
      return;
    }

    if (b.dataset.fillToggle) {
      state.fillShape = !state.fillShape;
      renderTools();
      return;
    }

    if (b.dataset.qcol) {
      state.color = b.dataset.qcol;
      recordRecentColor(state.color);
      if (state.tool === 'eraser') state.tool = 'pen';
      renderTools();
      if (activeTab() === 'col') renderSheet();
      return;
    }

    if (b.dataset.swapCol) {
      swapColors();
      renderTools();
      if (activeTab() === 'col') renderSheet();
      showToast(`色を入替: ${state.color.toUpperCase()}`);
      return;
    }

    if (b.dataset.s) {
      selectionActions[b.dataset.s]?.();
      drawSr();
    }
  };

  $('#tool-context').addEventListener('click', onContextClick);
  $('#tool-subbar').addEventListener('click', onContextClick);

  // Tools dock click
  $('#tools').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;

    if (b.dataset.qcol) {
      state.color = b.dataset.qcol;
      recordRecentColor(state.color);
      if (state.tool === 'eraser') state.tool = 'pen';
      renderTools();
      if (activeTab() === 'col') renderSheet();
      return;
    }

    if (b.id === 'cc') {
      openTab('col');
      return;
    }

    if (b.id === 'cc-sub') {
      swapColors();
      renderTools();
      if (activeTab() === 'col') renderSheet();
      showToast(`色を入替: ${state.color.toUpperCase()}`);
      return;
    }

    if (b.dataset.k) {
      const nextTool = b.dataset.k === 'shape' ? state.shp : b.dataset.k;
      if (state.tool === 'sel' && nextTool !== 'sel') {
        commitSelection();
        const st = $('#stage');
        if (st) st.style.cursor = '';
      }
      state.tool = nextTool;
      renderTools();
      drawSr();
    }
  });

  // Responsive resize
  let wasDesktop = isDesktop();
  window.addEventListener('resize', () => {
    const nowDesktop = isDesktop();
    if (nowDesktop !== wasDesktop) {
      wasDesktop = nowDesktop;
      if (!nowDesktop) {
        state.tab = null;
      } else if (!state.tab) {
        state.tab = state.desktopTab || 'lay';
      }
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
