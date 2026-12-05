// AI に質問する（DeepSeek）
// API キーはアプリに入れず、中継サーバー（worker/deepseek-proxy.js を Cloudflare Workers に置いたもの）を通す。
// 端末に保存するのは「中継サーバーの URL」と「合言葉」だけ（localStorage。同期はしない）。
import { $, esc, openSheet } from './ui.js';

const KEY_URL = 'ai-endpoint';
const KEY_TOKEN = 'ai-token';
const MAX_HISTORY = 12; // 送る会話の往復数の上限（料金と応答速度のため）

const SUGGESTIONS = [
  'この旅行の予定で、無理がある所や改善点を教えて',
  '1日目のおすすめの過ごし方を時間つきで提案して',
  'この旅程のコストの目安を見積もって',
  '雨の日の代わりの予定を考えて',
];

// 会話は旅行ごとに、アプリを開いている間だけ覚えておく
const histories = new Map();

const getSettings = () => ({ url: localStorage.getItem(KEY_URL) || '', token: localStorage.getItem(KEY_TOKEN) || '' });

// getContext(): 旅行の情報を文章で返す関数
export function openAiSheet({ tripId, tripName, getContext }) {
  const history = histories.get(tripId) || [];
  histories.set(tripId, history);
  let sending = false;

  openSheet(`
    <div class="sheet-head"><h2>✨ AIに質問</h2><button class="icon-btn" id="ai-gear" aria-label="AIの設定">⚙</button><button class="icon-btn" data-close aria-label="閉じる">✕</button></div>
    <div id="ai-settings" hidden></div>
    <div id="ai-chat" class="ai-chat"></div>
    <div id="ai-suggest" class="chips ai-suggest">${SUGGESTIONS.map((s) => `<button class="chip" data-suggest>${esc(s)}</button>`).join('')}</div>
    <form id="ai-form" class="ai-form">
      <textarea id="ai-input" rows="2" placeholder="例：ツェルマットで夕食におすすめのお店は？"></textarea>
      <button class="btn primary" id="ai-send">送信</button>
    </form>
    <label class="ai-ctx small"><input type="checkbox" id="ai-ctx" checked> 「${esc(tripName || '旅行')}」の予定・場所も一緒に送る</label>
    <p class="small muted">質問は DeepSeek（中国のAIサービス）に送られます。営業時間や料金などの最新情報は間違えることがあるので、公式サイトで確認してください。</p>`);

  const chat = $('#ai-chat');
  const renderChat = () => {
    chat.innerHTML = history.map((m) => `<div class="msg ${m.role}">${m.role === 'assistant' ? formatReply(m.content) : esc(m.content)}</div>`).join('')
      + (sending ? '<div class="msg assistant thinking">考え中…</div>' : '');
    $('#ai-suggest').hidden = history.length > 0;
    chat.lastElementChild?.scrollIntoView({ block: 'nearest' });
  };

  const showSettings = (message) => {
    const s = getSettings();
    const box = $('#ai-settings');
    box.hidden = false;
    box.innerHTML = `
      <div class="card ai-settings">
        ${message ? `<p class="error small">${esc(message)}</p>` : ''}
        <p class="small muted">中継サーバーの URL と合言葉を入れてください（設定方法は worker/README.md）。この端末の中だけに保存されます。</p>
        <label class="field">中継サーバーの URL<input id="ai-url" type="url" value="${esc(s.url)}" placeholder="https://xxxx.workers.dev" autocomplete="off"></label>
        <label class="field">合言葉<input id="ai-token" type="password" value="${esc(s.token)}" autocomplete="off"></label>
        <button class="btn primary small" id="ai-save-settings" type="button">保存</button>
      </div>`;
    $('#ai-save-settings').addEventListener('click', () => {
      const url = $('#ai-url').value.trim().replace(/\/+$/, '');
      if (url && !/^https:\/\//.test(url)) { alert('URL は https:// から始めてください'); return; }
      localStorage.setItem(KEY_URL, url);
      localStorage.setItem(KEY_TOKEN, $('#ai-token').value.trim());
      box.hidden = true;
    });
  };

  async function send(text) {
    const q = text.trim();
    if (!q || sending) return;
    const { url, token } = getSettings();
    if (!url || !token) { showSettings('先に中継サーバーの設定をしてください。'); return; }

    history.push({ role: 'user', content: q });
    sending = true;
    $('#ai-input').value = '';
    $('#ai-send').disabled = true;
    renderChat();

    const system = [
      'あなたは旅行計画を手伝うアシスタントです。日本語で、スマホで読みやすいように簡潔に答えてください。',
      '箇条書きや時刻つきの予定表を使ってかまいません。費用は現地通貨と日本円の目安を併記してください。',
      '営業時間・料金・時刻表など変わりやすい情報は「目安」であることを添えてください。',
    ];
    if ($('#ai-ctx').checked) system.push(`\n# ユーザーの旅行の情報\n${getContext()}`);
    const messages = [{ role: 'system', content: system.join('\n') }, ...history.slice(-MAX_HISTORY * 2)];

    try {
      const res = await fetch(`${url}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ messages }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) throw Object.assign(new Error('合言葉が違います。設定を確認してください。'), { settings: true });
      if (!res.ok) throw new Error(data.error || `エラーが起きました（${res.status}）`);
      history.push({ role: 'assistant', content: data.reply || '（返事が空でした）' });
    } catch (err) {
      history.pop(); // 失敗した質問は履歴から外し、入力欄に戻す
      $('#ai-input').value = q;
      const msg = err instanceof TypeError
        ? (navigator.onLine ? '中継サーバーにつながりませんでした。URL を確認してください。' : 'オフラインのため送信できません。')
        : err.message;
      if (err.settings || err instanceof TypeError) showSettings(msg);
      else alert(msg);
    } finally {
      sending = false;
      if ($('#ai-send')) {
        $('#ai-send').disabled = false;
        renderChat();
      }
    }
  }

  $('#ai-gear').addEventListener('click', () => {
    const box = $('#ai-settings');
    if (box.hidden) showSettings(); else box.hidden = true;
  });
  $('#ai-form').addEventListener('submit', (e) => { e.preventDefault(); send($('#ai-input').value); });
  $('#ai-suggest').addEventListener('click', (e) => {
    const b = e.target.closest('[data-suggest]');
    if (b) send(b.textContent);
  });

  renderChat();
  const s = getSettings();
  if (!s.url || !s.token) showSettings();
}

// AI の返事を安全に表示する（**太字** と見出し記号だけ簡単に整える）
function formatReply(text) {
  return esc(text)
    .replace(/^#{1,6}\s*(.+)$/gm, '<b>$1</b>')
    .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');
}
