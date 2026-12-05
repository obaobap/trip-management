// DeepSeek の中継サーバー（Cloudflare Workers 用）
// アプリ（GitHub Pages）に API キーを置かないため、キーはこのサーバーの「シークレット」に保存する。
// 設定方法は worker/README.md を参照。
//
// 必要な設定（Cloudflare の Worker → Settings → Variables and Secrets）
//   DEEPSEEK_API_KEY  … DeepSeek の API キー（Secret）
//   APP_TOKEN         … アプリに入力する合言葉（Secret。長めのランダムな文字列）
//   ALLOWED_ORIGINS   … 呼び出しを許可するサイト。カンマ区切り（例: https://obaobap.github.io,http://localhost:8000）
//   DEEPSEEK_MODEL    … 任意。省略時は deepseek-chat

const DEEPSEEK_URL = 'https://api.deepseek.com/chat/completions';
const MAX_MESSAGES = 40;
const MAX_CHARS = 30000; // 1回で送れる文字数の合計（料金の暴走を防ぐ）
const MAX_TOKENS = 2000; // 返事の長さの上限

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean);
    const originOk = allowed.includes(origin);
    const cors = originOk
      ? {
        'Access-Control-Allow-Origin': origin,
        'Access-Control-Allow-Methods': 'POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Max-Age': '86400',
        Vary: 'Origin',
      }
      : { Vary: 'Origin' };
    const json = (status, body) => new Response(JSON.stringify(body), {
      status,
      headers: { ...cors, 'Content-Type': 'application/json; charset=utf-8' },
    });

    if (request.method === 'OPTIONS') return new Response(null, { status: originOk ? 204 : 403, headers: cors });
    if (!originOk) return json(403, { error: 'このサイトからは使えません（ALLOWED_ORIGINS を確認）' });
    if (new URL(request.url).pathname !== '/chat') return json(404, { error: 'not found' });
    if (request.method !== 'POST') return json(405, { error: 'POST で呼び出してください' });
    if (!env.DEEPSEEK_API_KEY || !env.APP_TOKEN) return json(500, { error: '中継サーバーの設定（シークレット）が足りません' });

    // 合言葉の確認（Origin は偽装できるので、こちらが本当の鍵）
    const auth = request.headers.get('Authorization') || '';
    if (!safeEqual(auth, `Bearer ${env.APP_TOKEN}`)) return json(401, { error: '合言葉が違います' });

    let body;
    try {
      body = await request.json();
    } catch {
      return json(400, { error: '送信内容が読み取れません' });
    }
    const messages = Array.isArray(body?.messages) ? body.messages : null;
    if (!messages?.length || messages.length > MAX_MESSAGES) return json(400, { error: '会話の形式が正しくありません' });
    let chars = 0;
    for (const m of messages) {
      if (!m || !['system', 'user', 'assistant'].includes(m.role) || typeof m.content !== 'string') {
        return json(400, { error: '会話の形式が正しくありません' });
      }
      chars += m.content.length;
    }
    if (chars > MAX_CHARS) return json(413, { error: '質問が長すぎます。会話を閉じて、もう一度開き直してください。' });

    let res;
    try {
      res = await fetch(DEEPSEEK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${env.DEEPSEEK_API_KEY}` },
        body: JSON.stringify({
          model: env.DEEPSEEK_MODEL || 'deepseek-chat',
          messages: messages.map(({ role, content }) => ({ role, content })),
          max_tokens: MAX_TOKENS,
          temperature: 0.7,
          stream: false,
        }),
      });
    } catch {
      return json(502, { error: 'DeepSeek につながりませんでした' });
    }
    if (!res.ok) {
      const reason = { 401: 'API キーが正しくありません', 402: 'DeepSeek の残高が足りません', 429: '混み合っています。少し待ってください' }[res.status];
      return json(502, { error: reason ? `DeepSeek：${reason}` : `DeepSeek の応答エラー（${res.status}）` });
    }
    const data = await res.json();
    return json(200, { reply: data.choices?.[0]?.message?.content ?? '', usage: data.usage ?? null });
  },
};

// 文字列を、一致するまでの時間で中身を推測されないように比べる
function safeEqual(a, b) {
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
