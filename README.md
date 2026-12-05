# ふたりの旅スタンプ

行きたい場所をふたりで集めて、行った場所に写真と★評価を残し、地図とスタンプ帳が埋まっていくのを楽しむ旅行記録アプリ（PWA）です。

- 地図：日本（都道府県）／世界（国）を、行った数に応じて塗り分け
- スタンプ帳：都道府県・国に初めて行くとスタンプが押される。地方を全部埋めると「制覇」
- 写真：端末で縮小してから保存（1枚 約0.2〜0.9MB）
- 評価：ふたりがそれぞれ ★1〜5 とひとことコメント
- 旅行プラン：期間・行き先を決めて、行きたい場所から日ごとの予定を組む。時刻・移動手段・予約メモ、持ち物チェック、費用と精算、複製、しおり印刷。旅行後は「旅の記録に反映」でスタンプへ
- 共有：招待コードでパートナーが同じ「旅帳」に参加。リアルタイムで同期
- PWA：スマホのホーム画面に追加してアプリとして使える。オフラインでも閲覧可

---

## 0. いちばん簡単な試し方

`npm run build:demo` で `demo-dist/index.html` が1ファイルで作られます。ダブルクリックでブラウザが開き、デモモードで動きます。

## 1. まず試す（デモモード）

Node.js 20 以上が必要です。

```bash
npm install
npm run dev
```

表示された URL（http://localhost:5173）を開きます。`.env` が無い状態では **デモモード**（データはブラウザ内だけに保存）で動きます。
「設定」→「サンプルを入れる」でサンプルデータが入り、「操作する人を切り替え」で2人分の操作を試せます。

## 2. Firebase を設定する（ふたりで共有するために）

無料の **Spark プラン** のままで使えます（クレジットカード登録は不要）。

1. https://console.firebase.google.com で「プロジェクトを追加」（Google アナリティクスはオフで OK）
2. **Authentication** →「始める」→ ログイン方法で **Google** を有効化
3. **Firestore Database** →「データベースを作成」→ 本番環境モード、ロケーションは `asia-northeast1`（東京）
4. プロジェクトの設定（⚙）→「マイアプリ」→ ウェブ（`</>`）アプリを追加 → 表示された設定値を控える
5. このフォルダで `.env.example` を `.env` にコピーして値を貼り付け

```
VITE_FIREBASE_API_KEY=AIza...
VITE_FIREBASE_AUTH_DOMAIN=<プロジェクトID>.web.app   ← firebaseapp.com ではなく web.app にする
VITE_FIREBASE_PROJECT_ID=<プロジェクトID>
VITE_FIREBASE_APP_ID=1:...:web:...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
```

> `AUTH_DOMAIN` を公開先と同じ `web.app` にしておくと、iPhone の Safari / ホーム画面アプリでのログインが安定します。

## 3. 公開する（Firebase Hosting）

```bash
npm install -g firebase-tools
firebase login
firebase use --add            # 作ったプロジェクトを選ぶ
npm run deploy                # ビルド → Hosting と Firestore ルールを公開
```

`https://<プロジェクトID>.web.app` で公開されます。
Authentication →「設定」→「承認済みドメイン」に `<プロジェクトID>.web.app` が入っていることを確認してください（通常は自動で入っています）。

ローカルで Firebase モードを試すときは `npm run dev` のままで OK です（`localhost` は最初から承認済み）。

## 4. ふたりで使い始める

1. 小幡さんが公開 URL を開いて Google でログイン →「新しい旅帳をつくる」
2. 「設定」→「招待コードを発行」→「コードを送る」で LINE などから送信（7日間有効）
3. 彼女さんがリンクを開いてログイン → 招待コードを入力して「参加」
4. ふたりとも、ホーム画面に追加
   - iPhone：Safari の共有ボタン →「ホーム画面に追加」
   - Android：Chrome のメニュー →「ホーム画面に追加」／「アプリをインストール」

片方が「行った！」を押すと、もう片方の画面にもスタンプ演出が届きます。

---

## 構成

```
src/
  App.tsx                 画面全体（ログイン、旅帳作成・参加、タブ、モーダル）
  components/
    MapView.tsx           日本／世界の塗り分け地図
    ZoomSvg.tsx           ピンチ・ドラッグ・ホイールでの拡大縮小
    SpotList.tsx          スポット一覧（絞り込み・並べ替え・検索）
    SpotForm.tsx          スポットの追加・編集
    SpotDetail.tsx        詳細（行った！、♥、評価、写真）
    StampBook.tsx         スタンプ帳
    Stamp.tsx             判子風スタンプの描画
    Overlays.tsx          地域ごとの一覧、スタンプGET演出
    Settings.tsx          旅帳名、メンバー、招待、デモ操作
    Plans.tsx             プラン一覧・作成フォーム・行き先ミニ地図
    PlanDetail.tsx        プラン詳細（日程・持ち物・費用・メモ・複製・印刷）
  lib/
    types.ts              データ型と Backend インターフェース
    firebaseBackend.ts    Firebase（Auth / Firestore）実装
    demoBackend.ts        デモ用（IndexedDB）実装
    geo.ts                都道府県・地方・国名・カテゴリ
    stats.ts              地域ごとの集計
    image.ts              写真の縮小
    plan.ts               プランの日付計算・候補の並べ替え・精算・複製
  data/japan.json, world.json   地図の SVG パス（scripts/build-maps.mjs で生成）
firestore.rules           旅帳メンバーだけが読み書きできるセキュリティルール
firebase.json             Hosting / Firestore の設定
```

### データ（Firestore）

| パス | 内容 |
|---|---|
| `users/{uid}` | 表示名、アイコン、所属する旅帳ID |
| `invites/{code}` | 招待コード → 旅帳ID、有効期限 |
| `tripbooks/{bookId}` | 旅帳名、メンバー（最大2人） |
| `tripbooks/{bookId}/spots/{id}` | スポット（国・都道府県・カテゴリ・状態・訪問日・♥・評価・メモ） |
| `tripbooks/{bookId}/photos/{id}` | 写真のサムネイルと追加者 |
| `tripbooks/{bookId}/photoData/{id}` | 写真本体（開いたときだけ読み込む） |
| `tripbooks/{bookId}/plans/{id}` | 旅行プラン（期間・行き先・予定・持ち物・費用・メモ） |

写真は Cloud Storage ではなく Firestore に保存しています（Cloud Storage は現在 Blaze プラン必須のため）。無料枠 1GiB で写真およそ数千枚分です。

### 地図データ

- 日本：[jpn-atlas](https://github.com/biskwikman/jpn-atlas)（国土地理院「地球地図日本」由来、BSD-3-Clause）
- 世界：[world-atlas](https://github.com/topojson/world-atlas)（Natural Earth 由来、パブリックドメイン）

`npm run maps` で `src/data/*.json` を再生成できます。
