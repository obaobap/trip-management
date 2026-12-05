// データ保存層（IndexedDB）。
// 将来 Firebase に移すときは、このファイルの公開関数を同じ形で差し替える。

const DB_NAME = 'trip-management';
const DB_VERSION = 2;
let dbPromise;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (e) => {
      const db = req.result;
      if (e.oldVersion < 1) {
        db.createObjectStore('trips', { keyPath: 'id' });
        const places = db.createObjectStore('places', { keyPath: 'id' });
        places.createIndex('tripId', 'tripId');
        const photos = db.createObjectStore('photos', { keyPath: 'id' });
        photos.createIndex('placeId', 'placeId');
        db.createObjectStore('meta', { keyPath: 'key' });
      }
      if (e.oldVersion < 2) {
        // 旅程（時間フロー）の予定
        const plans = db.createObjectStore('plans', { keyPath: 'id' });
        plans.createIndex('tripId', 'tripId');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

const reqToPromise = (r) => new Promise((res, rej) => {
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
const txDone = (t) => new Promise((res, rej) => {
  t.oncomplete = () => res();
  t.onerror = () => rej(t.error);
  t.onabort = () => rej(t.error);
});

async function getAll(store, index, value) {
  const db = await openDb();
  const s = db.transaction(store).objectStore(store);
  return reqToPromise(index ? s.index(index).getAll(value) : s.getAll());
}
async function get(store, key) {
  const db = await openDb();
  return reqToPromise(db.transaction(store).objectStore(store).get(key));
}
async function put(store, value) {
  const db = await openDb();
  const t = db.transaction(store, 'readwrite');
  t.objectStore(store).put(value);
  await txDone(t);
  return value;
}
async function remove(store, key) {
  const db = await openDb();
  const t = db.transaction(store, 'readwrite');
  t.objectStore(store).delete(key);
  await txDone(t);
}

export function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// ---- 旅行 ----
export async function listTrips() {
  const trips = await getAll('trips');
  return trips.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}
export const saveTrip = (trip) => put('trips', { ...trip, updatedAt: Date.now() });
export async function deleteTrip(tripId) {
  const places = await listPlaces(tripId);
  for (const p of places) await deletePlace(p.id);
  const plans = await listPlans(tripId);
  for (const pl of plans) await remove('plans', pl.id);
  await remove('trips', tripId);
}

// ---- 場所 ----
export async function listPlaces(tripId) {
  const places = await getAll('places', 'tripId', tripId);
  return places.sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
}
export const savePlace = (place) => put('places', { ...place, updatedAt: Date.now() });
export async function deletePlace(placeId) {
  const photos = await listPhotos(placeId);
  for (const ph of photos) await remove('photos', ph.id);
  await remove('places', placeId);
}

// ---- 予定（旅程） ----
// 日付 → 開始時刻 → 作成順に並べる（日付・時刻が空のものは後ろ）
export async function listPlans(tripId) {
  const plans = await getAll('plans', 'tripId', tripId);
  const k = (v) => v || '~';
  return plans.sort((a, b) => k(a.date).localeCompare(k(b.date))
    || k(a.start).localeCompare(k(b.start))
    || (a.createdAt || 0) - (b.createdAt || 0));
}
export const savePlan = (plan) => put('plans', { ...plan, updatedAt: Date.now() });
export const deletePlan = (planId) => remove('plans', planId);

// ---- 写真 ----
export const listPhotos = async (placeId) =>
  (await getAll('photos', 'placeId', placeId)).sort((a, b) => a.createdAt - b.createdAt);
export const addPhoto = (placeId, blob) =>
  put('photos', { id: uid(), placeId, blob, createdAt: Date.now() });
export const deletePhoto = (id) => remove('photos', id);

// ---- 設定など ----
export const getMeta = async (key) => (await get('meta', key))?.value;
export const setMeta = (key, value) => put('meta', { key, value });

// ---- バックアップ ----
const blobToDataUrl = (blob) => new Promise((res, rej) => {
  const fr = new FileReader();
  fr.onload = () => res(fr.result);
  fr.onerror = () => rej(fr.error);
  fr.readAsDataURL(blob);
});

export async function exportAll() {
  const trips = await getAll('trips');
  const places = await getAll('places');
  const photos = await getAll('photos');
  const plans = await getAll('plans');
  const photoData = [];
  for (const p of photos) {
    photoData.push({ id: p.id, placeId: p.placeId, createdAt: p.createdAt, dataUrl: await blobToDataUrl(p.blob) });
  }
  return { app: 'trip-management', version: 2, exportedAt: new Date().toISOString(), trips, places, plans, photos: photoData };
}

export async function importAll(data) {
  if (!data || data.app !== 'trip-management') throw new Error('このアプリのバックアップファイルではありません');
  const db = await openDb();
  const stores = ['trips', 'places', 'plans', 'photos'];
  const t = db.transaction(stores, 'readwrite');
  stores.forEach((s) => t.objectStore(s).clear());
  await txDone(t);
  for (const trip of data.trips || []) await put('trips', trip);
  for (const place of data.places || []) await put('places', place);
  for (const plan of data.plans || []) await put('plans', plan);
  for (const ph of data.photos || []) {
    const blob = await (await fetch(ph.dataUrl)).blob();
    await put('photos', { id: ph.id, placeId: ph.placeId, createdAt: ph.createdAt, blob });
  }
}
