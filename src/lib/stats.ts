import type { Photo, Spot } from './types';
import { regionKeyOf } from './geo';

export interface RegionStat {
  key: string; // 'JP-13' または 'TW'
  visited: number;
  want: number;
  firstVisit: string | null;
  coverThumb: string | null;
}

export function computeRegions(spots: Spot[], photos: Photo[]): Map<string, RegionStat> {
  const map = new Map<string, RegionStat>();
  const firstPhotoBySpot = new Map<string, Photo>();
  [...photos].sort((a, b) => a.createdAt - b.createdAt).forEach((p) => {
    if (!firstPhotoBySpot.has(p.spotId)) firstPhotoBySpot.set(p.spotId, p);
  });
  const visitedSorted = [...spots].sort((a, b) => (a.visitedAt ?? '9').localeCompare(b.visitedAt ?? '9'));
  for (const s of visitedSorted) {
    const key = regionKeyOf(s);
    const r = map.get(key) ?? { key, visited: 0, want: 0, firstVisit: null, coverThumb: null };
    if (s.status === 'visited') {
      r.visited++;
      if (!r.firstVisit && s.visitedAt) r.firstVisit = s.visitedAt;
      if (!r.coverThumb && firstPhotoBySpot.has(s.id)) r.coverThumb = firstPhotoBySpot.get(s.id)!.thumb;
    } else r.want++;
    map.set(key, r);
  }
  // 日本全体（世界地図用）
  const jp = spots.filter((s) => s.country === 'JP');
  if (jp.length) {
    const v = jp.filter((s) => s.status === 'visited');
    map.set('JP', {
      key: 'JP',
      visited: v.length,
      want: jp.length - v.length,
      firstVisit: v.map((s) => s.visitedAt ?? '').filter(Boolean).sort()[0] ?? null,
      coverThumb: null,
    });
  }
  return map;
}

export function avgStars(s: Spot): number | null {
  const vals = Object.values(s.ratings ?? {}).map((r) => r.stars).filter((n) => n > 0);
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

export function formatDate(d: string | null): string {
  if (!d) return '';
  const [y, m, dd] = d.split('-');
  return `${y}.${Number(m)}.${Number(dd)}`;
}

export function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
