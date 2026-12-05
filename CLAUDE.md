# CLAUDE.md

旅行記録アプリ「旅のきろく」。オーナーと彼女の2人で使う予定の PWA。UI とコメントは日本語。

## 構成（ビルドなし・素の ES Modules）

- `index.html` … 画面の骨組み。MapLibre GL JS は unpkg から版を固定して読み込む（版を変えたら `sw.js` の URL も合わせる）
- `css/style.css` … スタイル（スマホ縦向き優先）
- `js/app.js` … 画面描画とイベント（旅行／旅程／地図／検索／スタンプ帳の5タブ、場所の詳細シート）。地図は OpenFreeMap のベクタータイル（キー不要）
- `js/ui.js` … 共通部品（`$`・`esc`・通知・下から出るシート）
- `js/plan.js` … 旅程（時間フロー）とコストの目安（通貨換算・集計）
- `js/ai.js` … 「✨ AI」の会話画面。中継サーバーの URL と合言葉は localStorage（端末ごと・同期しない）
- `js/db.js` … 保存層（IndexedDB）。Firebase 化するときはこのファイルの公開関数を同じ形で差し替える
- `js/seed.js` … 初回起動時に入るスイス旅行のデータ（meta `seeded` で一度だけ投入）
- `js/search.js` … Nominatim 検索。1秒1回の制限と出典表示を守ること。入力途中の自動検索は禁止
- `sw.js` … オフライン用キャッシュ。**アプリのファイルを変更したら `CACHE` の番号を上げる**。JS ファイルを増やしたら `ASSETS` にも追加する
- `worker/deepseek-proxy.js` … DeepSeek の中継サーバー（Cloudflare Workers）。**API キーはアプリやリポジトリに絶対に入れない**（Worker のシークレットに置く）。手順は `worker/README.md`

## データ構造

- trip: `{id, name, startDate, endDate, memo, legs[], regions[], currency?, rates?:{CHF:180,...}, lastCurrency?, createdAt}`
  - currency は合計に使う通貨（省略時 JPY）、rates は「1 外貨 = n 基準通貨」
  - leg: `{id, from, to, mode, color, dash, note, path:[[lat,lng],...], reference?}`
- place: `{id, tripId, name, category, lat, lng, address, note, status:'want'|'visited', rating:0-5, visitedAt, source, osmId, createdAt}`
- plan: `{id, tripId, date, start:'HH:MM', end, title, kind:'move'|'sight'|'food'|'stay'|'shop'|'other', placeId, legId, cost:number|null, currency, note, createdAt}`
- photo: `{id, placeId, blob, createdAt}`
- IndexedDB は version 2（v2 で plans ストアを追加）。バックアップ JSON も version 2（plans を含む。v1 も読み込める）

## 運用

- 開発環境は Windows（Mac なし）。確認は `python -m http.server` で行う
- main に直接 push してよい
- 今後の予定：Firebase（Auth＋Firestore＋Storage）で2人の共有・同期
