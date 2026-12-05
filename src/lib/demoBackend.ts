import { get, set, del } from 'idb-keyval';
import type { Backend, Book, Member, Photo, Plan, PlanItem, Spot, SpotInput } from './types';

/**
 * デモモード：Firebase 未設定でも試せるよう、データをこのブラウザ内（IndexedDB）に保存する。
 * 2人分の操作を試せるように「わたし」「パートナー」を切り替えられる。
 */
export const DEMO_MEMBERS: Member[] = [
  { id: 'demo-me', name: 'わたし', color: '#2f5d8a' },
  { id: 'demo-partner', name: 'パートナー', color: '#d0587e' },
];

type Listener<T> = (v: T) => void;

const state = {
  loaded: false,
  book: { id: 'demo', name: 'ふたりの旅帳', memberIds: DEMO_MEMBERS.map((m) => m.id) } as Book,
  spots: [] as Spot[],
  photos: [] as Photo[],
  plans: [] as Plan[],
};
const listeners = { book: new Set<Listener<Book>>(), spots: new Set<Listener<Spot[]>>(), photos: new Set<Listener<Photo[]>>(), plans: new Set<Listener<Plan[]>>() };

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

async function load() {
  if (state.loaded) return;
  state.spots = (await get('demo:spots')) ?? [];
  state.photos = (await get('demo:photos')) ?? [];
  state.book = (await get('demo:book')) ?? state.book;
  state.plans = (await get('demo:plans')) ?? [];
  state.loaded = true;
}
function emit() {
  listeners.book.forEach((l) => l(state.book));
  listeners.spots.forEach((l) => l([...state.spots]));
  listeners.photos.forEach((l) => l([...state.photos]));
  listeners.plans.forEach((l) => l([...state.plans]));
}
async function persist() {
  await set('demo:spots', state.spots);
  await set('demo:photos', state.photos);
  await set('demo:book', state.book);
  await set('demo:plans', state.plans);
  emit();
}

function subscribe<T>(key: keyof typeof listeners, cb: Listener<T>, value: () => T) {
  (listeners[key] as Set<Listener<T>>).add(cb);
  load().then(() => cb(value()));
  return () => {
    (listeners[key] as Set<Listener<T>>).delete(cb);
  };
}

export function createDemoBackend(me: Member): Backend {
  return {
    mode: 'demo',
    me,
    subscribeBook: (cb) => subscribe('book', cb, () => state.book),
    subscribeMembers: (cb) => {
      cb(DEMO_MEMBERS);
      return () => {};
    },
    subscribeSpots: (cb) => subscribe('spots', cb, () => [...state.spots]),
    subscribePhotos: (cb) => subscribe('photos', cb, () => [...state.photos]),
    async saveSpot(input: SpotInput) {
      await load();
      const now = Date.now();
      if (input.id) {
        state.spots = state.spots.map((s) => (s.id === input.id ? { ...s, ...input, id: s.id, updatedAt: now } : s));
        await persist();
        return input.id;
      }
      const id = uid();
      state.spots.push({ ...input, id, createdBy: me.id, createdAt: now, updatedAt: now });
      await persist();
      return id;
    },
    async patchSpot(id, patch) {
      await load();
      state.spots = state.spots.map((s) => (s.id === id ? { ...s, ...patch, updatedAt: Date.now() } : s));
      await persist();
    },
    async deleteSpot(id) {
      await load();
      const gone = state.photos.filter((p) => p.spotId === id);
      for (const p of gone) await del('demo:photo:' + p.id);
      state.photos = state.photos.filter((p) => p.spotId !== id);
      state.spots = state.spots.filter((s) => s.id !== id);
      await persist();
    },
    async addPhoto(spotId, full, thumb) {
      await load();
      const id = uid();
      await set('demo:photo:' + id, full);
      state.photos.push({ id, spotId, uid: me.id, thumb, createdAt: Date.now() });
      await persist();
    },
    async deletePhoto(id) {
      await load();
      await del('demo:photo:' + id);
      state.photos = state.photos.filter((p) => p.id !== id);
      await persist();
    },
    async getPhotoData(id) {
      return (await get('demo:photo:' + id)) ?? null;
    },
    subscribePlans: (cb) => subscribe('plans', cb, () => [...state.plans]),
    async createPlan(input) {
      await load();
      const id = uid();
      const now = Date.now();
      state.plans.push({ ...input, id, createdBy: me.id, createdAt: now, updatedBy: me.id, updatedAt: now });
      await persist();
      return id;
    },
    async patchPlan(id, patch) {
      await load();
      state.plans = state.plans.map((p) => (p.id === id ? { ...p, ...(typeof patch === 'function' ? patch(p) : patch), updatedBy: me.id, updatedAt: Date.now() } : p));
      await persist();
    },
    async deletePlan(id) {
      await load();
      state.plans = state.plans.filter((p) => p.id !== id);
      await persist();
    },
    async renameBook(name) {
      await load();
      state.book = { ...state.book, name };
      await persist();
    },
    async createInvite() {
      return 'DEMO00';
    },
    async signOut() {},
  };
}

/** デモ用のサンプルデータを入れる */
export async function seedDemo() {
  await load();
  const [a, b] = DEMO_MEMBERS.map((m) => m.id);
  const now = Date.now();
  const mk = (p: Partial<Spot> & Pick<Spot, 'name' | 'country' | 'pref' | 'category' | 'status'>): Spot => ({
    id: uid(),
    note: '',
    visitedAt: null,
    wants: {},
    ratings: {},
    createdBy: a,
    createdAt: now,
    updatedAt: now,
    ...p,
  });
  state.spots = [
    mk({ name: '伏見稲荷大社', country: 'JP', pref: '26', category: 'sight', status: 'visited', visitedAt: '2025-11-03', wants: { [a]: true, [b]: true }, ratings: { [a]: { stars: 5, comment: '千本鳥居が最高' }, [b]: { stars: 4, comment: '階段きつかった！' } } }),
    mk({ name: '嵐山の竹林', country: 'JP', pref: '26', category: 'nature', status: 'visited', visitedAt: '2025-11-04', ratings: { [b]: { stars: 5, comment: '朝早くが正解' } } }),
    mk({ name: '道後温泉', country: 'JP', pref: '38', category: 'onsen', status: 'visited', visitedAt: '2026-03-21', ratings: { [a]: { stars: 4, comment: '' } } }),
    mk({ name: '横浜中華街', country: 'JP', pref: '14', category: 'food', status: 'visited', visitedAt: '2026-05-05' }),
    mk({ name: '函館の夜景', country: 'JP', pref: '01', category: 'sight', status: 'want', wants: { [a]: true, [b]: true } }),
    mk({ name: '白川郷', country: 'JP', pref: '21', category: 'sight', status: 'want', wants: { [b]: true } }),
    mk({ name: '美ら海水族館', country: 'JP', pref: '47', category: 'activity', status: 'want', wants: { [a]: true } }),
    mk({ name: '九份', country: 'TW', pref: null, category: 'sight', status: 'visited', visitedAt: '2024-09-14', ratings: { [a]: { stars: 5, comment: '' }, [b]: { stars: 5, comment: '提灯がきれい' } } }),
    mk({ name: 'サグラダ・ファミリア', country: 'ES', pref: null, category: 'sight', status: 'want', wants: { [a]: true, [b]: true } }),
  ];
  // サンプルの旅行プラン（3週間後の1泊2日）
  const d = new Date();
  d.setDate(d.getDate() + 21);
  const ymd = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const start = ymd(d);
  d.setDate(d.getDate() + 1);
  const end = ymd(d);
  const hakodate = state.spots.find((x) => x.name === '函館の夜景')!;
  const it = (p: Partial<PlanItem> & Pick<PlanItem, 'title' | 'kind'>, day: number | null, order: number): PlanItem => ({
    id: uid(), day, order, spotId: null, time: '', note: '', booking: '', transport: '', minutes: null, by: a, ...p,
  });
  state.plans = [
    {
      id: uid(),
      title: '冬の函館 夜景旅',
      emoji: '❄️',
      startDate: start,
      endDate: end,
      regions: ['JP-01'],
      memo: '目標：夜景と朝市の海鮮丼！',
      items: [
        it({ kind: 'move', title: '羽田 → 函館空港', time: '09:30', booking: 'JAL 581 / 予約番号 ABC123', transport: 'bus', minutes: 20 }, 0, 1),
        it({ kind: 'stay', title: 'ホテルにチェックイン', time: '15:00', transport: 'walk', minutes: 15 }, 0, 2),
        it({ kind: 'spot', title: hakodate.name, spotId: hakodate.id, time: '17:30', note: 'ロープウェイは混むので早めに' }, 0, 3),
        it({ kind: 'food', title: '函館朝市で海鮮丼', time: '08:00' }, 1, 1),
        it({ kind: 'custom', title: '赤レンガ倉庫でおみやげ' }, null, 1),
      ],
      checklist: [
        { id: uid(), text: 'カイロ', owner: null, done: false },
        { id: uid(), text: 'モバイルバッテリー', owner: a, done: true },
        { id: uid(), text: '手袋', owner: b, done: false },
      ],
      expenses: [
        { id: uid(), title: '航空券', amount: 48000, paidBy: a },
        { id: uid(), title: 'ホテル', amount: 22000, paidBy: b },
      ],
      recorded: false,
      createdBy: a,
      createdAt: now,
      updatedBy: b,
      updatedAt: now - 5 * 60 * 1000,
    },
  ];
  await persist();
}

export async function resetDemo() {
  await load();
  for (const p of state.photos) await del('demo:photo:' + p.id);
  state.spots = [];
  state.photos = [];
  state.plans = [];
  await persist();
}
