/**
 * Google AdSense 設定ファイル
 *
 * 1. 独自ドメインを GitHub Pages に設定し、AdSense 審査に申請・通過したら
 *    `client` に "ca-pub-XXXXXXXXXXXXXXXX" を設定してください。
 * 2. 各広告ユニットIDを `slots` に設定し、`enabled` を `true` に変更してプッシュすると
 *    安全な位置に自動で広告が表示されます。
 * 3. `enabled: false` の間は広告スロットは完全に非表示になり、UIの邪魔をしません。
 */
export const ADS_CONFIG = {
  enabled: false,
  client: '', // 例: 'ca-pub-1234567890123456'
  slots: {
    // PC版 右インスペクター最下部（キャンバスから完全に分離）
    inspectorBottom: '',
    // 画像書き出しモーダル下部（ダウンロードボタンの下）
    exportModal: '',
    // 使い方ガイドページ内（記事セクション間）
    guidePage: '',
  },
  // ローカルで広告枠のサイズ感だけ確認したい場合に true にする
  showPreviewPlaceholder: false,
};
