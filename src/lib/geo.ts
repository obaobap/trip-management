import countries from 'i18n-iso-countries';
import ja from 'i18n-iso-countries/langs/ja.json';
import type { Category } from './types';

countries.registerLocale(ja);

export interface Pref {
  code: string;
  name: string; // 例: 東京都
  short: string; // 例: 東京
  region: RegionKey;
}

export type RegionKey = 'hokkaido-tohoku' | 'kanto' | 'chubu' | 'kinki' | 'chugoku-shikoku' | 'kyushu-okinawa';

export const REGIONS: { key: RegionKey; name: string; ink: string }[] = [
  { key: 'hokkaido-tohoku', name: '北海道・東北', ink: '#2f5d8a' },
  { key: 'kanto', name: '関東', ink: '#c8381f' },
  { key: 'chubu', name: '中部', ink: '#2e7d5b' },
  { key: 'kinki', name: '近畿', ink: '#7a3f8f' },
  { key: 'chugoku-shikoku', name: '中国・四国', ink: '#b5651d' },
  { key: 'kyushu-okinawa', name: '九州・沖縄', ink: '#0f7f8c' },
];

const SHORTS = [
  '北海道', '青森', '岩手', '宮城', '秋田', '山形', '福島', '茨城', '栃木', '群馬', '埼玉', '千葉', '東京', '神奈川',
  '新潟', '富山', '石川', '福井', '山梨', '長野', '岐阜', '静岡', '愛知', '三重', '滋賀', '京都', '大阪', '兵庫',
  '奈良', '和歌山', '鳥取', '島根', '岡山', '広島', '山口', '徳島', '香川', '愛媛', '高知', '福岡', '佐賀', '長崎',
  '熊本', '大分', '宮崎', '鹿児島', '沖縄',
];

function regionOf(n: number): RegionKey {
  if (n <= 7) return 'hokkaido-tohoku';
  if (n <= 14) return 'kanto';
  if (n <= 23) return 'chubu';
  if (n <= 30) return 'kinki';
  if (n <= 39) return 'chugoku-shikoku';
  return 'kyushu-okinawa';
}

export const PREFS: Pref[] = SHORTS.map((short, i) => {
  const n = i + 1;
  const code = String(n).padStart(2, '0');
  const name = short === '北海道' ? short : short === '東京' ? '東京都' : short === '京都' || short === '大阪' ? short + '府' : short + '県';
  return { code, name, short, region: regionOf(n) };
});

export const PREF_BY_CODE: Record<string, Pref> = Object.fromEntries(PREFS.map((p) => [p.code, p]));

export function countryName(code: string): string {
  return countries.getName(code, 'ja') ?? code;
}

/** 国の選択肢（日本を先頭、残りは五十音順） */
export const COUNTRY_OPTIONS: { code: string; name: string }[] = (() => {
  const names = countries.getNames('ja', { select: 'official' });
  const list = Object.entries(names)
    .filter(([c]) => c !== 'JP' && c !== 'AQ')
    .map(([code, name]) => ({ code, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'ja'));
  return [{ code: 'JP', name: '日本' }, ...list];
})();

export const CATEGORIES: { key: Category; label: string; icon: string }[] = [
  { key: 'sight', label: '観光', icon: '⛩' },
  { key: 'food', label: 'グルメ', icon: '🍜' },
  { key: 'onsen', label: '温泉', icon: '♨' },
  { key: 'nature', label: '自然', icon: '⛰' },
  { key: 'stay', label: '宿', icon: '🛏' },
  { key: 'activity', label: 'アクティビティ', icon: '🎡' },
  { key: 'other', label: 'その他', icon: '📍' },
];
export const CATEGORY_BY_KEY = Object.fromEntries(CATEGORIES.map((c) => [c.key, c])) as Record<Category, (typeof CATEGORIES)[number]>;

/** スポットがどの「スタンプ地域」に属するか（日本＝都道府県、海外＝国） */
export function regionKeyOf(s: { country: string; pref: string | null }): string {
  return s.country === 'JP' && s.pref ? `JP-${s.pref}` : s.country;
}

export function regionLabel(s: { country: string; pref: string | null }): string {
  if (s.country === 'JP') return s.pref ? PREF_BY_CODE[s.pref]?.name ?? '日本' : '日本';
  return countryName(s.country);
}
