import { $, SHAPES, SIZE_OPTIONS, activeTab, hooks, state, swapColors } from '../state/store.js';
import { fit, layout, stepZoom } from '../engine/canvas.js';
import { redo, undo } from '../engine/history.js';
import { commitSelection, drawSr, nudgeSelection, selectionActions } from '../engine/selection.js';
import { projectName, saveSlot } from '../engine/storage.js';
import { setSpacePanning } from './stage.js';
import { closeModal, openModal } from './chrome.js';

const SHORTCUTS = [
  ['B / P', 'ペン'],
  ['E', '消しゴム'],
  ['右クリック', 'クイック消しゴム（PC）'],
  ['I / Alt+クリック', 'スポイト / 一時スポイト'],
  ['X', 'メイン色とサブ色を入替'],
  ['G', '塗りつぶし'],
  ['L / R / O', '直線 / 四角 / 円'],
  ['M', '範囲選択'],
  ['↑ ↓ ← →', '選択範囲を1px移動'],
  ['Enter / Esc', '選択を確定 / 解除'],
  ['[ / ]', 'ブラシサイズ変更'],
  ['Space + ドラッグ', 'キャンバス移動'],
  ['ホイール / + -', 'ズーム'],
  ['0', '全体表示'],
  ['H', 'グリッド表示切替'],
  ['Ctrl + Z', '元に戻す'],
  ['Ctrl + Shift + Z', 'やり直す'],
  ['Ctrl + S', 'プロジェクト保存'],
  ['Ctrl + C / X / V', 'コピー / 切取 / 貼付'],
];

export function openShortcutsModal() {
  const html = `
    <div class="shortcut-grid">
      ${SHORTCUTS.map(
        ([k, desc]) => `<div class="shortcut-row"><span>${desc}</span><kbd>${k}</kbd></div>`
      ).join('')}
    </div>
  `;
  openModal('キーボードショートカット', html);
}

function adjustBrushSize(delta) {
  const key = state.tool === 'eraser' ? 'szE' : SHAPES.includes(state.tool) ? 'szS' : 'szP';
  const idx = SIZE_OPTIONS.indexOf(state[key]);
  const next = Math.max(0, Math.min(SIZE_OPTIONS.length - 1, (idx === -1 ? 0 : idx) + delta));
  state[key] = SIZE_OPTIONS[next];
  hooks.tools();
  hooks.drawCursor();
  hooks.toast(`太さ: ${state[key]}px`);
}

export function bindShortcuts() {
  const isTyping = (el) =>
    el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

  window.addEventListener('keydown', async (e) => {
    if (e.key === 'Escape') {
      if ($('#modal')?.classList.contains('open')) {
        closeModal();
        return;
      }
      if (state.oPick) {
        state.oPick = false;
        hooks.modeBanner();
        hooks.sheet();
        return;
      }
      if (state.ulEdit) {
        state.ulEdit = false;
        hooks.modeBanner();
        hooks.sheet();
        return;
      }
      if (state.sr) {
        selectionActions.su();
        return;
      }
    }

    if (isTyping(e.target)) return;

    const mod = e.ctrlKey || e.metaKey;

    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo();
      else undo();
      return;
    }

    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      redo();
      return;
    }

    if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      try {
        await saveSlot(projectName());
        hooks.toast(`「${projectName()}」を保存しました`);
      } catch {
        hooks.toast('保存できませんでした');
      }
      return;
    }

    if (mod && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      selectionActions.sc();
      return;
    }
    if (mod && e.key.toLowerCase() === 'x') {
      e.preventDefault();
      selectionActions.sx();
      return;
    }
    if (mod && e.key.toLowerCase() === 'v') {
      e.preventDefault();
      selectionActions.sp();
      return;
    }

    if (mod || e.altKey) return;

    if (e.code === 'Space') {
      e.preventDefault();
      setSpacePanning(true);
      return;
    }

    const switchTool = (next) => {
      if (state.tool === 'sel' && next !== 'sel') {
        commitSelection();
        const st = $('#stage');
        if (st) st.style.cursor = '';
      }
      state.tool = next;
      hooks.tools();
      drawSr();
    };

    const k = e.key.toLowerCase();
    if (k === 'b' || k === 'p') {
      switchTool('pen');
    } else if (k === 'e') {
      switchTool('eraser');
    } else if (k === 'i') {
      switchTool('pick');
    } else if (k === 'g') {
      switchTool('fill');
    } else if (k === 'l') {
      state.shp = 'line';
      switchTool('line');
    } else if (k === 'r') {
      state.shp = 'rect';
      switchTool('rect');
    } else if (k === 'o') {
      state.shp = 'ell';
      switchTool('ell');
    } else if (k === 'm') {
      switchTool('sel');
    } else if (e.key === 'ArrowUp' && nudgeSelection(0, -1)) {
      e.preventDefault();
    } else if (e.key === 'ArrowDown' && nudgeSelection(0, 1)) {
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && nudgeSelection(-1, 0)) {
      e.preventDefault();
    } else if (e.key === 'ArrowRight' && nudgeSelection(1, 0)) {
      e.preventDefault();
    } else if (e.key === 'Enter' && state.tool === 'sel' && state.selFloat) {
      e.preventDefault();
      commitSelection();
      hooks.toast('移動を確定しました');
    } else if (k === 'x') {
      swapColors();
      hooks.tools();
      if (activeTab() === 'col') hooks.sheet();
      hooks.toast(`色を入替: ${state.color.toUpperCase()}`);
    } else if (k === '[') {
      adjustBrushSize(-1);
    } else if (k === ']') {
      adjustBrushSize(1);
    } else if (e.key === '+' || e.key === '=') {
      stepZoom(1.25);
    } else if (e.key === '-') {
      stepZoom(0.8);
    } else if (k === 'h') {
      state.grid = !state.grid;
      $('#gt')?.classList.toggle('on', state.grid);
      layout();
    } else if (k === '0') {
      fit();
    } else if (e.key === '?') {
      openShortcutsModal();
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      if (state.tool === 'sel' && state.sr) {
        e.preventDefault();
        selectionActions.sd();
      }
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      setSpacePanning(false);
    }
  });

  window.addEventListener('blur', () => {
    setSpacePanning(false);
  });
}
