import {
  $,
  BLEND_NAMES,
  BLEND_OPS,
  CANVAS_PRESETS,
  PALETTE_PRESETS,
  PREVIEW_BGS,
  activeTab,
  esc,
  h2,
  hex2rgb,
  hooks,
  isDesktop,
  recordRecentColor,
  state,
  swapColors,
} from '../state/store.js';
import { applyBg, comp, drawOa, drawUl, fit, layout, mkLayer, render, rotView } from '../engine/canvas.js';
import {
  applyColorReplace,
  applyOutline,
  convertUnderlayToLayer,
  extractLineArt,
  insertInbetween,
  rotateAllCanvas,
} from '../engine/effects.js';
import { exportGif, exportSequencePng, exportSpriteSheet } from '../engine/export.js';
import { newFrame, selectFrame } from '../engine/animation.js';
import { commitSelection, drawSr, selectionActions } from '../engine/selection.js';
import {
  deleteSlot,
  downloadProjectJson,
  loadProject,
  loadSlot,
  projectName,
  renderSlotsList,
  saveSlot,
  serializeProject,
} from '../engine/storage.js';
import { pvPlay, pvRef } from './preview.js';
import { ico } from './icons.js';
import {
  MOTION_CHARACTERS,
  MOTION_PARTS,
  MOTION_TYPES,
  PRESET_CHARACTERS,
  PRESET_PARTS,
  applyMotionPreset,
  applyPreset,
  getMotionChar,
  getMotionFramePartUrls,
  getMotionType,
  getPresetPartUrls,
} from '../data/presets.js';

const SEL_BUTTONS = [
  ['sc', 'コピー'],
  ['sx', '切取'],
  ['sp', '貼付'],
  ['sd', '削除'],
  ['sh', '左右反転'],
  ['sv', '上下反転'],
  ['su', '解除'],
]
  .map(([k, n]) => `<button data-s="${k}">${n}</button>`)
  .join('');

export function renderLayerThumbs() {
  document.querySelectorAll('#sheet canvas.th').forEach((c) => {
    if (c.width !== state.W || c.height !== state.H) {
      c.width = state.W;
      c.height = state.H;
    }
    const x = c.getContext('2d');
    x.clearRect(0, 0, state.W, state.H);
    const i = c.dataset.i;
    if (i === 'all') {
      comp(x, state.layers);
    } else {
      const idx = +i;
      const l = state.layers[idx];
      if (l) {
        x.imageSmoothingEnabled = false;
        x.drawImage(l.c, 0, 0);
        if (idx === state.cur && state.selFloat) {
          x.drawImage(state.selFloat.canvas, state.selFloat.r.x1, state.selFloat.r.y1);
        }
      }
    }
  });
}

function thumbHtml(i) {
  const k = 40 / Math.max(state.W, state.H);
  const w = Math.max(1, Math.round(state.W * k));
  const h = Math.max(1, Math.round(state.H * k));
  return `<canvas class="th" data-a="sel" data-i="${i}" width="${state.W}" height="${state.H}" style="width:${w}px;height:${h}px"></canvas>`;
}

function renderColorPanel() {
  const v = hex2rgb(state.color);
  return `
    <div class="panel-section">
      <div class="section-title">描画色 & サブ色</div>
      <div class="row">
        <input type="color" id="cp" value="${state.color}" aria-label="カラーピッカー" />
        <input type="text" id="hx" class="grow" value="${state.color}" aria-label="HEXカラー" style="font-family:var(--font-mono)" />
        <button data-a="cswap" title="サブ色(${state.subColor})と入替 (X)">${ico('swap')}入替</button>
      </div>
      <div class="row">
        ${['R', 'G', 'B']
          .map(
            (n, k) =>
              `<span class="row-label" style="min-width:14px">${n}</span><input type="number" id="c${n.toLowerCase()}" min="0" max="255" value="${v[k]}" style="width:62px">`
          )
          .join('')}
      </div>
      <div class="row">
        <span class="row-label">不透明度</span>
        <input type="range" id="al" min="0" max="1" step="0.01" value="${state.alpha}" />
        <span id="alv" class="row-val">${Math.round(state.alpha * 100)}%</span>
      </div>
      ${
        state.recentColors.length
          ? `<div class="row" style="margin-top:4px"><span class="row-label">最近の色</span><div class="quick-swatches">${state.recentColors
              .map(
                (c) =>
                  `<button type="button" class="qsw ${c.toLowerCase() === state.color.toLowerCase() ? 'on' : ''}" data-a="rcol" data-c="${c}" style="background:${c}" title="${c.toUpperCase()}"></button>`
              )
              .join('')}</div></div>`
          : ''
      }
    </div>

    <div class="panel-section">
      <div class="section-header-bar">
        <div class="section-title">パレット (${state.pal.length}色)</div>
        <div style="display:flex;gap:5px">
          <button data-a="padd" style="min-height:28px;padding:0 8px;font-size:11.5px">＋登録</button>
          <button data-a="pdel" class="${state.delMode ? 'danger-btn' : ''}" style="min-height:28px;padding:0 8px;font-size:11.5px">削除</button>
        </div>
      </div>
      <div class="chip-row" aria-label="パレットプリセット">
        ${Object.entries(PALETTE_PRESETS)
          .map(
            ([key, preset]) =>
              `<button type="button" class="preset-chip" data-a="ppre" data-k="${key}">${preset.name}</button>`
          )
          .join('')}
      </div>
      <div class="sw ${state.delMode ? 'del-mode' : ''}">
        ${state.pal
          .map(
            (c, i) =>
              `<i data-a="pal" data-i="${i}" class="${c.toLowerCase() === state.color.toLowerCase() ? 'active-sw' : ''}" style="background:${c}" title="${c}"></i>`
          )
          .join('')}
      </div>
      ${state.delMode ? '<p class="hint-text" style="color:var(--danger)">削除モード: タップした色をパレットから削除します</p>' : ''}
    </div>

    <div class="panel-section">
      <div class="section-title">色置換</div>
      <div class="row">
        <input type="color" id="rf" value="${state.rf}" aria-label="元の色" />
        <button data-a="rfc" style="font-size:11.5px">現在色</button>
        <span style="color:var(--text-muted)">→</span>
        <input type="color" id="rt" value="${state.rt}" aria-label="置換先の色" />
        <button data-a="rtc" style="font-size:11.5px">現在色</button>
      </div>
      <div class="row">
        <div class="segmented">
          <button data-a="rsc1" class="${state.rsLayer ? 'studio-on' : ''}">選択レイヤー</button>
          <button data-a="rsc2" class="${state.rsLayer ? '' : 'studio-on'}">全レイヤー</button>
        </div>
        <button data-a="rap" class="on">置換を実行</button>
      </div>
      <div id="rmsg" class="feedback-msg"></div>
    </div>
  `;
}

function renderLayersPanel() {
  const listHtml = [...state.layers]
    .map((_, i) => i)
    .reverse()
    .map((i) => {
      const l = state.layers[i];
      const active = i === state.cur;
      return `
        <div class="layer-card ${active ? 'on' : ''}">
          <div class="layer-header">
            <button class="eye-btn ${l.vis ? '' : 'hidden-layer'}" data-a="eye" data-i="${i}" title="${l.vis ? '非表示にする' : '表示する'}">
              ${ico(l.vis ? 'eye' : 'eyeOff')}
            </button>
            ${thumbHtml(i)}
            <span class="layer-name" data-a="sel" data-i="${i}">${esc(l.name)}</span>
            <span class="layer-meta" data-a="sel" data-i="${i}">${Math.round(l.op * 100)}%</span>
          </div>
          ${
            active
              ? `
            <div class="layer-controls">
              <div class="row">
                <input type="text" id="ln" class="grow" value="${esc(l.name)}" aria-label="レイヤー名" />
                <select id="bl" aria-label="合成モード">
                  ${Object.keys(BLEND_OPS)
                    .map((k) => `<option value="${k}" ${k === l.blend ? 'selected' : ''}>${BLEND_NAMES[k]}</option>`)
                    .join('')}
                </select>
              </div>
              <div class="row">
                <span class="row-label">不透明度</span>
                <input type="range" id="lo" min="0" max="1" step="0.01" value="${l.op}" />
                <span id="lov" class="row-val">${Math.round(l.op * 100)}%</span>
              </div>
              <div class="btn-grid">
                <button data-a="ladd">＋追加</button>
                <button data-a="ldup">複製</button>
                <button data-a="lup" ${state.cur >= state.layers.length - 1 ? 'disabled' : ''}>↑ 上へ</button>
                <button data-a="ldn" ${state.cur <= 0 ? 'disabled' : ''}>↓ 下へ</button>
                <button data-a="lmg" ${state.cur <= 0 ? 'disabled' : ''}>下と結合</button>
                <button data-a="ldel" ${state.layers.length <= 1 ? 'disabled' : ''}>削除</button>
                <button data-a="clr1" class="danger-btn">消去</button>
              </div>
            </div>`
              : ''
          }
        </div>
      `;
    })
    .join('');

  return `
    <div class="panel-section">
      <div class="section-header-bar">
        <div class="section-title">レイヤー (${state.layers.length}枚 · ${state.fi + 1}/${state.fr.length}コマ)</div>
        <button data-a="ladd" class="on add-layer-cta">＋ レイヤー追加</button>
      </div>
      <div class="layer-card" style="background:var(--surface)">
        <div class="layer-header" style="cursor:default">
          ${thumbHtml('all')}
          <span class="layer-name">全体合成プレビュー</span>
        </div>
      </div>
      ${listHtml}
    </div>
  `;
}

function renderAnimationPanel() {
  return `
    <div class="panel-section">
      <div class="section-title">コマ操作 (${state.fi + 1} / ${state.fr.length})</div>
      <div class="btn-grid">
        <button data-a="fdup">複製</button>
        <button data-a="fdel" ${state.fr.length <= 1 ? 'disabled' : ''}>削除</button>
        <button data-a="fml" ${state.fi <= 0 ? 'disabled' : ''}>← 移動</button>
        <button data-a="fmr" ${state.fi >= state.fr.length - 1 ? 'disabled' : ''}>移動 →</button>
      </div>
      <div class="row" style="margin-top:6px">
        <span class="row-label">FPS</span>
        <input type="number" id="fps" value="${state.fps}" min="1" max="30" />
        <span class="row-label" style="min-width:auto">このコマms</span>
        <input type="number" id="ms" value="${state.fr[state.fi].ms}" min="20" step="10" />
      </div>
    </div>

    <div class="panel-section">
      <div class="section-title">オニオンスキン</div>
      <div class="row">
        <button data-a="onion" class="${state.onion ? 'studio-on' : ''} grow">${state.onion ? 'オニオンスキン ON' : 'オニオンスキン OFF'}</button>
      </div>
      <div class="row">
        <span class="row-label">前のコマ</span>
        <input type="range" data-o="p" min="0" max="1" step="0.05" value="${state.onP}" />
        <span id="onpv" class="row-val">${Math.round(state.onP * 100)}%</span>
      </div>
      <div class="row">
        <span class="row-label">次のコマ</span>
        <input type="range" data-o="n" min="0" max="1" step="0.05" value="${state.onN}" />
        <span id="onnv" class="row-val">${Math.round(state.onN * 100)}%</span>
      </div>
    </div>

    <div class="panel-section">
      <div class="section-title">中割り補完</div>
      <div class="row">
        <input type="number" id="ipa" min="1" max="${state.fr.length}" value="${state.ipa}" style="width:58px" />
        <span>と</span>
        <input type="number" id="ipb" min="1" max="${state.fr.length}" value="${state.ipb}" style="width:58px" />
        <span class="hint-text" style="margin:0">の間に2コマ</span>
        <button data-a="ibt" class="on">挿入</button>
      </div>
      <div id="imsg" class="feedback-msg"></div>
    </div>

    <div class="panel-section">
      <div class="section-title">アニメーション書き出し</div>
      <div class="row">
        <span class="row-label">倍率</span>
        <select id="xs">
          ${[1, 2, 4, 8].map((n) => `<option value="${n}" ${n === state.expAnimScale ? 'selected' : ''}>×${n}</option>`).join('')}
        </select>
        <button data-a="gif" class="on">GIF書出</button>
        <button data-a="sht">シート</button>
        <button data-a="seq">連番PNG</button>
      </div>
    </div>
  `;
}

function renderUnderlayPanel() {
  const ul = state.ul;
  return `
    <div class="panel-section">
      <div class="section-title">下敷き（参考画像）</div>
      <div class="row">
        <input type="file" id="uf" accept="image/*" class="grow" />
      </div>
      ${
        ul
          ? `
        <div class="btn-grid">
          <button data-a="uv" class="${ul.vis ? 'studio-on' : ''}">${ul.vis ? '表示中' : '非表示'}</button>
          <button data-a="ue" class="${state.ulEdit ? 'on' : ''}">ドラッグ移動</button>
          <button data-a="udl" class="danger-btn">削除</button>
        </div>
        <div class="row" style="margin-top:6px">
          <button data-a="ufo" class="${state.follow ? 'studio-on' : ''} grow">
            追従モード（なぞると下敷きの色で描画）
          </button>
        </div>
      `
          : `<p class="hint-text">参考画像を選ぶとキャンバスの下に表示されます（通常の画像書き出しには含まれません）。</p>`
      }
    </div>

    ${
      ul
        ? `
      <div class="panel-section">
        <div class="section-title">位置・変形</div>
        <div class="row">
          <span class="row-label">不透明度</span>
          <input type="range" data-u="op" min="0" max="1" step="0.01" value="${ul.op}" />
          <input type="number" data-un="op" step="0.05" value="${+ul.op.toFixed(3)}" />
        </div>
        <div class="row">
          <span class="row-label">拡大</span>
          <input type="range" data-u="s" min="-4" max="${Math.max(1, Math.log10(ul.s) + 0.5)}" step="0.005" value="${Math.log10(ul.s)}" />
          <input type="number" data-un="s" step="0.01" value="${+ul.s.toFixed(4)}" />
        </div>
        <div class="row">
          <span class="row-label">回転</span>
          <input type="range" data-u="r" min="-180" max="180" step="1" value="${ul.r}" />
          <input type="number" data-un="r" step="1" value="${+ul.r.toFixed(1)}" />
        </div>
        <div class="row">
          <span class="row-label">X</span>
          <input type="range" data-u="x" min="${-state.W}" max="${state.W * 2}" step="0.5" value="${ul.x}" />
          <input type="number" data-un="x" step="0.5" value="${+ul.x.toFixed(2)}" />
        </div>
        <div class="row">
          <span class="row-label">Y</span>
          <input type="range" data-u="y" min="${-state.H}" max="${state.H * 2}" step="0.5" value="${ul.y}" />
          <input type="number" data-un="y" step="0.5" value="${+ul.y.toFixed(2)}" />
        </div>
      </div>

      <div class="panel-section">
        <div class="section-title">ドット絵へ自動変換</div>
        <div class="row">
          <span class="row-label">変換色</span>
          <select id="ucn" class="grow">
            ${[
              ['0', '色そのまま'],
              ['p', `パレットに合わせる (${state.upal.length}色)`],
              ['gray', 'グレースケール'],
              ['sepia', 'セピア'],
              ['blue', '青モノクロ'],
              ['green', '緑モノクロ'],
            ]
              .map(([v, n]) => `<option value="${v}" ${v === state.ucm ? 'selected' : ''}>${n}</option>`)
              .join('')}
          </select>
        </div>
        <div class="row">
          <span class="row-label">階調</span>
          <select id="ucl">
            ${[
              ['0', 'そのまま'],
              ['4', '4階調'],
              ['6', '6階調'],
              ['8', '8階調'],
              ['16', '16階調'],
              ['32', '32階調'],
            ]
              .map(([v, n]) => `<option value="${v}" ${v === state.ucl ? 'selected' : ''}>${n}</option>`)
              .join('')}
          </select>
          <button data-a="ucv" class="on grow">ドット変換してレイヤーに</button>
        </div>
        <p class="hint-text">階調は各色を指定段階数に丸めます。「パレットに合わせる」は下の変換用パレットの最近傍色を使います。</p>
        <div id="umsg" class="feedback-msg"></div>
      </div>

      <div class="panel-section">
        <div class="section-title">変換用パレット (${state.upal.length}色)</div>
        <div class="row">
          <input type="color" id="upc" value="${state.upcol}" />
          <button data-a="upa">＋追加</button>
          <button data-a="upd" class="${state.upDel ? 'danger-btn' : ''}">削除モード</button>
        </div>
        <div class="row">
          <button data-a="upm" class="grow">色パネルから取込</button>
          <button data-a="upx" class="danger-btn">全消去</button>
        </div>
        <div class="sw ${state.upDel ? 'del-mode' : ''}">
          ${state.upal.map((c, i) => `<i data-a="upp" data-i="${i}" style="background:${c}" title="${c}"></i>`).join('')}
        </div>
      </div>
    `
        : ''
    }
  `;
}

function renderOutlinePanel() {
  return `
    <div class="panel-section">
      <div class="section-title">縁どり（アウトライン生成）</div>
      <div class="row">
        <span class="row-label">対象</span>
        <div class="segmented">
          <button data-a="osc1" class="${state.olScope === 'layer' ? 'studio-on' : ''}">選択レイヤー</button>
          <button data-a="osc2" class="${state.olScope === 'all' ? 'studio-on' : ''}">イラスト全体</button>
        </div>
      </div>
      <div class="row">
        <span class="row-label">範囲</span>
        <button data-a="opk" class="${state.oPick ? 'on' : ''}">ドラッグ指定</button>
        <button data-a="oall">全体</button>
        <span class="mono-pill">${state.oa ? `${state.oa.x1},${state.oa.y1}〜${state.oa.x2},${state.oa.y2}` : 'キャンバス全体'}</span>
      </div>
      <div class="row">
        <span class="row-label">方向</span>
        <div class="segmented">
          <button data-a="on4" class="${state.olNb === 4 ? 'studio-on' : ''}">上下左右 (4)</button>
          <button data-a="on8" class="${state.olNb === 8 ? 'studio-on' : ''}">周囲 (8)</button>
        </div>
      </div>
      <div class="row">
        <span class="row-label">色</span>
        <div class="segmented">
          <button data-a="ocf" class="${!state.olAuto ? 'studio-on' : ''}">指定色</button>
          <button data-a="oca" class="${state.olAuto ? 'studio-on' : ''}">内側を暗く</button>
        </div>
      </div>
      <div class="row">
        ${
          state.olAuto
            ? `<span class="row-label">黒み</span><input type="range" id="od" min="0" max="1" step="0.05" value="${state.olDark}" /><span id="odv" class="row-val">${Math.round(state.olDark * 100)}%</span>`
            : `<input type="color" id="oc" value="${state.oc}" /><button data-a="ocu" class="grow">現在の描画色を使う</button>`
        }
      </div>
      <div class="row" style="margin-top:6px">
        <button data-a="oap" class="on grow">縁どりを実行</button>
      </div>
      <div id="omsg" class="feedback-msg"></div>
    </div>
  `;
}

function renderLineArtPanel() {
  return `
    <div class="panel-section">
      <div class="section-title">線画抽出</div>
      <div class="row">
        <span class="row-label">元画像</span>
        <div class="segmented">
          <button data-a="lsu" class="${state.lnSrc === 'ul' ? 'studio-on' : ''}">下敷き</button>
          <button data-a="lsa" class="${state.lnSrc === 'all' ? 'studio-on' : ''}">全レイヤー</button>
          <button data-a="lsl" class="${state.lnSrc === 'layer' ? 'studio-on' : ''}">選択層</button>
        </div>
      </div>
      <div class="row">
        <span class="row-label">感度</span>
        <input type="range" id="lnt" min="5" max="150" step="1" value="${state.lnT}" />
        <span id="lnv" class="row-val">${state.lnT}</span>
      </div>
      <p class="hint-text">値が小さいほど細かい線まで抽出されます</p>
      <div class="row">
        <span class="row-label">太さ</span>
        <div class="segmented">
          <button data-a="lw1" class="${state.lnW === 1 ? 'studio-on' : ''}">1px</button>
          <button data-a="lw2" class="${state.lnW === 2 ? 'studio-on' : ''}">2px</button>
        </div>
      </div>
      <div class="row">
        <span class="row-label">線の色</span>
        <div class="segmented">
          <button data-a="lcb" class="${state.lnMode === 'black' ? 'studio-on' : ''}">黒</button>
          <button data-a="lcc" class="${state.lnMode === 'draw' ? 'studio-on' : ''}">描画色</button>
          <button data-a="lcs" class="${state.lnMode === 'col' ? 'studio-on' : ''}">指定色</button>
          <button data-a="lca" class="${state.lnMode === 'auto' ? 'studio-on' : ''}">周囲色</button>
        </div>
      </div>
      ${
        state.lnMode === 'col'
          ? `<div class="row"><span class="row-label">指定色</span><input type="color" id="lnc" value="${state.lnCol}" /></div>`
          : ''
      }
      ${
        state.lnMode === 'auto'
          ? `<div class="row"><span class="row-label">黒み</span><input type="range" id="lnd" min="0" max="1" step="0.05" value="${state.lnDark}" /><span id="lnk" class="row-val">${Math.round(state.lnDark * 100)}%</span></div><p class="hint-text">周囲8方向の平均色に黒みを足した色にします</p>`
          : ''
      }
      <div class="row" style="margin-top:6px">
        <button data-a="lap" class="on grow">線画を抽出してレイヤーに</button>
      </div>
      <div id="lnm" class="feedback-msg"></div>
    </div>
  `;
}

function renderPreviewPanel() {
  return `
    <div class="panel-section">
      <div class="section-title">プレビュー小窓</div>
      <div class="row">
        <button data-a="pvv" class="${state.pvHide ? '' : 'studio-on'} grow">${state.pvHide ? '窓を表示する' : '窓を表示中'}</button>
        <button data-a="pvp" class="${state.pt ? 'on' : ''} grow">${state.pt ? '■ 停止' : '▶ 再生'}</button>
      </div>
      <div class="row">
        <span class="row-label">倍率</span>
        <button data-a="pvm">−</button>
        <span class="mono-pill" style="min-width:74px;text-align:center">${state.pvS ? '' : '自動 '}×${state.pvCur}</span>
        <button data-a="pvl">＋</button>
        <button data-a="pva" class="${state.pvS ? '' : 'studio-on'}">自動</button>
      </div>
      <div class="row">
        <button data-a="pvg" class="grow">背景: ${PREVIEW_BGS[state.pvB][1]}</button>
        <button data-a="pvr">位置・サイズ初期化</button>
      </div>
      <p class="hint-text">プレビュー小窓のバーをドラッグで移動、タップで折りたたみ、右下の「◢」でサイズ変更できます。</p>
    </div>
  `;
}

function renderSelectionPanel() {
  return `
    <div class="panel-section">
      <div class="section-title">範囲選択ツール</div>
      <div class="btn-grid">${SEL_BUTTONS}</div>
      <p class="hint-text" style="margin-top:8px">キャンバスをドラッグで範囲選択し、選択枠の内側をドラッグしてピクセルを移動できます。</p>
    </div>
  `;
}

function renderSettingsPanel() {
  const deg = Math.round((state.rot * 180) / Math.PI);
  return `
    <div class="panel-section">
      <div class="section-title">キャンバスサイズ (1〜256px)</div>
      <div class="chip-row" aria-label="定番サイズプリセット">
        ${CANVAS_PRESETS.map(
          (n) =>
            `<button type="button" class="preset-chip ${state.W === n && state.H === n ? 'on' : ''}" data-a="cpre" data-sz="${n}">${n}×${n}</button>`
        ).join('')}
      </div>
      <div class="row">
        <input type="number" id="nw" value="${state.W}" min="1" max="256" aria-label="幅" />
        <span>×</span>
        <input type="number" id="nh" value="${state.H}" min="1" max="256" aria-label="高さ" />
        <button data-a="new">新規</button>
        <button data-a="rsz" class="on">サイズ変更</button>
      </div>
    </div>

    <div class="panel-section">
      <div class="section-title">静止画書き出し設定</div>
      <div class="row">
        <span class="row-label">書出倍率</span>
        <select id="sc">
          ${[1, 2, 4, 8, 16].map((n) => `<option value="${n}" ${n === state.expScale ? 'selected' : ''}>×${n}</option>`).join('')}
        </select>
        <select id="fm">
          <option value="png" ${state.expFormat === 'png' ? 'selected' : ''}>PNG</option>
          <option value="jpeg" ${state.expFormat === 'jpeg' ? 'selected' : ''}>JPG</option>
        </select>
      </div>
      <div class="row">
        <span class="row-label">背景</span>
        <div class="segmented">
          <button data-a="bgk" class="${state.bgMode === 'check' ? 'studio-on' : ''}">市松(透明)</button>
          <button data-a="bgs" class="${state.bgMode === 'solid' ? 'studio-on' : ''}">単色</button>
        </div>
        <input type="color" id="bgc" value="${state.bgCol}" />
      </div>
      <div class="row">
        <button data-a="bge" class="${state.bgExp ? 'studio-on' : ''} grow">書き出しに背景色を含める</button>
      </div>
    </div>

    <div class="panel-section">
      <div class="section-title">表示回転 & 絵の回転</div>
      <div class="row">
        <span class="row-label">表示回転</span>
        <button data-a="vcw">↻90°</button>
        <button data-a="vccw">↺90°</button>
        <button data-a="vrs">0°に戻す</button>
      </div>
      <div class="row">
        <span class="row-label">角度</span>
        <input type="range" id="vra" min="-180" max="180" step="1" value="${deg}" />
        <input type="number" id="vrn" value="${deg}" style="width:66px" />
      </div>
      <div class="row">
        <button data-a="vtw" class="${state.rotTw ? 'studio-on' : ''} grow">2本指ひねりで表示回転</button>
      </div>
      <div class="row" style="margin-top:4px">
        <span class="row-label">絵を回転</span>
        <button data-a="rcw">↻90°</button>
        <button data-a="rccw">↺90°</button>
        <button data-a="r180">180°</button>
      </div>
    </div>

    <div class="panel-section">
      <div class="section-title">UI & メニュー濃さ (モバイル)</div>
      <div class="row">
        <span class="row-label">メニュー</span>
        <input type="range" id="mop" min="30" max="100" step="1" value="${state.mo}" />
        <span id="mov" class="row-val">${state.mo}%</span>
      </div>
    </div>

    <div class="panel-section">
      <div class="section-title">プロジェクト保存スロット</div>
      <div class="row">
        <button data-a="svs" class="on grow">プロジェクト名で保存</button>
      </div>
      <div id="slots" style="margin-top:6px"><p class="hint-text">読込中…</p></div>
    </div>

    <div class="panel-section">
      <div class="section-title">プロジェクトデータ (v2互換JSON)</div>
      <div class="row">
        <button data-a="pj" class="grow">コード出力</button>
        <button data-a="pl" class="grow">コード読込</button>
      </div>
      <div class="row">
        <button data-a="json-dl" class="grow">JSONファイル保存</button>
        <label class="grow" style="display:inline-flex">
          <input type="file" id="json-file" accept=".json,application/json" style="display:none" />
          <button type="button" data-a="json-ul" class="grow">JSONファイル読込</button>
        </label>
      </div>
      <textarea id="code" placeholder="プロジェクトコード（旧バージョン出力コードも互換読込できます）"></textarea>
    </div>

    <div class="panel-section">
      <div class="section-title">全消去</div>
      <div class="row">
        <button data-a="clr2" class="danger-btn grow">このコマを全消去</button>
        <button data-a="clr3" class="danger-btn grow">全コマを全消去</button>
      </div>
    </div>

    <div class="panel-section">
      <div class="section-title">ガイド・サイト情報</div>
      <div class="info-links-row">
        <a href="./guide.html">使い方ガイド</a>
        <a href="./privacy.html">プライバシーポリシー</a>
        <a href="./contact.html">お問い合わせ</a>
      </div>
    </div>
  `;
}

function renderMotionPresetsPanel() {
  const sz = state.presetSize;
  const charInfo = getMotionChar(state.motionCharId);
  const mInfo = getMotionType(state.motionType);
  const availParts = MOTION_PARTS.filter((p) => charInfo.parts.includes(p.key));
  const selectedCount = availParts.filter((p) => state.motionParts[p.key]).length;
  const angleIdx = Math.max(0, Math.min(4, state.motionAngleIdx));

  const frameTiles = Array.from({ length: mInfo.frames }, (_, fi) => {
    const layers = getMotionFramePartUrls(charInfo.id, mInfo.id, fi, state.motionParts, sz);
    const thumbHtml = layers.length
      ? layers.map((item) => `<img src="${item.url}" alt="${esc(item.label)}" width="${sz}" height="${sz}" />`).join('')
      : '';
    const lbl = mInfo.id === 'angle' ? charInfo.angleLabels[fi] || `${fi + 1}` : `${fi + 1}コマ`;
    if (mInfo.id === 'angle') {
      return `
        <button type="button" class="preset-frame-tile ${angleIdx === fi ? 'on' : ''}" data-a="mpre-ang" data-idx="${fi}">
          <div class="preset-frame-thumb">${thumbHtml}</div>
          <span class="preset-frame-label">${esc(lbl)}</span>
        </button>`;
    }
    return `
      <div class="preset-frame-tile">
        <div class="preset-frame-thumb">${thumbHtml}</div>
        <span class="preset-frame-label">${esc(lbl)}</span>
      </div>`;
  }).join('');

  const curAngleName = charInfo.angleLabels[angleIdx] || '正面';

  return `
    <div class="panel-section">
      <div class="section-title">女性キャラ・角度＆動きプリセット</div>
      <p class="hint-text" style="margin-top:0">各角度（5方向）や歩行・走行・跳躍（4コマ）をパーツ別レイヤーで読み込めます。</p>
      <div class="preset-grid">
        ${MOTION_CHARACTERS.map((c) => {
          const previewFi = mInfo.id === 'angle' ? c.defaultAngleIdx : 0;
          const layers = getMotionFramePartUrls(c.id, mInfo.id, previewFi, state.motionParts, sz);
          const previewHtml = layers.length
            ? `<div class="preset-thumb-stack">${layers
                .map((item) => `<img src="${item.url}" alt="${esc(c.name)} ${esc(item.label)}" width="${sz}" height="${sz}" />`)
                .join('')}</div>`
            : `<span class="preset-empty-label">パーツ未選択</span>`;
          return `
            <button type="button" class="preset-card ${charInfo.id === c.id ? 'on' : ''}" data-a="mpre-char" data-id="${c.id}">
              <div class="preset-thumb-well">${previewHtml}</div>
              <span class="preset-card-name">${esc(c.name)}</span>
            </button>`;
        }).join('')}
      </div>
    </div>

    <div class="panel-section">
      <div class="section-title">モーション / 角度</div>
      <div class="segmented">
        ${MOTION_TYPES.map(
          (m) =>
            `<button type="button" data-a="mpre-type" data-mt="${m.id}" class="${mInfo.id === m.id ? 'studio-on' : ''}">${esc(m.label)}</button>`
        ).join('')}
      </div>
      <div class="preset-frame-strip cols-${mInfo.frames}">
        ${frameTiles}
      </div>
    </div>

    <div class="panel-section">
      <div class="row" style="margin-bottom:6px">
        <span class="row-label">サイズ</span>
        <div class="segmented">
          <button type="button" data-a="pre-sz" data-sz="32" class="${sz === 32 ? 'studio-on' : ''}">32×32</button>
          <button type="button" data-a="pre-sz" data-sz="64" class="${sz === 64 ? 'studio-on' : ''}">64×64</button>
        </div>
      </div>
      <div class="section-header-bar">
        <div class="section-title">読み込むパーツ (${selectedCount}/${availParts.length})</div>
        <div style="display:flex;gap:4px">
          <button type="button" data-a="mpre-all" style="min-height:26px;padding:0 8px;font-size:11px">全選択</button>
          <button type="button" data-a="mpre-base" style="min-height:26px;padding:0 8px;font-size:11px">素体のみ</button>
        </div>
      </div>
      <div class="chip-row">
        ${availParts
          .map(
            (p) =>
              `<button type="button" class="preset-chip ${state.motionParts[p.key] ? 'on' : ''}" data-a="mpre-part" data-part="${p.key}">${state.motionParts[p.key] ? '✓ ' : ''}${p.label}</button>`
          )
          .join('')}
      </div>
      ${
        mInfo.id === 'angle'
          ? `
        <div class="row" style="margin-top:8px">
          <button type="button" data-a="mpre-new-one" class="on grow" ${selectedCount ? '' : 'disabled'}>「${esc(curAngleName)}」を新規 ${sz}×${sz} で開く</button>
        </div>
        <div class="row">
          <button type="button" data-a="mpre-add-one" class="grow" ${selectedCount ? '' : 'disabled'}>今のキャンバスにレイヤー追加</button>
        </div>
        <div class="row">
          <button type="button" data-a="mpre-new-all" class="grow" ${selectedCount ? '' : 'disabled'}>全5角度を新規5コマで開く (${sz}×${sz})</button>
        </div>`
          : `
        <div class="row" style="margin-top:8px">
          <button type="button" data-a="mpre-new-all" class="on grow" ${selectedCount ? '' : 'disabled'}>「${esc(mInfo.label)}」を新規 ${sz}×${sz} で開く（${mInfo.frames}コマ）</button>
        </div>
        <div class="row">
          <button type="button" data-a="mpre-add-all" class="grow" ${selectedCount ? '' : 'disabled'}>今のキャンバスに${mInfo.frames}コマ追加 (${sz}×${sz})</button>
        </div>`
      }
      <p class="hint-text">各コマごとに選択したパーツが別レイヤーで読み込まれるため、アニメ再生しながら服や髪だけ差し替え編集できます。</p>
    </div>
  `;
}

function renderPresetsPanel() {
  const modeSwitcher = `
    <div class="panel-section" style="padding-bottom:8px">
      <div class="segmented">
        <button type="button" data-a="pre-mode" data-mode="standing" class="${state.presetMode === 'standing' ? 'studio-on' : ''}">基本立ち絵</button>
        <button type="button" data-a="pre-mode" data-mode="motion" class="${state.presetMode === 'motion' ? 'studio-on' : ''}">角度・モーション</button>
      </div>
    </div>
  `;

  if (state.presetMode === 'motion') {
    return modeSwitcher + renderMotionPresetsPanel();
  }

  const selectedCount = PRESET_PARTS.filter((p) => state.presetParts[p.key]).length;
  const sz = state.presetSize;
  return (
    modeSwitcher +
    `
    <div class="panel-section">
      <div class="section-title">プリセットイラスト（32×32 / 64×64）</div>
      <p class="hint-text" style="margin-top:0">男女×2頭身/6頭身の4種をベースに、チェックしたパーツだけをプレビュー＆レイヤー分けで読み込めます。</p>
      <div class="preset-grid">
        ${PRESET_CHARACTERS.map((c) => {
          const layers = getPresetPartUrls(c.id, state.presetParts, sz);
          const previewHtml = layers.length
            ? `<div class="preset-thumb-stack">${layers
                .map((item) => `<img src="${item.url}" alt="${esc(c.name)} ${esc(item.label)}" width="${sz}" height="${sz}" />`)
                .join('')}</div>`
            : `<span class="preset-empty-label">パーツ未選択</span>`;
          return `
          <button type="button" class="preset-card ${state.presetId === c.id ? 'on' : ''}" data-a="pre-char" data-id="${c.id}">
            <div class="preset-thumb-well">
              ${previewHtml}
            </div>
            <span class="preset-card-name">${esc(c.name)}</span>
          </button>`;
        }).join('')}
      </div>
    </div>

    <div class="panel-section">
      <div class="row" style="margin-bottom:6px">
        <span class="row-label">サイズ</span>
        <div class="segmented">
          <button type="button" data-a="pre-sz" data-sz="32" class="${sz === 32 ? 'studio-on' : ''}">32×32</button>
          <button type="button" data-a="pre-sz" data-sz="64" class="${sz === 64 ? 'studio-on' : ''}">64×64</button>
        </div>
      </div>
      <div class="section-header-bar">
        <div class="section-title">読み込むパーツ (${selectedCount}/5)</div>
        <div style="display:flex;gap:4px">
          <button type="button" data-a="pre-all" style="min-height:26px;padding:0 8px;font-size:11px">全選択</button>
          <button type="button" data-a="pre-base" style="min-height:26px;padding:0 8px;font-size:11px">素体のみ</button>
        </div>
      </div>
      <div class="chip-row">
        ${PRESET_PARTS.map(
          (p) =>
            `<button type="button" class="preset-chip ${state.presetParts[p.key] ? 'on' : ''}" data-a="pre-part" data-part="${p.key}">${state.presetParts[p.key] ? '✓ ' : ''}${p.label}</button>`
        ).join('')}
      </div>
      <div class="row" style="margin-top:8px">
        <button type="button" data-a="pre-new" class="on grow" ${selectedCount ? '' : 'disabled'}>新規 ${sz}×${sz} で開く</button>
      </div>
      <div class="row">
        <button type="button" data-a="pre-add" class="grow" ${selectedCount ? '' : 'disabled'}>今のキャンバスにレイヤー追加 (${sz}×${sz})</button>
      </div>
      <p class="hint-text">読み込み後は「レイヤー」タブから身体・四肢・顔・服・髪を個別に編集・色置換・表示切替できます。</p>
    </div>
  `
  );
}

export function positionMobileSheet() {
  const sw = $('#sw');
  if (!sw) return;
  if (isDesktop()) {
    sw.style.bottom = '';
    return;
  }
  const tabs = $('#tabs');
  const tl = $('.timeline-footer') || $('#tl');
  const tools = $('.tool-dock');
  const topEdge = tools ? tools.getBoundingClientRect().top : tabs ? tabs.getBoundingClientRect().top : tl.getBoundingClientRect().top;
  sw.style.bottom = Math.max(0, window.innerHeight - topEdge) + 'px';
}

export function renderSheet() {
  const s = $('#sheet');
  const sw = $('#sw');
  const t = activeTab();

  document.querySelectorAll('#tabs button').forEach((b) => {
    b.classList.toggle('on', b.dataset.t === t);
  });

  const isOpen = isDesktop() ? true : Boolean(t);
  s.classList.toggle('open', isOpen);
  sw.classList.toggle('open', isOpen);
  positionMobileSheet();

  if (!t) return;

  if (t === 'col') s.innerHTML = renderColorPanel();
  else if (t === 'lay') s.innerHTML = renderLayersPanel();
  else if (t === 'pre') s.innerHTML = renderPresetsPanel();
  else if (t === 'anm') s.innerHTML = renderAnimationPanel();
  else if (t === 'ref') s.innerHTML = renderUnderlayPanel();
  else if (t === 'ol') s.innerHTML = renderOutlinePanel();
  else if (t === 'ln') s.innerHTML = renderLineArtPanel();
  else if (t === 'pv') s.innerHTML = renderPreviewPanel();
  else if (t === 'sel') s.innerHTML = renderSelectionPanel();
  else s.innerHTML = renderSettingsPanel();

  if (t === 'set') setTimeout(renderSlotsList, 0);
  if (t === 'lay') setTimeout(renderLayerThumbs, 0);
}

export function openTab(t) {
  if (isDesktop()) {
    if (state.inspectorCollapsed) {
      state.inspectorCollapsed = false;
      $('#inspector')?.classList.remove('collapsed');
      $('#inspector-toggle')?.classList.add('on');
      setTimeout(fit, 220);
    }
    state.tab = t;
    state.desktopTab = t;
  } else {
    state.tab = state.tab === t ? null : t;
  }

  if (state.tab === 'sel') {
    state.tool = 'sel';
  } else if (state.tool === 'sel' && !isDesktop()) {
    state.tool = 'pen';
  }
  hooks.tools();
  drawSr();
  renderSheet();
}

function syncRgbInputs() {
  const v = hex2rgb(state.color);
  ['cr', 'cg', 'cb'].forEach((id, k) => {
    const el = $('#' + id);
    if (el) el.value = v[k];
  });
}

function flashBtn(b, text) {
  const orig = b.innerHTML;
  b.textContent = text;
  setTimeout(() => {
    b.innerHTML = orig;
  }, 1200);
}

export function bindSheetEvents() {
  const S = $('#sheet');

  const panelActions = {
    // Animation
    fdup() {
      state.fr.splice(state.fi + 1, 0, newFrame(true));
      selectFrame(state.fi + 1);
      hooks.push();
      renderSheet();
    },
    fdel() {
      if (state.fr.length > 1) {
        state.fr.splice(state.fi, 1);
        selectFrame(Math.min(state.fi, state.fr.length - 1));
        hooks.push();
        renderSheet();
      }
    },
    fml() {
      if (state.fi > 0) {
        [state.fr[state.fi], state.fr[state.fi - 1]] = [state.fr[state.fi - 1], state.fr[state.fi]];
        selectFrame(state.fi - 1);
        hooks.push();
      }
    },
    fmr() {
      if (state.fi < state.fr.length - 1) {
        [state.fr[state.fi], state.fr[state.fi + 1]] = [state.fr[state.fi + 1], state.fr[state.fi]];
        selectFrame(state.fi + 1);
        hooks.push();
      }
    },
    onion() {
      state.onion = !state.onion;
      render();
      hooks.tl();
      renderSheet();
    },
    gif: exportGif,
    sht: exportSpriteSheet,
    seq: exportSequencePng,
    ibt: () => insertInbetween(selectFrame),

    // Underlay
    uv() {
      state.ul.vis = !state.ul.vis;
      drawUl();
      renderSheet();
    },
    ue() {
      state.ulEdit = !state.ulEdit;
      hooks.modeBanner();
      renderSheet();
    },
    udl() {
      state.ul = null;
      state.ulc = null;
      state.ulEdit = false;
      drawUl();
      hooks.modeBanner();
      hooks.autosave();
      renderSheet();
    },
    ufo() {
      state.follow = !state.follow;
      hooks.tools();
      hooks.modeBanner();
      renderSheet();
    },
    ucv: convertUnderlayToLayer,
    upa() {
      if (!state.upal.includes(state.upcol)) state.upal.push(state.upcol);
      renderSheet();
      hooks.autosave();
    },
    upd() {
      state.upDel = !state.upDel;
      renderSheet();
    },
    upm() {
      state.upal = [...state.pal];
      renderSheet();
      hooks.autosave();
      hooks.toast('色パネルからパレットを取り込みました');
    },
    upx() {
      state.upal = [];
      renderSheet();
      hooks.autosave();
    },

    // Outline
    osc1() {
      state.olScope = 'layer';
      renderSheet();
    },
    osc2() {
      state.olScope = 'all';
      renderSheet();
    },
    opk() {
      state.oPick = !state.oPick;
      hooks.modeBanner();
      renderSheet();
    },
    oall() {
      state.oa = null;
      drawOa();
      renderSheet();
    },
    on4() {
      state.olNb = 4;
      renderSheet();
    },
    on8() {
      state.olNb = 8;
      renderSheet();
    },
    ocf() {
      state.olAuto = false;
      renderSheet();
    },
    oca() {
      state.olAuto = true;
      renderSheet();
    },
    ocu() {
      state.oc = state.color;
      renderSheet();
    },
    oap: applyOutline,

    // Color Replace
    rfc() {
      state.rf = state.color;
      renderSheet();
    },
    rtc() {
      state.rt = state.color;
      renderSheet();
    },
    rsc1() {
      state.rsLayer = true;
      renderSheet();
    },
    rsc2() {
      state.rsLayer = false;
      renderSheet();
    },
    rap: applyColorReplace,

    // Background
    bgk() {
      state.bgMode = 'check';
      applyBg();
      renderSheet();
      hooks.autosave();
    },
    bgs() {
      state.bgMode = 'solid';
      applyBg();
      renderSheet();
      hooks.autosave();
    },
    bge() {
      state.bgExp = !state.bgExp;
      renderSheet();
      hooks.autosave();
    },

    // Preview window
    pvv() {
      state.pvHide = !state.pvHide;
      $('#pv').style.display = state.pvHide ? 'none' : '';
      const btn = $('#pv-toggle');
      if (btn) btn.classList.toggle('on', !state.pvHide);
      renderSheet();
    },
    pvp() {
      pvPlay();
      renderSheet();
    },
    pvm() {
      state.pvS = Math.max(1, (state.pvS || state.pvCur) - 1);
      pvRef();
      renderSheet();
    },
    pvl() {
      state.pvS = Math.min(16, (state.pvS || state.pvCur) + 1);
      pvRef();
      renderSheet();
    },
    pva() {
      state.pvS = 0;
      pvRef();
      renderSheet();
    },
    pvg() {
      state.pvB = (state.pvB + 1) % PREVIEW_BGS.length;
      pvRef();
      renderSheet();
    },
    pvr() {
      const pv = $('#pv');
      state.pvWd = 0;
      state.pvHt = 0;
      pv.style.left = '';
      pv.style.top = '';
      pv.style.right = '10px';
      pv.style.bottom = '10px';
      pv.classList.remove('min');
      pvRef();
      renderSheet();
    },

    // Canvas & View rotation
    rcw: () => rotateAllCanvas('cw'),
    rccw: () => rotateAllCanvas('ccw'),
    r180: () => rotateAllCanvas('180'),
    vcw() {
      rotView(Math.PI / 2);
      renderSheet();
    },
    vccw() {
      rotView(-Math.PI / 2);
      renderSheet();
    },
    vrs() {
      state.rot = 0;
      fit();
      renderSheet();
    },
    vtw() {
      state.rotTw = !state.rotTw;
      renderSheet();
    },

    // Line art
    lsu() {
      state.lnSrc = 'ul';
      renderSheet();
    },
    lsa() {
      state.lnSrc = 'all';
      renderSheet();
    },
    lsl() {
      state.lnSrc = 'layer';
      renderSheet();
    },
    lw1() {
      state.lnW = 1;
      renderSheet();
    },
    lw2() {
      state.lnW = 2;
      renderSheet();
    },
    lcb() {
      state.lnMode = 'black';
      renderSheet();
    },
    lcc() {
      state.lnMode = 'draw';
      renderSheet();
    },
    lcs() {
      state.lnMode = 'col';
      renderSheet();
    },
    lca() {
      state.lnMode = 'auto';
      renderSheet();
    },
    lap: extractLineArt,

    // Save slots & JSON
    async svs() {
      try {
        await saveSlot(projectName());
        renderSlotsList();
        hooks.toast(`「${projectName()}」を保存しました`);
      } catch {
        const m = $('#slots');
        if (m) m.textContent = '保存できません';
      }
    },
    'json-dl': downloadProjectJson,
    'json-ul'() {
      $('#json-file')?.click();
    },
  };

  // Input events (live sliders, color pickers, RGB, text)
  S.addEventListener('input', (e) => {
    const t = e.target;
    const l = state.layers[state.cur];

    if (t.id === 'cp' || t.id === 'hx') {
      if (/^#[0-9a-f]{6}$/i.test(t.value)) {
        state.color = t.value.toLowerCase();
        hooks.tools();
        if (t.id === 'cp') {
          const hx = $('#hx');
          if (hx) hx.value = state.color;
        } else {
          const cp = $('#cp');
          if (cp) cp.value = state.color;
        }
        syncRgbInputs();
      }
    } else if (t.id === 'cr' || t.id === 'cg' || t.id === 'cb') {
      const v = ['cr', 'cg', 'cb'].map((id) => Math.max(0, Math.min(255, +$('#' + id).value || 0)));
      state.color = '#' + v.map(h2).join('');
      hooks.tools();
      const cp = $('#cp');
      const hx = $('#hx');
      if (cp) cp.value = state.color;
      if (hx) hx.value = state.color;
    } else if (t.id === 'al') {
      state.alpha = +t.value;
      const v = $('#alv');
      if (v) v.textContent = Math.round(state.alpha * 100) + '%';
    } else if (t.id === 'ln' && l) {
      l.name = t.value;
    } else if (t.id === 'lo' && l) {
      l.op = +t.value;
      const v = $('#lov');
      if (v) v.textContent = Math.round(l.op * 100) + '%';
      render();
    } else if (t.id === 'rf') {
      state.rf = t.value;
    } else if (t.id === 'rt') {
      state.rt = t.value;
    } else if (t.id === 'oc') {
      state.oc = t.value;
    } else if (t.id === 'od') {
      state.olDark = +t.value;
      const v = $('#odv');
      if (v) v.textContent = Math.round(state.olDark * 100) + '%';
    } else if (t.id === 'bgc') {
      state.bgCol = t.value;
      state.bgMode = 'solid';
      applyBg();
    } else if (t.id === 'lnt') {
      state.lnT = +t.value;
      const v = $('#lnv');
      if (v) v.textContent = state.lnT;
    } else if (t.id === 'lnc') {
      state.lnCol = t.value;
    } else if (t.id === 'lnd') {
      state.lnDark = +t.value;
      const k = $('#lnk');
      if (k) k.textContent = Math.round(state.lnDark * 100) + '%';
    } else if (t.id === 'vra') {
      state.rot = (+t.value * Math.PI) / 180;
      layout();
      const n = $('#vrn');
      if (n) n.value = t.value;
    } else if (t.id === 'mop') {
      state.mo = +t.value;
      document.documentElement.style.setProperty('--mo', state.mo + '%');
      const v = $('#mov');
      if (v) v.textContent = state.mo + '%';
      try {
        localStorage.setItem('dotmo', state.mo);
      } catch {
        // ignore
      }
    } else if (t.id === 'upc') {
      state.upcol = t.value;
    } else if (t.dataset.o) {
      if (t.dataset.o === 'p') {
        state.onP = +t.value;
        const v = $('#onpv');
        if (v) v.textContent = Math.round(state.onP * 100) + '%';
      } else {
        state.onN = +t.value;
        const v = $('#onnv');
        if (v) v.textContent = Math.round(state.onN * 100) + '%';
      }
      render();
    } else if (t.dataset.u && state.ul) {
      const k = t.dataset.u;
      state.ul[k] = k === 's' ? Math.pow(10, +t.value) : +t.value;
      drawUl();
      const n = S.querySelector(`[data-un="${k}"]`);
      if (n) n.value = k === 's' ? +state.ul.s.toFixed(4) : +state.ul[k].toFixed(3);
    }
  });

  // Change events
  S.addEventListener('change', async (e) => {
    const t = e.target;
    if (t.id === 'bl') {
      state.layers[state.cur].blend = t.value;
      render();
      hooks.push();
    } else if (t.id === 'lo' || t.id === 'ln') {
      hooks.push();
      if (t.id === 'ln') renderSheet();
    } else if (t.id === 'fps') {
      state.fps = Math.min(30, Math.max(1, +t.value || 8));
      state.fr.forEach((f) => {
        f.ms = Math.round(1000 / state.fps);
      });
      hooks.tl();
      hooks.push();
      renderSheet();
    } else if (t.id === 'ms') {
      state.fr[state.fi].ms = Math.max(20, +t.value || 125);
      hooks.push();
    } else if (t.id === 'ipa') {
      state.ipa = +t.value;
    } else if (t.id === 'ipb') {
      state.ipb = +t.value;
    } else if (t.id === 'sc') {
      state.expScale = +t.value;
    } else if (t.id === 'fm') {
      state.expFormat = t.value;
    } else if (t.id === 'xs') {
      state.expAnimScale = +t.value;
    } else if (t.id === 'ucn') {
      state.ucm = t.value;
    } else if (t.id === 'ucl') {
      state.ucl = t.value;
    } else if (t.id === 'bgc') {
      renderSheet();
      hooks.autosave();
    } else if (t.id === 'vrn') {
      const v = parseFloat(t.value);
      if (isNaN(v)) return;
      state.rot = ((((v % 360) + 360) % 360) * Math.PI) / 180;
      if (state.rot > Math.PI) state.rot -= 2 * Math.PI;
      layout();
      renderSheet();
    } else if (t.dataset.u) {
      hooks.autosave();
    } else if (t.dataset.un && state.ul) {
      const k = t.dataset.un;
      let v = parseFloat(t.value);
      if (isNaN(v)) return;
      if (k === 's') v = Math.max(0.0001, v);
      if (k === 'op') v = Math.min(1, Math.max(0, v));
      state.ul[k] = v;
      drawUl();
      hooks.autosave();
      renderSheet();
    } else if (t.id === 'uf' && t.files[0]) {
      const reader = new FileReader();
      reader.onload = () => {
        const im = new Image();
        im.onload = () => {
          state.ul = {
            src: reader.result,
            img: im,
            x: state.W / 2,
            y: state.H / 2,
            s: Math.min(state.W / im.width, state.H / im.height),
            r: 0,
            op: 0.5,
            vis: true,
          };
          state.ulc = null;
          drawUl();
          hooks.autosave();
          renderSheet();
        };
        im.src = reader.result;
      };
      reader.readAsDataURL(t.files[0]);
    } else if (t.id === 'json-file' && t.files[0]) {
      try {
        const text = await t.files[0].text();
        await loadProject(JSON.parse(text));
        hooks.toast('プロジェクトJSONを読み込みました');
      } catch {
        hooks.toast('JSONファイルの形式エラーです');
      }
      t.value = '';
    }
  });

  // Click events
  S.addEventListener('click', async (e) => {
    const sb = e.target.closest('[data-s]');
    if (sb) {
      selectionActions[sb.dataset.s]?.();
      drawSr();
      return;
    }

    const slotBtn = e.target.closest('[data-n]');
    if (slotBtn) {
      const n = slotBtn.dataset.n;
      try {
        if (slotBtn.dataset.a === 'slo') {
          const o = await loadSlot(n);
          if (o) {
            await loadProject(o.data);
            hooks.toast(`「${n}」を読み込みました`);
          }
        } else if (slotBtn.dataset.ok) {
          await deleteSlot(n);
          renderSlotsList();
          hooks.toast(`「${n}」を削除しました`);
        } else {
          slotBtn.dataset.ok = '1';
          slotBtn.textContent = '本当に削除';
          setTimeout(() => {
            if (slotBtn.dataset.ok) {
              delete slotBtn.dataset.ok;
              slotBtn.textContent = '削除';
            }
          }, 2500);
        }
      } catch {
        // ignore
      }
      return;
    }

    const clrBtn = e.target.closest('[data-a^="clr"]');
    if (clrBtn) {
      if (!clrBtn.dataset.ok) {
        clrBtn.dataset.ok = '1';
        clrBtn.dataset.t0 = clrBtn.textContent;
        clrBtn.textContent = 'もう一度タップ';
        setTimeout(() => {
          if (clrBtn.dataset.ok) {
            delete clrBtn.dataset.ok;
            clrBtn.textContent = clrBtn.dataset.t0;
          }
        }, 2500);
        return;
      }
      const a = clrBtn.dataset.a;
      if (a === 'clr1') state.layers[state.cur].x.clearRect(0, 0, state.W, state.H);
      else if (a === 'clr2') state.layers.forEach((l) => l.x.clearRect(0, 0, state.W, state.H));
      else state.fr.forEach((f) => f.layers.forEach((l) => l.x.clearRect(0, 0, state.W, state.H)));
      render();
      hooks.push();
      renderSheet();
      hooks.toast('消去しました');
      return;
    }

    const uppBtn = e.target.closest('[data-a="upp"]');
    if (uppBtn) {
      const i = +uppBtn.dataset.i;
      if (state.upDel) state.upal.splice(i, 1);
      else state.upcol = state.upal[i];
      renderSheet();
      hooks.autosave();
      return;
    }

    const b = e.target.closest('[data-a]');
    if (!b) return;
    const a = b.dataset.a;
    const i = +b.dataset.i;
    const l = state.layers[state.cur];

    if (a === 'pre-mode') {
      state.presetMode = b.dataset.mode === 'motion' ? 'motion' : 'standing';
      renderSheet();
      return;
    }
    if (a === 'pre-char') {
      state.presetId = b.dataset.id;
      renderSheet();
      return;
    }
    if (a === 'pre-part') {
      const pk = b.dataset.part;
      state.presetParts[pk] = !state.presetParts[pk];
      renderSheet();
      return;
    }
    if (a === 'pre-all') {
      PRESET_PARTS.forEach((p) => {
        state.presetParts[p.key] = true;
      });
      renderSheet();
      return;
    }
    if (a === 'pre-base') {
      PRESET_PARTS.forEach((p) => {
        state.presetParts[p.key] = p.key === 'body' || p.key === 'limbs';
      });
      renderSheet();
      return;
    }
    if (a === 'pre-sz') {
      state.presetSize = +b.dataset.sz === 32 ? 32 : 64;
      renderSheet();
      return;
    }
    if (a === 'pre-new') {
      await applyPreset(state.presetId, state.presetParts, 'new', state.presetSize);
      return;
    }
    if (a === 'pre-add') {
      await applyPreset(state.presetId, state.presetParts, 'append', state.presetSize);
      return;
    }
    if (a === 'mpre-char') {
      state.motionCharId = b.dataset.id;
      const c = getMotionChar(state.motionCharId);
      state.motionAngleIdx = c.defaultAngleIdx;
      renderSheet();
      return;
    }
    if (a === 'mpre-type') {
      state.motionType = b.dataset.mt;
      renderSheet();
      return;
    }
    if (a === 'mpre-ang') {
      state.motionAngleIdx = +b.dataset.idx || 0;
      renderSheet();
      return;
    }
    if (a === 'mpre-part') {
      const pk = b.dataset.part;
      state.motionParts[pk] = !state.motionParts[pk];
      renderSheet();
      return;
    }
    if (a === 'mpre-all') {
      MOTION_PARTS.forEach((p) => {
        state.motionParts[p.key] = true;
      });
      renderSheet();
      return;
    }
    if (a === 'mpre-base') {
      MOTION_PARTS.forEach((p) => {
        state.motionParts[p.key] = p.key === 'body';
      });
      renderSheet();
      return;
    }
    if (a === 'mpre-new-one') {
      await applyMotionPreset(
        state.motionCharId,
        state.motionType,
        state.motionParts,
        'new',
        state.presetSize,
        state.motionAngleIdx
      );
      return;
    }
    if (a === 'mpre-add-one') {
      await applyMotionPreset(
        state.motionCharId,
        state.motionType,
        state.motionParts,
        'append',
        state.presetSize,
        state.motionAngleIdx
      );
      return;
    }
    if (a === 'mpre-new-all') {
      await applyMotionPreset(
        state.motionCharId,
        state.motionType,
        state.motionParts,
        'new',
        state.presetSize,
        null
      );
      return;
    }
    if (a === 'mpre-add-all') {
      await applyMotionPreset(
        state.motionCharId,
        state.motionType,
        state.motionParts,
        'append',
        state.presetSize,
        null
      );
      return;
    }
    if (a === 'cswap') {
      swapColors();
      hooks.tools();
      renderSheet();
      return;
    }
    if (a === 'rcol') {
      state.color = b.dataset.c;
      recordRecentColor(state.color);
      hooks.tools();
      renderSheet();
      return;
    }
    if (a === 'ppre') {
      const preset = PALETTE_PRESETS[b.dataset.k];
      if (preset) {
        state.pal = [...preset.colors];
        hooks.autosave();
        renderSheet();
        hooks.toast(`パレット「${preset.name}」を適用しました`);
      }
      return;
    }
    if (a === 'cpre') {
      const sz = +b.dataset.sz;
      const nw = $('#nw');
      const nh = $('#nh');
      if (nw) nw.value = sz;
      if (nh) nh.value = sz;
      hooks.toast(`サイズ ${sz}×${sz} を入力しました（「新規」または「サイズ変更」で適用）`);
      return;
    }
    if (a === 'pal') {
      if (state.delMode) state.pal.splice(i, 1);
      else {
        state.color = state.pal[i];
        recordRecentColor(state.color);
        hooks.tools();
      }
      renderSheet();
      hooks.autosave();
      return;
    }
    if (a === 'padd') {
      if (!state.pal.includes(state.color)) state.pal.push(state.color);
      renderSheet();
      hooks.autosave();
      return;
    }
    if (a === 'pdel') {
      state.delMode = !state.delMode;
      renderSheet();
      return;
    }
    if (a in panelActions) {
      panelActions[a]();
      return;
    }
    if (a === 'eye') {
      state.layers[i].vis = !state.layers[i].vis;
      render();
      hooks.push();
      renderSheet();
      return;
    }
    if (a === 'sel') {
      if (!Number.isNaN(i)) {
        commitSelection();
        state.cur = i;
        renderSheet();
      }
      return;
    }

    // Layer manipulation
    if (a === 'ladd') {
      commitSelection();
      state.layers.splice(state.cur + 1, 0, mkLayer('レイヤー' + (state.layers.length + 1)));
      state.cur++;
    } else if (a === 'ldup') {
      commitSelection();
      const n = mkLayer(l.name + 'コピー');
      n.op = l.op;
      n.blend = l.blend;
      n.x.drawImage(l.c, 0, 0);
      state.layers.splice(state.cur + 1, 0, n);
      state.cur++;
    } else if (a === 'lup' && state.cur < state.layers.length - 1) {
      commitSelection();
      [state.layers[state.cur], state.layers[state.cur + 1]] = [
        state.layers[state.cur + 1],
        state.layers[state.cur],
      ];
      state.cur++;
    } else if (a === 'ldn' && state.cur > 0) {
      commitSelection();
      [state.layers[state.cur], state.layers[state.cur - 1]] = [
        state.layers[state.cur - 1],
        state.layers[state.cur],
      ];
      state.cur--;
    } else if (a === 'lmg' && state.cur > 0) {
      commitSelection();
      const d = state.layers[state.cur - 1];
      d.x.globalAlpha = l.op;
      d.x.globalCompositeOperation = BLEND_OPS[l.blend] || 'source-over';
      d.x.drawImage(l.c, 0, 0);
      d.x.globalAlpha = 1;
      d.x.globalCompositeOperation = 'source-over';
      state.layers.splice(state.cur, 1);
      state.cur--;
    } else if (a === 'ldel' && state.layers.length > 1) {
      commitSelection();
      state.layers.splice(state.cur, 1);
      state.cur = Math.min(state.cur, state.layers.length - 1);
    } else if (a === 'new' || a === 'rsz') {
      commitSelection();
      const w = Math.min(256, Math.max(1, +$('#nw').value || 32));
      const h = Math.min(256, Math.max(1, +$('#nh').value || 32));
      const olds = state.fr;
      hooks.stop();
      state.W = w;
      state.H = h;
      if (a === 'new') {
        state.layers = [mkLayer('レイヤー1')];
        state.fr = [{ ms: 125, layers: state.layers }];
        state.fi = 0;
        state.cur = 0;
        state.ul = null;
        state.ulc = null;
        state.hist = [];
        state.hi = -1;
      } else {
        state.fr = olds.map((f) => ({
          ms: f.ms,
          layers: f.layers.map((o) => {
            const n = mkLayer(o.name);
            n.vis = o.vis;
            n.op = o.op;
            n.blend = o.blend;
            n.x.drawImage(o.c, 0, 0);
            return n;
          }),
        }));
        state.layers = state.fr[state.fi].layers;
      }
      render();
      fit();
      hooks.tl();
      hooks.push();
      renderSheet();
      hooks.toast(a === 'new' ? `${w}×${h}で新規作成しました` : `${w}×${h}にサイズ変更しました`);
      return;
    } else if (a === 'pj') {
      const code = $('#code');
      if (code) {
        code.value = JSON.stringify(serializeProject());
        code.select();
        try {
          await navigator.clipboard.writeText(code.value);
          hooks.toast('プロジェクトコードをコピーしました');
        } catch {
          hooks.toast('プロジェクトコードを出力しました');
        }
      }
      return;
    } else if (a === 'pl') {
      try {
        await loadProject(JSON.parse($('#code').value));
        flashBtn(b, '読込完了');
        hooks.toast('プロジェクトを読み込みました');
      } catch {
        flashBtn(b, '形式エラー');
        hooks.toast('プロジェクトコードの形式エラーです');
      }
      return;
    } else {
      return;
    }

    render();
    hooks.push();
    renderSheet();
  });
}
