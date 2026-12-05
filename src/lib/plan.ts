import type { Member, Plan, PlanItem, PlanItemKind, Spot, Transport } from './types';
import { PREF_BY_CODE, countryName, regionKeyOf, regionLabel } from './geo';

export const PLAN_EMOJIS = ['🧳', '✈️', '🚄', '🚗', '♨️', '🏯', '🏝', '⛰', '🍜', '🎡', '🌸', '🍁', '❄️', '🎂', '💍', '🌏'];

export const TRANSPORTS: { key: Transport; label: string; icon: string }[] = [
  { key: 'walk', label: '徒歩', icon: '🚶' },
  { key: 'train', label: '電車', icon: '🚃' },
  { key: 'bus', label: 'バス', icon: '🚌' },
  { key: 'car', label: '車', icon: '🚗' },
  { key: 'plane', label: '飛行機', icon: '✈️' },
  { key: 'ship', label: '船', icon: '⛴' },
  { key: 'bike', label: '自転車', icon: '🚲' },
  { key: 'other', label: 'その他', icon: '➡️' },
];
export const TRANSPORT_BY_KEY = Object.fromEntries(TRANSPORTS.map((t) => [t.key, t])) as Record<Transport, (typeof TRANSPORTS)[number]>;

export const ITEM_KINDS: { key: Exclude<PlanItemKind, 'spot'>; label: string; icon: string }[] = [
  { key: 'food', label: '食事', icon: '🍽' },
  { key: 'stay', label: '宿', icon: '🏨' },
  { key: 'move', label: '移動', icon: '🚉' },
  { key: 'custom', label: 'その他', icon: '📝' },
];

export const DEFAULT_CHECKLIST = ['着替え', '充電器', 'モバイルバッテリー', '歯ブラシ', '常備薬', '保険証', '財布', '折りたたみ傘', 'ハンカチ・ティッシュ', 'チケット・予約確認'];

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
export const newId = uid;

function parse(d: string) {
  const [y, m, dd] = d.split('-').map(Number);
  return new Date(y, m - 1, dd);
}
export function ymd(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function addDays(d: string, n: number) {
  const x = parse(d);
  x.setDate(x.getDate() + n);
  return ymd(x);
}
export function dayCount(p: Pick<Plan, 'startDate' | 'endDate'>) {
  return Math.max(1, Math.round((parse(p.endDate).getTime() - parse(p.startDate).getTime()) / 86400000) + 1);
}
const WD = ['日', '月', '火', '水', '木', '金', '土'];
export function dayLabel(p: Plan, day: number) {
  const d = parse(addDays(p.startDate, day));
  return `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})`;
}
export function rangeLabel(p: Pick<Plan, 'startDate' | 'endDate'>) {
  const s = parse(p.startDate);
  const e = parse(p.endDate);
  const n = dayCount(p);
  const head = `${s.getFullYear()}.${s.getMonth() + 1}.${s.getDate()}(${WD[s.getDay()]})`;
  if (n === 1) return `${head} 日帰り`;
  const tail = s.getFullYear() === e.getFullYear() ? `${e.getMonth() + 1}.${e.getDate()}(${WD[e.getDay()]})` : `${e.getFullYear()}.${e.getMonth() + 1}.${e.getDate()}`;
  return `${head} – ${tail}　${n - 1}泊${n}日`;
}

export type PlanPhase = 'upcoming' | 'ongoing' | 'past';
export function phaseOf(p: Plan, today: string): PlanPhase {
  if (today < p.startDate) return 'upcoming';
  if (today > p.endDate) return 'past';
  return 'ongoing';
}
export function daysUntil(p: Plan, today: string) {
  return Math.round((parse(p.startDate).getTime() - parse(today).getTime()) / 86400000);
}

export function regionName(key: string) {
  return key.startsWith('JP-') ? PREF_BY_CODE[key.slice(3)]?.name ?? key : countryName(key);
}

/**
 * 時刻が入った予定を時刻順に並べ直す。時刻なしの予定は今の位置のまま。
 * あわせて各日の order を 1,2,3… に振り直す（同じ番号の重複をなくす）。
 */
export function normalizeItems(items: PlanItem[]): PlanItem[] {
  const days = new Set(items.map((i) => i.day));
  const out: PlanItem[] = [];
  for (const d of days) {
    const list = items.filter((i) => i.day === d).sort((a, b) => a.order - b.order);
    const timed = list.filter((i) => i.time).sort((a, b) => a.time.localeCompare(b.time));
    let k = 0;
    const arranged = list.map((i) => (i.time ? timed[k++] : i));
    arranged.forEach((i, idx) => out.push(i.order === idx + 1 ? i : { ...i, order: idx + 1 }));
  }
  return out;
}
/** 並べ替え表示用（時刻ではなく order 順） */
export function itemsByOrder(p: Plan, day: number | null): PlanItem[] {
  return p.items.filter((i) => i.day === day).sort((a, b) => a.order - b.order);
}
export function nextOrder(p: Plan, day: number | null) {
  return Math.max(0, ...p.items.filter((i) => i.day === day).map((i) => i.order)) + 1;
}

export function blankItem(partial: Partial<PlanItem> & Pick<PlanItem, 'kind' | 'title' | 'by'>): PlanItem {
  return { id: uid(), day: null, order: 0, spotId: null, time: '', note: '', booking: '', transport: '', minutes: null, ...partial };
}

/** 候補として出す行きたい場所：ふたりとも♥ → 行き先と同じ地域 → その他 */
export function rankCandidates(spots: Spot[], plan: Plan, members: Member[]) {
  const regionSet = new Set(plan.regions);
  const hearts = (s: Spot) => members.filter((m) => s.wants?.[m.id]).length;
  return [...spots]
    .map((s) => {
      const inRegion = regionSet.has(regionKeyOf(s)) || (s.country !== 'JP' && regionSet.has(s.country));
      const both = members.length > 1 && hearts(s) === members.length;
      const score = (inRegion ? 100 : 0) + (both ? 50 : 0) + hearts(s) * 10 + (s.status === 'want' ? 5 : 0);
      return { s, inRegion, both, score };
    })
    .sort((a, b) => b.score - a.score || a.s.name.localeCompare(b.s.name, 'ja'));
}

export function mapsUrl(title: string, spot?: Spot) {
  const q = spot ? `${spot.name} ${regionLabel(spot)}` : title;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

/** 2人の精算：誰が誰にいくら渡すか */
export function settle(plan: Plan, members: Member[]) {
  const total = plan.expenses.reduce((a, e) => a + e.amount, 0);
  const paid = members.map((m) => ({ m, sum: plan.expenses.filter((e) => e.paidBy === m.id).reduce((a, e) => a + e.amount, 0) }));
  const share = members.length ? total / members.length : 0;
  let transfer: { from: Member; to: Member; amount: number } | null = null;
  if (paid.length === 2) {
    const diff = Math.round(paid[0].sum - share);
    if (diff > 0) transfer = { from: paid[1].m, to: paid[0].m, amount: diff };
    else if (diff < 0) transfer = { from: paid[0].m, to: paid[1].m, amount: -diff };
  }
  return { total, paid, share, transfer };
}

/** 開始日を変えて複製（チェックは外す） */
export function duplicatePlan(p: Plan, startDate: string) {
  const n = dayCount(p);
  return {
    title: `${p.title}（コピー）`,
    emoji: p.emoji,
    startDate,
    endDate: addDays(startDate, n - 1),
    regions: [...p.regions],
    memo: p.memo,
    items: p.items.map((i) => ({ ...i, id: uid() })),
    checklist: p.checklist.map((c) => ({ ...c, id: uid(), done: false })),
    expenses: [],
    recorded: false,
  };
}

/** プランから「行った」にするスポットと日付 */
export function visitsFromPlan(p: Plan) {
  const out = new Map<string, string>();
  for (const i of p.items) {
    if (i.spotId && i.day != null && !out.has(i.spotId)) out.set(i.spotId, addDays(p.startDate, i.day));
  }
  return out;
}

export function yen(n: number) {
  return '¥' + Math.round(n).toLocaleString('ja-JP');
}
