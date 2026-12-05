// 場所検索（OpenStreetMap の Nominatim を使用。APIキー不要）
// 利用規約: 1秒に1回まで・入力途中の自動検索は禁止・出典表示が必要
// https://operations.osmfoundation.org/policies/nominatim/

let lastRequest = 0;

export async function searchPlaces(query) {
  const wait = 1100 - (Date.now() - lastRequest);
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastRequest = Date.now();

  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.search = new URLSearchParams({
    q: query,
    format: 'jsonv2',
    limit: '10',
    addressdetails: '1',
    namedetails: '1',
    'accept-language': 'ja,en',
  });
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`検索に失敗しました（${res.status}）`);
  const data = await res.json();
  return data.map((r) => ({
    osmId: `${r.osm_type}/${r.osm_id}`,
    name: r.namedetails?.['name:ja'] || r.name || r.display_name.split(',')[0],
    displayName: r.display_name,
    lat: Number(r.lat),
    lng: Number(r.lon),
    category: guessCategory(r.category, r.type),
  }));
}

const FOOD = ['restaurant', 'cafe', 'fast_food', 'bar', 'pub', 'food_court', 'ice_cream', 'biergarten'];
const STAY = ['hotel', 'hostel', 'guest_house', 'apartment', 'chalet', 'motel', 'alpine_hut', 'camp_site'];

export function guessCategory(cls, type) {
  if (cls === 'amenity' && FOOD.includes(type)) return 'food';
  if (cls === 'tourism' && STAY.includes(type)) return 'stay';
  if (cls === 'shop') return 'shop';
  if (cls === 'railway' || cls === 'public_transport') return 'station';
  if (['tourism', 'historic', 'natural', 'leisure', 'mountain_pass', 'waterway'].includes(cls)) return 'sight';
  if (cls === 'man_made' && type === 'bridge') return 'sight';
  if (cls === 'place' || cls === 'boundary') return 'city';
  return 'other';
}
