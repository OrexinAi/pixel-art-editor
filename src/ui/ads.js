import { ADS_CONFIG } from '../config/ads.config.js';

let scriptPromise = null;

function isAdSenseReady() {
  return Boolean(
    ADS_CONFIG.enabled &&
      ADS_CONFIG.client &&
      /^ca-pub-\d+$/.test(ADS_CONFIG.client) &&
      navigator.onLine
  );
}

function loadAdSenseScript() {
  if (!isAdSenseReady()) return Promise.resolve(false);
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise((resolve) => {
    const existing = document.querySelector('script[data-adsense-loader="true"]');
    if (existing) {
      resolve(true);
      return;
    }
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset.adsenseLoader = 'true';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
      ADS_CONFIG.client
    )}`;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });

  return scriptPromise;
}

/**
 * 指定コンテナに AdSense スロットを安全にマウントする
 * - 無効時やオフライン時は非表示のままにし、エラーを発生させない
 */
export async function mountAdSlot(container, slotKey, options = {}) {
  if (!container) return;

  const { format = 'auto', fullWidthResponsive = true, label = 'スポンサーリンク' } = options;
  const slotId = ADS_CONFIG.slots[slotKey];

  if (ADS_CONFIG.showPreviewPlaceholder && !ADS_CONFIG.enabled) {
    container.hidden = false;
    container.innerHTML = `
      <div class="ad-label">${label} (プレビュー枠: ${slotKey})</div>
      <div class="ad-placeholder">広告ユニット待機中 — src/config/ads.config.js で有効化</div>
    `;
    return;
  }

  if (!isAdSenseReady() || !slotId) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  container.hidden = false;
  container.innerHTML = `
    <div class="ad-label">${label}</div>
    <ins class="adsbygoogle"
      style="display:block"
      data-ad-client="${ADS_CONFIG.client}"
      data-ad-slot="${slotId}"
      data-ad-format="${format}"
      data-full-width-responsive="${fullWidthResponsive ? 'true' : 'false'}"></ins>
  `;

  const loaded = await loadAdSenseScript();
  if (!loaded) {
    container.hidden = true;
    container.innerHTML = '';
    return;
  }

  try {
    (window.adsbygoogle = window.adsbygoogle || []).push({});
  } catch {
    // 広告ブロッカーや一時的エラー時もアプリ動作に影響させない
    container.hidden = true;
  }
}

export function initStaticPageAds() {
  document.querySelectorAll('[data-ad-slot-key]').forEach((el) => {
    mountAdSlot(el, el.dataset.adSlotKey, {
      format: el.dataset.adFormat || 'auto',
    });
  });
}
