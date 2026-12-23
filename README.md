# ドット絵エディタ — Pixel Art Studio

モバイルの片手・タッチ操作にも、PCのショートカット＆ドック環境にも対応した、モダンなブラウザ完結型ドット絵・アニメーション制作Webアプリです。

**Live App (GitHub Pages):** https://orexinai.github.io/pixel-art-editor/

## 主な機能

- **描画ツール**: ペン / 消しゴム / スポイト / 塗りつぶし / 図形（直線・四角・円、塗りつぶし・枠のみ切替）/ 範囲選択（移動・コピー・切取・貼付・削除・左右/上下反転）
- **カラー & パレット**: カラーピッカー、HEX / RGB数値入力、不透明度、カスタムパレット登録・削除、レイヤー/全体対応の**色置換**
- **レイヤー管理**: ライブサムネイル、表示切替、合成モード（通常・乗算・スクリーン・加算・オーバーレイ・比較暗/明）、不透明度、追加・複製・並び替え・下と結合・削除・消去
- **アニメーション制作**: タイムライン、コマ複製/削除/並び替え、FPS・コマ毎のms設定、オニオンスキン（前後の透過度調整）、**中割り自動補完**（2コマ挿入）
- **多彩な書き出し**: PNG / JPG（倍率 1x〜16x・背景色含有切替）、**GIFアニメーション書出**、**スプライトシート書出**、**連番PNG書出**
- **下敷き（参考画像）**: 画像読込・位置/拡大/回転/不透明度調整（スライダー＆数値＆ドラッグ移動）、**追従モード**（なぞると下敷きの色で描画）、**ドット絵自動変換**（パレット合わせ / グレースケール / セピア / 青 / 緑 / 階調指定、専用変換パレット対応）
- **縁どり & 線画抽出**: 4方向/8方向の自動アウトライン生成（指定色・内側を暗く）、下敷き/レイヤーからの線画自動抽出（感度・太さ1px/2px・周囲色対応）
- **プレビュー小窓**: ドラッグ移動・折りたたみ・リサイズ・独立アニメーション再生・倍率/背景切替
- **自動保存 & 互換性**: IndexedDBによる自動保存・復元、名前付き保存スロット、v2形式プロジェクトコード出力/読込 & JSONファイル保存/読込、PWA（オフライン動作＆ホーム画面追加）対応
- **PC向け操作性**: ダーク/ライトテーマ切替、右ドック型インスペクター開閉、ホバーピクセルカーソル、豊富なキーボードショートカット（`?`キーで一覧表示）

## 開発・ビルド

```bash
npm install
npm run dev      # ローカル開発サーバー起動
npm run build    # 本番ビルド (dist/ に出力)
npm run preview  # ビルド結果のプレビュー
```

## Google AdSense の有効化手順

本アプリには AdSense 審査・導入に向けた準備一式（使い方ガイド `guide.html`、プライバシーポリシー `privacy.html`、お問い合わせ `contact.html`、`public/ads.txt`、`public/robots.txt`、および安全な広告スロット）が組み込まれています。

1. **独自ドメインを設定する**
   - `github.io` サブドメインでは AdSense 申請ができないため、独自ドメインを取得し、GitHub リポジトリの **Settings → Pages → Custom domain** に設定します。
2. **`public/ads.txt` と `index.html` の審査用タグを設定する**
   - [public/ads.txt](public/ads.txt) のコメントを解除し、ご自身の `pub-XXXXXXXXXXXXXXXX` に書き換えます。
   - 審査時に所有権確認メタタグを求められた場合は、[index.html](index.html) 内の `<meta name="google-adsense-account" ...>` のコメントを解除して設定します。
3. **広告ユニットを有効化する**
   - 審査通過後、[src/config/ads.config.js](src/config/ads.config.js) に `client`（`ca-pub-...`）と各スロットIDを設定し、`enabled: true` に変更してプッシュします。
   - `enabled: false` の間は広告枠は自動で非表示になり、オフライン（PWA）時もエラーなく安全に動作します。
4. **連絡先を必要に応じて更新する**
   - メールアドレスや Google フォームを追加したい場合は [contact.html](contact.html) を編集してください。

## SEO / AIO（AI検索最適化）設定

- **URL一括管理**: [site.config.js](site.config.js) の `siteUrl` を変更してビルドすると、全ページの `canonical`・`OGP`・`JSON-LD` および `sitemap.xml`・`robots.txt`・`llms.txt` が自動更新されます。
- **構造化データ**: `WebApplication` / `WebSite`（トップ）、`HowTo` / `FAQPage`（ガイド）、`BreadcrumbList`（各ページ）を埋め込み済みです。
- **AI検索クローラー対応**: `llms.txt` の自動生成と `robots.txt` での主要AI検索クローラー許可を設定済みです。
- **公開後に実施すると効果的な運用ステップ**:
  1. [Google Search Console](https://search.google.com/search-console) にサイトを登録し、`sitemap.xml` を送信する
  2. [Bing Webmaster Tools](https://www.bing.com/webmasters) にも登録する（ChatGPT検索のインデックスに有効）
  3. 独自ドメイン取得後は [site.config.js](site.config.js) の `siteUrl` を更新してプッシュする


