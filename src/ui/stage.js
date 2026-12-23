import { $, state, hooks, clampCell, activeTab, recordRecentColor } from '../state/store.js';
import { drawCursor, drawOa, drawUl, layout, render, zoomAt } from '../engine/canvas.js';
import { erasePlot, flood, line, pick, plot, shape } from '../engine/drawing.js';
import { inSr, selCancel, selDown, selMove, selUp } from '../engine/selection.js';

export let spacePanning = false;

export function setSpacePanning(active) {
  spacePanning = active;
  const stage = $('#stage');
  if (stage) stage.classList.toggle('panning', active);
}

export function bindStage() {
  const stage = $('#stage');
  const ptrs = new Map();
  let drawing = false;
  let quickErasing = false;
  let sn = null;
  let st0 = null;
  let last = null;
  let gesture = null;
  let ulDrag = null;
  let panDrag = null;

  // Disable browser right-click menu on canvas so PC right-click works as Quick Eraser
  stage.addEventListener('contextmenu', (e) => {
    if (!e.target.closest('#info, #pv, #tool-context, #mode-banner')) {
      e.preventDefault();
    }
  });

  const rel = (e) => {
    const r = stage.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };

  const cell = (e) => {
    const p = rel(e);
    const c = Math.cos(state.rot);
    const s = Math.sin(state.rot);
    const dx = p.x - (state.ox + (state.W * state.zoom) / 2);
    const dy = p.y - (state.oy + (state.H * state.zoom) / 2);
    return {
      x: Math.floor((dx * c + dy * s) / state.zoom + state.W / 2),
      y: Math.floor((-dx * s + dy * c) / state.zoom + state.H / 2),
    };
  };

  const inBounds = (c) => c.x >= 0 && c.y >= 0 && c.x < state.W && c.y < state.H;

  function gestureState() {
    const a = [...ptrs.values()];
    const dx = a[0].x - a[1].x;
    const dy = a[0].y - a[1].y;
    return {
      d: Math.hypot(dx, dy) || 1,
      cx: (a[0].x + a[1].x) / 2,
      cy: (a[0].y + a[1].y) / 2,
      a: Math.atan2(dy, dx),
    };
  }

  stage.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#info, #pv, #tool-context, #mode-banner') || state.timer) return;

    // Desktop Space+drag or Middle-mouse drag to pan
    if (e.button === 1 || (spacePanning && e.button === 0)) {
      e.preventDefault();
      stage.setPointerCapture(e.pointerId);
      panDrag = { x: e.clientX, y: e.clientY, ox: state.ox, oy: state.oy };
      return;
    }

    // PC Right-click = Quick Eraser (without switching tools)
    if (e.button === 2 && e.pointerType === 'mouse' && !state.oPick && !state.ulEdit) {
      const c = cell(e);
      if (!inBounds(c)) return;
      stage.setPointerCapture(e.pointerId);
      ptrs.set(e.pointerId, rel(e));
      sn = state.layers[state.cur].x.getImageData(0, 0, state.W, state.H);
      last = c;
      quickErasing = true;
      drawing = true;
      erasePlot(c.x, c.y);
      render();
      return;
    }

    if (e.button === 2) return;

    // Alt+click quick eyedropper
    if (e.altKey && e.pointerType === 'mouse') {
      const c = cell(e);
      if (inBounds(c)) pick(c.x, c.y, false);
      return;
    }

    if (e.pointerType === 'mouse') {
      ptrs.clear();
    }
    try {
      stage.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }
    ptrs.set(e.pointerId, rel(e));

    if (ptrs.size === 1) {
      if (state.oPick) {
        state.oS = clampCell(cell(e));
        state.oa = { x1: state.oS.x, y1: state.oS.y, x2: state.oS.x, y2: state.oS.y };
        drawOa();
        return;
      }

      if (state.ulEdit && state.ul) {
        ulDrag = { x: e.clientX, y: e.clientY, ox: state.ul.x, oy: state.ul.y };
        return;
      }

      const c = cell(e);

      if (state.tool === 'sel') {
        if (inSr(c) || inBounds(c) || state.sr) {
          selDown(c);
        }
        return;
      }

      if (!inBounds(c) && state.tool !== 'pick') return;

      if (state.tool === 'pick') {
        if (inBounds(c)) pick(c.x, c.y, true);
        return;
      }

      if (state.tool === 'fill') {
        const before = state.recentColors[0];
        recordRecentColor(state.color);
        if (before !== state.recentColors[0]) hooks.tools();
        flood(c.x, c.y);
        render();
        hooks.push();
        return;
      }

      if (state.tool !== 'eraser' && !(state.follow && state.ul)) {
        const before = state.recentColors[0];
        recordRecentColor(state.color);
        if (before !== state.recentColors[0]) hooks.tools();
      }

      sn = state.layers[state.cur].x.getImageData(0, 0, state.W, state.H);
      st0 = c;
      last = c;
      quickErasing = false;
      drawing = true;
      if (state.tool === 'pen' || state.tool === 'eraser') {
        plot(c.x, c.y);
      } else {
        shape(c, c);
      }
      render();
    } else if (ptrs.size === 2) {
      if (state.sm) selCancel();
      if (drawing) {
        state.layers[state.cur].x.putImageData(sn, 0, 0);
        drawing = false;
        quickErasing = false;
        render();
      }
      gesture = gestureState();
    }
  });

  stage.addEventListener('pointermove', (e) => {
    if (panDrag) {
      state.ox = panDrag.ox + (e.clientX - panDrag.x);
      state.oy = panDrag.oy + (e.clientY - panDrag.y);
      layout();
      return;
    }

    if (e.pointerType === 'mouse' && !ptrs.size) {
      const c = cell(e);
      state.hoverCell = inBounds(c) ? c : null;
      if (state.tool === 'sel' && !spacePanning) {
        stage.style.cursor = inSr(c) ? 'move' : 'crosshair';
      } else {
        stage.style.cursor = '';
      }
      drawCursor();
      return;
    }

    if (!ptrs.has(e.pointerId)) return;
    ptrs.set(e.pointerId, rel(e));

    if (e.pointerType === 'mouse') {
      const c = cell(e);
      state.hoverCell = inBounds(c) ? c : null;
      drawCursor();
    }

    if (state.sm && ptrs.size === 1) {
      selMove(cell(e));
      return;
    }

    if (state.oS && ptrs.size === 1) {
      const c = clampCell(cell(e));
      state.oa = {
        x1: Math.min(state.oS.x, c.x),
        y1: Math.min(state.oS.y, c.y),
        x2: Math.max(state.oS.x, c.x),
        y2: Math.max(state.oS.y, c.y),
      };
      drawOa();
      return;
    }

    if (ulDrag && ptrs.size === 1 && state.ul) {
      const dx = e.clientX - ulDrag.x;
      const dy = e.clientY - ulDrag.y;
      state.ul.x = ulDrag.ox + (dx * Math.cos(state.rot) + dy * Math.sin(state.rot)) / state.zoom;
      state.ul.y = ulDrag.oy + (-dx * Math.sin(state.rot) + dy * Math.cos(state.rot)) / state.zoom;
      drawUl();
      return;
    }

    if (ptrs.size >= 2 && gesture) {
      const n = gestureState();
      const c = Math.cos(state.rot);
      const s = Math.sin(state.rot);
      const dx = gesture.cx - (state.ox + (state.W * state.zoom) / 2);
      const dy = gesture.cy - (state.oy + (state.H * state.zoom) / 2);
      const qx = (dx * c + dy * s) / state.zoom;
      const qy = (-dx * s + dy * c) / state.zoom;
      state.zoom = Math.min(64, Math.max(1, (state.zoom * n.d) / gesture.d));
      if (state.rotTw) {
        let da = n.a - gesture.a;
        if (da > Math.PI) da -= 2 * Math.PI;
        if (da < -Math.PI) da += 2 * Math.PI;
        state.rot += da;
      }
      const c2 = Math.cos(state.rot);
      const s2 = Math.sin(state.rot);
      state.ox = n.cx - state.zoom * (qx * c2 - qy * s2) - (state.W * state.zoom) / 2;
      state.oy = n.cy - state.zoom * (qx * s2 + qy * c2) - (state.H * state.zoom) / 2;
      gesture = n;
      layout();
      return;
    }

    if (drawing && ptrs.size === 1) {
      const c = cell(e);
      if (quickErasing) {
        line(last.x, last.y, c.x, c.y, (x, y) => {
          if (x >= 0 && y >= 0 && x < state.W && y < state.H) erasePlot(x, y);
        });
        last = c;
      } else if (state.tool === 'pen' || state.tool === 'eraser') {
        line(last.x, last.y, c.x, c.y, (x, y) => {
          if (x >= 0 && y >= 0 && x < state.W && y < state.H) plot(x, y);
        });
        last = c;
      } else {
        state.layers[state.cur].x.putImageData(sn, 0, 0);
        shape(st0, c);
      }
      render();
    }
  });

  const onPointerEnd = (e) => {
    if (panDrag) {
      panDrag = null;
      return;
    }
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);

    if (!ptrs.size) {
      if (ulDrag && activeTab() === 'ref') hooks.sheet();
      if (ulDrag) hooks.autosave();
      ulDrag = null;
      if (state.sm) selUp();
      if (state.oS) {
        state.oS = null;
        state.oPick = false;
        hooks.modeBanner();
        if (activeTab() === 'ol') hooks.sheet();
      }
    }

    if (drawing && ptrs.size === 0) {
      drawing = false;
      quickErasing = false;
      hooks.push();
    }

    if (ptrs.size < 2) gesture = null;
  };

  stage.addEventListener('pointerup', onPointerEnd);
  stage.addEventListener('pointercancel', onPointerEnd);
  stage.addEventListener('pointerleave', () => {
    state.hoverCell = null;
    drawCursor();
  });

  window.addEventListener('blur', () => {
    if (state.sm) selUp();
    if (drawing) {
      drawing = false;
      quickErasing = false;
      hooks.push();
    }
    panDrag = null;
    ulDrag = null;
    gesture = null;
    ptrs.clear();
  });

  stage.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      const p = rel(e);
      const nextZoom = Math.min(64, Math.max(1, state.zoom * (e.deltaY < 0 ? 1.15 : 0.87)));
      zoomAt(p.x, p.y, nextZoom);
    },
    { passive: false }
  );
}
