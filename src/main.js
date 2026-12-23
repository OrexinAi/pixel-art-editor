import './styles/main.css';
import { $, hooks, isDesktop, state } from './state/store.js';
import { drawCursor, drawOa, drawUl, fit, layout, mkLayer, render } from './engine/canvas.js';
import { pushHistory, updateHistoryButtons } from './engine/history.js';
import { drawSr } from './engine/selection.js';
import { autosave, restoreAuto } from './engine/storage.js';
import { bindTimeline, renderTimeline, stopAnim } from './engine/animation.js';
import { bindPreviewWindow, pvRef, pvRender } from './ui/preview.js';
import { bindStage } from './ui/stage.js';
import { bindSheetEvents, renderLayerThumbs, renderSheet } from './ui/panels.js';
import { initChrome, openModal, renderModeBanner, renderTools, showToast } from './ui/chrome.js';
import { bindShortcuts, openShortcutsModal } from './ui/shortcuts.js';
import { mountAdSlot } from './ui/ads.js';

// Wire cross-module hooks
hooks.render = render;
hooks.layout = layout;
hooks.fit = fit;
hooks.tools = renderTools;
hooks.tl = renderTimeline;
hooks.sheet = renderSheet;
hooks.thumbs = renderLayerThumbs;
hooks.pvRender = pvRender;
hooks.pvRef = pvRef;
hooks.drawUl = drawUl;
hooks.drawSr = drawSr;
hooks.drawOa = drawOa;
hooks.drawCursor = drawCursor;
hooks.modeBanner = renderModeBanner;
hooks.autosave = autosave;
hooks.push = pushHistory;
hooks.stop = stopAnim;
hooks.updateHistoryButtons = updateHistoryButtons;
hooks.toast = showToast;
hooks.openModal = openModal;

function init() {
  // Initial 32x32 frame & layer
  state.layers = [mkLayer('レイヤー1')];
  state.fr = [{ ms: 125, layers: state.layers }];
  if (isDesktop()) {
    state.tab = 'lay';
  }

  initChrome(openShortcutsModal);
  bindStage();
  bindTimeline();
  bindPreviewWindow();
  bindSheetEvents();
  bindShortcuts();

  render();
  renderTools();
  renderTimeline();
  renderSheet();
  fit();
  pushHistory();
  restoreAuto();

  // Safely mount desktop inspector ad slot (no-op unless ADS_CONFIG.enabled is true)
  mountAdSlot($('#ad-slot-inspector'), 'inspectorBottom', { format: 'rectangle' });

  // Register PWA Service Worker
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }
}

init();
