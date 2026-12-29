/* ============================================================
   書林 設定ファイル  ― 変更するのは基本的にこのファイルだけです
   ※ APIキーと管理者メールはここに書かないでください（GASのスクリプトプロパティで管理）
   ============================================================ */
window.SHORIN_CONFIG = {

  // ▼ GASウェブアプリのURL（.../exec）。空のままなら「見本モード」で動きます
  GAS_API_URL: 'https://script.google.com/macros/s/AKfycbxzKPYIV6kF2ezgrikubnMAva1nmvljhJW8JBbD9-3RO1BqW3j5OmHQA7sz8kYfLAjePg/exec',

  // ログイン画面などに表示するバージョン
  APP_VERSION: 'v1.1.0',

  // ▼ 見本の本（近代の名作・古典）を棚に並べるか
  SHOW_SAMPLE_BOOKS: true,

  // ▼ Amazonアソシエイトのタグ（例: 'xxxx-22'）。空なら通常の検索リンクになり「広告」表示も出ません
  AMAZON_TAG: '',

  // ▼ Google Earth Studio などの映像
  //   相対パス  … 'assets/window.mp4'（GitHubに置く。おすすめ）
  //   Drive     … 'drive:ファイル名またはファイルID'（Driveの public_assets フォルダに置く。20MBまで）
  //   空        … 描いた緑の風景を表示
  WINDOW_VIDEO: '',      // 窓の外
  ENTRANCE_VIDEO: '',    // 入店時の映像（スキップできます）
  VIDEO_CREDIT: 'Google Earth',   // 映像を使うときに表示する出典。書き出した映像に合わせて直してください

  // ▼ AIのモード。model を書き換えると実際に使うモデルが変わります
  //   （GAS側の許可リスト ALLOWED_MODELS にあるものだけ使えます）
  MODES: [
    { id: 'auto',   name: '自動モード',               engine: 'ヘリウム', model: 'gemini-helium',   desc: '内容に合わせて思考レベルも自動で選びます' },
    { id: 'daily',  name: '日々の暮らしをサポート',   engine: 'ヘリウム', model: 'gemini-helium',   desc: 'ふだんの相談や本探しに', isNew: true }
  ],
  DEFAULT_MODE: 'daily',

  // ▼ 思考レベル（GAS側で thinking_level の low / medium / high に変換）
  LEVELS: [
    { id: 'low',      name: '低',   desc: '高速かつ効率的' },
    { id: 'standard', name: '標準', desc: 'バランスを取って詳しく' },
    { id: 'high',     name: '高',   desc: '徹底的に詳しく' }
  ],
  DEFAULT_LEVEL: 'low',

  // ▼ 音声入力: 何秒間まったく声がなければ自動で止めるか（0 なら停止ボタンを押すまで続く）
  VOICE_SILENCE_SECONDS: 25
};
