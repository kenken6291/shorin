# 書林 — 3Dバーチャル書店

木の棚のあいだを歩いて、本を手に取れるWebアプリです。

- 画面：HTML / CSS / JavaScript（Three.js 同梱）→ GitHub Pages
- 裏側：Google Apps Script + スプレッドシート + Google Drive + Gemini API

`config.js` の `GAS_API_URL` が空のときは、見本モード（閲覧のみ）で動きます。

```
shorin/
├─ index.html          画面の土台
├─ style.css           見た目
├─ config.js           設定（GASのURL、バージョン、AIモード、映像）
├─ app.js              画面の動き（会員、登録、公開管理、共有、AI）
├─ js/
│  ├─ store3d.js       3Dの店内
│  ├─ draw.js          表紙・背表紙・看板の描画
│  ├─ books.js         棚の種類と見本の本、特集
│  ├─ api.js           GASとの通信
│  └─ voice.js         音声入力・読み上げ
├─ vendor/             Three.js（MITライセンス）
├─ assets/             映像の置き場所
├─ gas/                Code.gs / appsscript.json（GASに貼り付け）
└─ docs/               セットアップ手順、シート構成
```

始め方は `docs/セットアップ手順.md` をご覧ください。
パソコンで試すときは、このフォルダで `python -m http.server` を実行し、http://localhost:8000 を開きます（ファイルを直接開くと動きません）。
