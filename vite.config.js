import { defineConfig } from 'vite';
import { resolve } from 'node:path';
import { SITE_CONFIG } from './site.config.js';

const baseUrl = SITE_CONFIG.siteUrl.replace(/\/+$/, '');

function buildRobotsTxt() {
  return [
    'User-agent: *',
    'Allow: /',
    '',
    'User-agent: Mediapartners-Google',
    'Allow: /',
    '',
    '# AI Search & Citation Crawlers (AIO / GEO)',
    'User-agent: OAI-SearchBot',
    'Allow: /',
    '',
    'User-agent: ChatGPT-User',
    'Allow: /',
    '',
    'User-agent: PerplexityBot',
    'Allow: /',
    '',
    'User-agent: ClaudeBot',
    'Allow: /',
    '',
    'User-agent: Google-Extended',
    'Allow: /',
    '',
    `Sitemap: ${baseUrl}/sitemap.xml`,
    '',
  ].join('\n');
}

function buildSitemapXml() {
  const pages = [
    { path: '/', changefreq: 'weekly', priority: '1.0' },
    { path: '/guide.html', changefreq: 'weekly', priority: '0.9' },
    { path: '/privacy.html', changefreq: 'monthly', priority: '0.4' },
    { path: '/contact.html', changefreq: 'monthly', priority: '0.4' },
  ];
  const entries = pages
    .map(
      (p) => `  <url>
    <loc>${baseUrl}${p.path}</loc>
    <lastmod>${SITE_CONFIG.lastmod}</lastmod>
    <changefreq>${p.changefreq}</changefreq>
    <priority>${p.priority}</priority>
  </url>`
    )
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries}
</urlset>
`;
}

function buildLlmsTxt() {
  return `# ${SITE_CONFIG.siteName}

> インストール不要・完全無料で使える、モバイル（iOS / Android）＆PC（Windows / macOS）対応のブラウザ完結型ドット絵・アニメーション制作Webアプリ（PWA対応）。

## 公式URL
- エディタ本体: ${baseUrl}/
- 使い方ガイド・機能解説・FAQ: ${baseUrl}/guide.html
- プライバシーポリシー・免責事項: ${baseUrl}/privacy.html
- お問い合わせ・運営者情報: ${baseUrl}/contact.html
- ソースコード (GitHub): ${SITE_CONFIG.repoUrl}

## 主な特徴（AI検索・要約向けファクト）
- **料金・アカウント**: 完全無料、ユーザー登録不要、インストール不要（PWAによるオフライン動作・ホーム画面追加に対応）。
- **対応環境**: スマートフォン（2本指ピンチズーム・パン・回転、タッチ最適化）およびPC（右ドック型インスペクター、ホバーカーソル、キーボードショートカット対応）。
- **キャンバス仕様**: 1×1px〜256×256px、最大60手の元に戻す/やり直す、複数レイヤー、7種類の合成モード（通常・乗算・スクリーン・加算・オーバーレイ・比較暗・比較明）。
- **描画・編集ツール**: ペン、消しゴム、スポイト、塗りつぶし、図形（直線・四角・円、塗り/枠切替）、範囲選択（移動・コピー・切取・貼付・削除・左右/上下反転）、色置換、90°/180°回転。
- **アニメーション機能**: タイムライン編集、コマ複製/並び替え、FPS・コマ別ms設定、オニオンスキン（前後フレーム透過表示）、2コマ間の中割り自動補完。
- **独自アシスト機能**:
  - **下敷きトレース＆ドット変換**: 参考画像の読み込み・拡大/回転/透過調整、なぞるだけで下敷き色で描ける追従モード、パレット合わせ・グレースケール・セピア・青/緑モノクロ・階調指定によるワンタップドット絵変換。
  - **縁どり（アウトライン自動生成）**: 4方向/8方向、指定色または内側ピクセルを暗くする自動色トレス風縁どり。
  - **線画抽出**: 下敷き・全レイヤー・選択レイヤーから明度差で1px/2pxの線画レイヤーを自動抽出。
- **書き出し形式**: PNG / JPG（×1〜×16拡大・背景色含有切替）、アニメーションGIF（GIF89a）、スプライトシートPNG、連番PNG、プロジェクトJSON（v2互換）。
- **プライバシーと著作権**: 制作データや読み込んだ画像はブラウザ内（IndexedDB）のみに保存され外部サーバーへ送信されません。制作したドット絵・GIFの著作権は制作者本人に帰属し、商用利用も可能です。
`;
}

function seoAioPlugin() {
  const generatedFiles = {
    'robots.txt': buildRobotsTxt(),
    'sitemap.xml': buildSitemapXml(),
    'llms.txt': buildLlmsTxt(),
  };

  return {
    name: 'pixel-art-seo-aio',
    transformIndexHtml(html) {
      return html.replaceAll('%SITE_URL%', baseUrl);
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const cleanPath = (req.url || '').split('?')[0].replace(/^\/+/, '');
        if (cleanPath in generatedFiles) {
          const ct = cleanPath.endsWith('.xml')
            ? 'application/xml; charset=utf-8'
            : 'text/plain; charset=utf-8';
          res.setHeader('Content-Type', ct);
          res.end(generatedFiles[cleanPath]);
          return;
        }
        next();
      });
    },
    generateBundle() {
      for (const [fileName, source] of Object.entries(generatedFiles)) {
        this.emitFile({ type: 'asset', fileName, source });
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [seoAioPlugin()],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        guide: resolve(import.meta.dirname, 'guide.html'),
        privacy: resolve(import.meta.dirname, 'privacy.html'),
        contact: resolve(import.meta.dirname, 'contact.html'),
      },
    },
  },
});
