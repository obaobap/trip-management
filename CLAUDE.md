# CLAUDE.md

旅行記録アプリ「旅のきろく」。オーナーと彼女の2人で使う予定の PWA。UI とコメントは日本語。

## 構成（ビルドなし・素の ES Modules）

- `index.html` … 画面の骨組み。Leaflet は unpkg から読み込む
- `css/style.css` … スタイル（スマホ縦向き優先）
- `js/app.js` … 画面描画とイベント（旅行／地図／検索／スタンプ帳の4タブ、場所の詳細シート）
- `js/db.js` … 保存層（IndexedDB）。Firebase 化するときはこのファイルの公開関数を同じ形で差し替える
- `js/seed.js` … 初回起動時に入るスイス旅行のデータ（meta `seeded` で一度だけ投入）
- `js/search.js` … Nominatim 検索。1秒1回の制限と出典表示を守ること。入力途中の自動検索は禁止
- `sw.js` … オフライン用キャッシュ。**アプリのファイルを変更したら `CACHE` の番号を上げる**

## データ構造

- trip: `{id, name, startDate, endDate, memo, legs[], regions[], createdAt}`
  - leg: `{id, from, to, mode, color, dash, note, path:[[lat,lng],...], reference?}`
- place: `{id, tripId, name, category, lat, lng, address, note, status:'want'|'visited', rating:0-5, visitedAt, source, osmId, createdAt}`
- photo: `{id, placeId, blob, createdAt}`

## 運用

- 開発環境は Windows（Mac なし）。確認は `python -m http.server` で行う
- main に直接 push してよい
- 今後の予定：Firebase（Auth＋Firestore＋Storage）で2人の共有・同期
