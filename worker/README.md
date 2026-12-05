# AI の中継サーバー（Cloudflare Workers）

アプリの「✨ AI」ボタンは、DeepSeek の API を **この中継サーバー経由で** 呼び出します。
API キーはアプリ（公開リポジトリ）には入れず、Cloudflare のシークレットに保存します。

```
iPhone のアプリ ──(合言葉)──> Cloudflare Worker ──(API キー)──> DeepSeek
```

ブラウザの画面だけで設定できます（Windows でもコマンド不要）。

## 1. DeepSeek の API キーを作る

1. https://platform.deepseek.com/ にログインする
2. 「Top up」で残高をチャージする（前払い。使い過ぎてもチャージ額以上は使われない）
3. 「API keys」で新しいキーを作り、表示された `sk-...` を控える（あとで見られないので注意）

## 2. Cloudflare に Worker を作る

1. https://dash.cloudflare.com/ に無料アカウントでログインする
2. 左メニューの **Workers & Pages** →「作成（Create）」→ **Worker を作成**（Hello World のまま）
3. 名前を `trip-ai` などにして「デプロイ」
4. 「コードを編集（Edit code）」を開き、中身をすべて消して `worker/deepseek-proxy.js` の内容を貼り付け →「デプロイ」

## 3. シークレットを設定する

Worker の **Settings → Variables and Secrets** で次の4つを追加して保存します。

| 名前 | 種類 | 値 |
|---|---|---|
| `DEEPSEEK_API_KEY` | Secret | 手順1の `sk-...` |
| `APP_TOKEN` | Secret | 合言葉。推測されにくい長い文字列（下の作り方参照） |
| `ALLOWED_ORIGINS` | Text | `https://obaobap.github.io,http://localhost:8000` |
| `DEEPSEEK_MODEL` | Text | 省略可（省略時は `deepseek-chat`） |

合言葉は、Windows の PowerShell で次を実行すると作れます。

```powershell
[guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")
```

## 4. アプリに設定する（2人それぞれの iPhone で）

1. アプリ右上の「✨ AI」→ ⚙
2. 中継サーバーの URL：Worker のページに出ている `https://trip-ai.<あなたのサブドメイン>.workers.dev`
3. 合言葉：手順3の `APP_TOKEN`
4. 保存して、質問してみる

URL と合言葉は、その端末の中だけに保存されます（同期されません）。
合言葉は LINE などで2人の間だけで共有してください。

## 安全のための仕組み

- API キーは Cloudflare のシークレットにだけあり、アプリやリポジトリには出ない
- 合言葉を知らないと使えない（`Authorization: Bearer 合言葉`）
- 許可したサイト以外のブラウザからは使えない（`ALLOWED_ORIGINS`）
- 1回に送れる文字数と返事の長さに上限がある
- DeepSeek は前払いなので、万一合言葉が漏れても被害はチャージ額まで。漏れたら `APP_TOKEN` を変えるだけで止められる

## 今後（Firebase 対応後）

合言葉の代わりに、Firebase のログイン（ID トークン）を Worker で確認する方式に切り替える予定。
