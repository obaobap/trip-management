// 旅程（時間フロー）とコストの目安
import * as db from './db.js';
import { $, esc, toast, openSheet, closeSheet } from './ui.js';

export const KINDS = {
  move: { label: '移動', icon: '🚆' },
  sight: { label: '観光', icon: '🏔️' },
  food: { label: '食事', icon: '🍽️' },
  stay: { label: '宿', icon: '🏨' },
  shop: { label: '買い物', icon: '🛍️' },
  other: { label: 'その他', icon: '📌' },
};
const kind = (k) => KINDS[k] || KINDS.other;
export const CURRENCIES = ['JPY', 'CHF', 'EUR', 'USD', 'GBP', 'KRW', 'TWD', 'THB'];

// 場所のカテゴリから予定の種類を決める
const KIND_FROM_CATEGORY = { sight: 'sight', city: 'sight', food: 'food', shop: 'shop', stay: 'stay', station: 'move' };

// ---------- お金 ----------
export const baseCurrency = (trip) => trip?.currency || 'JPY';

export function formatMoney(amount, currency) {
  if (amount == null || Number.isNaN(amount)) return '';
  try {
    return new Intl.NumberFormat('ja-JP', { style: 'currency', currency, maximumFractionDigits: currency === 'JPY' || currency === 'KRW' ? 0 : 2 }).format(amount);
  } catch {
    return `${amount} ${currency}`;
  }
}

// 旅行の基準通貨に換算する。レート未設定なら null
export function toBase(amount, currency, trip) {
  if (amount == null) return 0;
  const base = baseCurrency(trip);
  if (!currency || currency === base) return amount;
  const rate = Number(trip?.rates?.[currency]);
  return rate > 0 ? amount * rate : null;
}

// 予定の一覧から合計を出す。missing はレート未設定の通貨
export function summarize(plans, trip) {
  const total = { sum: 0, byKind: {}, byDay: {}, missing: new Set(), count: 0 };
  for (const p of plans) {
    if (p.cost == null) continue;
    const v = toBase(p.cost, p.currency, trip);
    if (v == null) { total.missing.add(p.currency); continue; }
    total.count += 1;
    total.sum += v;
    total.byKind[p.kind] = (total.byKind[p.kind] || 0) + v;
    total.byDay[p.date || ''] = (total.byDay[p.date || ''] || 0) + v;
  }
  return total;
}

// ---------- 日付 ----------
const MAX_DAYS = 60;

function addDays(iso, n) {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// 旅行の日程と、予定に入っている日付をまとめた一覧（日付なしは ''）
export function tripDays(trip, plans) {
  const set = new Set();
  if (trip.startDate && trip.endDate && trip.startDate <= trip.endDate) {
    for (let d = trip.startDate, i = 0; d <= trip.endDate && i < MAX_DAYS; d = addDays(d, 1), i++) set.add(d);
  } else if (trip.startDate) {
    set.add(trip.startDate);
  }
  plans.forEach((p) => { if (p.date) set.add(p.date); });
  const days = [...set].sort();
  if (plans.some((p) => !p.date)) days.push('');
  return days;
}

export function dayLabel(date, trip, { short = false } = {}) {
  if (!date) return '日付未定';
  const d = new Date(`${date}T00:00:00`);
  const md = d.toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric', weekday: 'short' });
  if (short) return md;
  if (trip.startDate && date >= trip.startDate) {
    const n = Math.round((new Date(`${date}T00:00:00Z`) - new Date(`${trip.startDate}T00:00:00Z`)) / 86400000) + 1;
    return `${n}日目 ${md}`;
  }
  return md;
}

// ---------- 旅程タブ ----------
export function renderPlanView(view, { trip, plans, places, dayFilter }) {
  const days = tripDays(trip, plans);
  const shownDays = dayFilter == null || !days.includes(dayFilter) ? days : [dayFilter];
  const sum = summarize(plans, trip);
  const base = baseCurrency(trip);
  const placeById = new Map(places.map((p) => [p.id, p]));
  const legById = new Map((trip.legs || []).map((l) => [l.id, l]));
  const activeFilter = dayFilter != null && days.includes(dayFilter) ? dayFilter : null;
  const chip = (value, label) => `<button class="chip ${activeFilter === value ? 'on' : ''}" data-day="${value == null ? '__all' : esc(value)}">${esc(label)}</button>`;

  const item = (p) => {
    const k = kind(p.kind);
    const place = placeById.get(p.placeId);
    const leg = legById.get(p.legId);
    const time = p.start ? `${esc(p.start)}${p.end ? `<br><span class="muted">〜${esc(p.end)}</span>` : ''}` : '<span class="muted">--:--</span>';
    const converted = p.cost != null && p.currency !== base ? toBase(p.cost, p.currency, trip) : null;
    return `<li class="tl-item" data-plan="${esc(p.id)}">
      <div class="tl-time">${time}</div>
      <div class="tl-dot k-${esc(p.kind || 'other')}" aria-hidden="true"></div>
      <div class="tl-body">
        <b>${k.icon} ${esc(p.title)}</b>
        ${place ? `<span class="small muted">📍 ${esc(place.name)}</span>` : ''}
        ${leg ? `<span class="small muted">🛤️ ${esc(leg.from)} → ${esc(leg.to)}</span>` : ''}
        ${p.note ? `<span class="small tl-note">${esc(p.note)}</span>` : ''}
      </div>
      <div class="tl-cost">${p.cost != null ? `${esc(formatMoney(p.cost, p.currency))}${converted != null ? `<br><span class="muted">≈${esc(formatMoney(converted, base))}</span>` : ''}` : ''}</div>
    </li>`;
  };

  const dayCard = (date) => {
    const list = plans.filter((p) => (p.date || '') === date);
    const total = sum.byDay[date];
    return `<section class="card">
      <div class="row-between"><h2>${esc(dayLabel(date, trip))}</h2>${total ? `<span class="day-total">${esc(formatMoney(total, base))}</span>` : ''}</div>
      ${list.length ? `<ol class="timeline">${list.map(item).join('')}</ol>` : '<p class="muted small">まだ予定がありません</p>'}
      <button class="btn small" data-act="plan-add" data-date="${esc(date)}">＋ この日に追加</button>
    </section>`;
  };

  const kindRows = Object.entries(KINDS)
    .filter(([k]) => sum.byKind[k])
    .map(([k, v]) => {
      const pct = sum.sum ? Math.round((sum.byKind[k] / sum.sum) * 100) : 0;
      return `<div class="cost-row"><span>${v.icon} ${v.label}</span><div class="cost-bar"><div class="k-${k}" style="width:${pct}%"></div></div><span class="cost-val">${esc(formatMoney(sum.byKind[k], base))}</span></div>`;
    }).join('');

  view.innerHTML = `
    <section class="card">
      <div class="row-between"><h1>旅程</h1><button class="btn small primary" data-act="plan-add">＋ 予定を追加</button></div>
      <p class="muted small">${esc(trip.name)}・${trip.startDate || trip.endDate ? `${esc(trip.startDate || '?')} 〜 ${esc(trip.endDate || '?')}` : '日程未定（旅行タブの ✎ で出発日・帰着日を設定できます）'}</p>
      ${days.length > 1 ? `<div class="chips day-chips">${chip(null, 'すべて')}${days.map((d) => chip(d, d ? dayLabel(d, trip, { short: true }) : '日付未定')).join('')}</div>` : ''}
    </section>

    ${days.length ? shownDays.map(dayCard).join('') : `<section class="card empty"><p class="muted">予定がまだありません。「＋ 予定を追加」から、時間・場所・費用の目安を入れていけます。</p></section>`}

    <section class="card">
      <div class="row-between"><h2>コストの目安</h2><button class="btn small" data-act="edit-rates">通貨とレート</button></div>
      <p class="cost-total">${esc(formatMoney(sum.sum, base))}<span class="small muted">（${sum.count}件の合計）</span></p>
      ${kindRows ? `<div class="cost-kinds">${kindRows}</div>` : '<p class="small muted">予定に費用を入れると、ここで合計できます。</p>'}
      ${sum.missing.size ? `<p class="error small">${[...sum.missing].map(esc).join('・')} のレートが未設定のため、その分は合計に入っていません。「通貨とレート」で設定してください。</p>` : ''}
      ${Object.keys(trip.rates || {}).length ? `<p class="small muted">レート：${Object.entries(trip.rates).map(([c, r]) => `1 ${esc(c)} = ${esc(r)} ${esc(base)}`).join('、')}</p>` : ''}
    </section>`;
}

// ---------- 予定の編集シート ----------
// 保存・削除したら onDone() を呼ぶ
export function openPlanEditor({ trip, plan, places, preset = {}, onDone }) {
  const isNew = !plan;
  const p = plan || {
    id: db.uid(), tripId: trip.id, date: preset.date ?? trip.startDate ?? '', start: '', end: '',
    title: '', kind: 'sight', placeId: preset.placeId || '', legId: '', cost: null,
    currency: trip.lastCurrency || baseCurrency(trip), note: '', createdAt: Date.now(),
  };
  if (isNew && preset.placeId) {
    const pl = places.find((x) => x.id === preset.placeId);
    if (pl) { p.title = pl.name; p.kind = KIND_FROM_CATEGORY[pl.category] || 'other'; }
  }
  const currencies = [...new Set([baseCurrency(trip), ...CURRENCIES, ...Object.keys(trip.rates || {}), p.currency])];
  const legs = trip.legs || [];

  openSheet(`
    <div class="sheet-head"><h2>${isNew ? '予定を追加' : '予定を編集'}</h2><button class="icon-btn" data-close aria-label="閉じる">✕</button></div>
    <label class="field">内容<input id="pl-title" value="${esc(p.title)}" placeholder="例：ゴルナーグラート鉄道で展望台へ"></label>
    <div class="field">種類
      <div class="kind-picker" id="pl-kind">${Object.entries(KINDS).map(([k, v]) => `<button type="button" data-kind="${k}" class="${p.kind === k ? 'on' : ''}">${v.icon}<span>${v.label}</span></button>`).join('')}</div>
    </div>
    <label class="field">日付<input type="date" id="pl-date" value="${esc(p.date)}"></label>
    <div class="two-col">
      <label class="field">開始<input type="time" id="pl-start" value="${esc(p.start)}"></label>
      <label class="field">終了<input type="time" id="pl-end" value="${esc(p.end)}"></label>
    </div>
    <label class="field">場所（任意）<select id="pl-place"><option value="">なし</option>${places.map((x) => `<option value="${esc(x.id)}" ${p.placeId === x.id ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
    ${legs.length ? `<label class="field" id="pl-leg-wrap" ${p.kind === 'move' ? '' : 'hidden'}>移動ルート（任意）<select id="pl-leg"><option value="">なし</option>${legs.map((l) => `<option value="${esc(l.id)}" ${p.legId === l.id ? 'selected' : ''}>${esc(l.from)} → ${esc(l.to)}</option>`).join('')}</select></label>` : ''}
    <div class="cost-input">
      <label class="field">費用の目安（2人分など、わかりやすい単位で）<input type="number" inputmode="decimal" min="0" step="any" id="pl-cost" value="${p.cost ?? ''}" placeholder="例：120"></label>
      <label class="field">通貨<select id="pl-cur">${currencies.map((c) => `<option ${c === p.currency ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    </div>
    <label class="field">メモ<textarea id="pl-note" rows="3" placeholder="予約番号、乗り換え、持ち物など">${esc(p.note)}</textarea></label>
    <button class="btn primary wide" id="pl-save">保存</button>
    ${isNew ? '' : '<div class="btn-row"><button class="btn danger" id="pl-del">この予定を削除</button></div>'}`);

  let k = p.kind;
  $('#pl-kind').addEventListener('click', (e) => {
    const b = e.target.closest('[data-kind]');
    if (!b) return;
    k = b.dataset.kind;
    $('#pl-kind').querySelectorAll('[data-kind]').forEach((x) => x.classList.toggle('on', x === b));
    const legWrap = $('#pl-leg-wrap');
    if (legWrap) legWrap.hidden = k !== 'move';
  });
  $('#pl-place').addEventListener('change', (e) => {
    const pl = places.find((x) => x.id === e.target.value);
    if (pl && !$('#pl-title').value.trim()) $('#pl-title').value = pl.name;
  });
  $('#pl-save').addEventListener('click', async () => {
    const placeId = $('#pl-place').value;
    const title = $('#pl-title').value.trim() || places.find((x) => x.id === placeId)?.name || '';
    if (!title) { alert('内容を入力してください'); $('#pl-title').focus(); return; }
    const costRaw = $('#pl-cost').value.trim();
    const cost = costRaw === '' ? null : Number(costRaw);
    if (cost != null && !(cost >= 0)) { alert('費用は0以上の数字で入力してください'); return; }
    const updated = {
      ...p, title, kind: k, placeId,
      date: $('#pl-date').value, start: $('#pl-start').value, end: $('#pl-end').value,
      legId: k === 'move' ? ($('#pl-leg')?.value || '') : '',
      cost, currency: $('#pl-cur').value, note: $('#pl-note').value,
    };
    await db.savePlan(updated);
    if (updated.currency !== trip.lastCurrency) await db.saveTrip({ ...trip, lastCurrency: updated.currency });
    closeSheet(false);
    toast(isNew ? '予定を追加しました' : '保存しました');
    onDone?.();
  });
  $('#pl-del')?.addEventListener('click', async () => {
    if (!confirm(`「${p.title}」を削除しますか？`)) return;
    await db.deletePlan(p.id);
    closeSheet(false);
    toast('削除しました');
    onDone?.();
  });
}

// ---------- 通貨とレート ----------
export function openRatesEditor({ trip, plans, onDone }) {
  const base = baseCurrency(trip);
  const used = [...new Set(plans.map((p) => p.currency).filter(Boolean))];
  const list = [...new Set([...used, ...Object.keys(trip.rates || {})])];

  const rows = (b) => list.filter((c) => c !== b).map((c) => `
    <label class="field rate-row">1 ${esc(c)} =<input type="number" inputmode="decimal" min="0" step="any" data-rate="${esc(c)}" value="${esc(trip.rates?.[c] ?? '')}" placeholder="例：${c === 'CHF' ? '180' : c === 'EUR' ? '165' : ''}"><span class="rate-base">${esc(b)}</span></label>`).join('');

  openSheet(`
    <div class="sheet-head"><h2>通貨とレート</h2><button class="icon-btn" data-close aria-label="閉じる">✕</button></div>
    <label class="field">合計を出す通貨<select id="r-base">${[...new Set([base, ...CURRENCIES])].map((c) => `<option ${c === base ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label>
    <p class="small muted">予定で使っている通貨の換算レートを入れてください。目安なので、出発前に一度合わせておけば十分です。</p>
    <div id="r-rows">${rows(base) || '<p class="small muted">ほかの通貨の予定はまだありません。</p>'}</div>
    <div class="btn-row"><select id="r-add-cur" aria-label="通貨を追加"><option value="">＋ 通貨を追加</option>${CURRENCIES.filter((c) => !list.includes(c)).map((c) => `<option>${c}</option>`).join('')}</select></div>
    <button class="btn primary wide" id="r-save">保存</button>`);

  $('#r-base').addEventListener('change', (e) => {
    const vals = readRates();
    $('#r-rows').innerHTML = rows(e.target.value) || '<p class="small muted">ほかの通貨の予定はまだありません。</p>';
    Object.entries(vals).forEach(([c, v]) => { const el = $(`[data-rate="${c}"]`); if (el) el.value = v; });
  });
  $('#r-add-cur').addEventListener('change', (e) => {
    const c = e.target.value;
    if (!c) return;
    const vals = readRates();
    list.push(c);
    [...e.target.options].find((o) => o.value === c)?.remove();
    e.target.value = '';
    $('#r-rows').innerHTML = rows($('#r-base').value);
    Object.entries(vals).forEach(([cc, v]) => { const el = $(`[data-rate="${cc}"]`); if (el) el.value = v; });
  });
  function readRates() {
    const out = {};
    document.querySelectorAll('[data-rate]').forEach((el) => { if (el.value !== '') out[el.dataset.rate] = el.value; });
    return out;
  }
  $('#r-save').addEventListener('click', async () => {
    const rates = {};
    for (const [c, v] of Object.entries(readRates())) {
      const n = Number(v);
      if (n > 0) rates[c] = n;
    }
    await db.saveTrip({ ...trip, currency: $('#r-base').value, rates });
    closeSheet(false);
    toast('保存しました');
    onDone?.();
  });
}

// AI に渡すための旅程の文章
export function plansAsText(trip, plans, places) {
  const placeById = new Map(places.map((p) => [p.id, p]));
  return plans.map((p) => {
    const when = `${p.date || '日付未定'} ${p.start || ''}${p.end ? `〜${p.end}` : ''}`.trim();
    const where = placeById.get(p.placeId)?.name;
    const cost = p.cost != null ? ` / ${formatMoney(p.cost, p.currency)}` : '';
    return `- ${when} [${kind(p.kind).label}] ${p.title}${where ? `（${where}）` : ''}${cost}${p.note ? ` / メモ: ${p.note.slice(0, 80)}` : ''}`;
  }).join('\n');
}
