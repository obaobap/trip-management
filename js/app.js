import * as db from './db.js';
import { seedIfNeeded } from './seed.js';
import { searchPlaces } from './search.js';

const CATEGORIES = {
  sight: { label: '観光地', icon: '🏔️' },
  city: { label: '街', icon: '🏙️' },
  food: { label: 'グルメ', icon: '🍽️' },
  shop: { label: '買い物', icon: '🛍️' },
  stay: { label: '宿', icon: '🏨' },
  station: { label: '駅', icon: '🚉' },
  other: { label: 'その他', icon: '📍' },
};
const STAMP_COLORS = ['#b8322a', '#2f6f9f', '#2f8f5b', '#8a4fb0', '#c27417', '#1d7f7a'];

const state = {
  trips: [],
  tripId: null,
  places: [],
  view: 'trip',
  filter: 'all',
  query: '',
  results: [],
  searching: false,
  searchError: '',
};

const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cat = (key) => CATEGORIES[key] || CATEGORIES.other;
const currentTrip = () => state.trips.find((t) => t.id === state.tripId);
const today = () => new Date().toISOString().slice(0, 10);
const stars = (n) => '★'.repeat(n) + '☆'.repeat(5 - n);
const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7);

// ---------- 起動 ----------
async function init() {
  try {
    await seedIfNeeded();
  } catch (e) {
    console.error(e);
  }
  state.trips = await db.listTrips();
  const last = await db.getMeta('currentTripId');
  state.tripId = state.trips.find((t) => t.id === last)?.id ?? state.trips[0]?.id ?? null;
  await loadPlaces();

  document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => show(b.dataset.view)));
  $('#trip-select').addEventListener('change', onTripSelect);
  $('#view').addEventListener('click', onViewClick);
  $('#view').addEventListener('submit', onViewSubmit);
  $('#sheet').addEventListener('click', (e) => { if (e.target.id === 'sheet') closeSheet(); });
  const setHeadH = () => document.documentElement.style.setProperty('--head-h', `${$('.app-head').offsetHeight}px`);
  setHeadH();
  window.addEventListener('resize', setHeadH);

  renderTripSelect();
  show('trip');

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {});
}

async function loadPlaces() {
  state.places = state.tripId ? await db.listPlaces(state.tripId) : [];
}

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { el.hidden = true; }, 2200);
}

// ---------- ヘッダー（旅行の切り替え） ----------
function renderTripSelect() {
  const sel = $('#trip-select');
  sel.innerHTML = state.trips.map((t) => `<option value="${esc(t.id)}">${esc(t.name)}</option>`).join('')
    + '<option value="__new">＋ 新しい旅行</option>';
  if (state.tripId) sel.value = state.tripId;
}

async function onTripSelect(e) {
  const v = e.target.value;
  if (v === '__new') {
    await createTrip();
    return;
  }
  await switchTrip(v);
}

async function switchTrip(id) {
  state.tripId = id;
  mapFitted = false;
  await db.setMeta('currentTripId', id);
  await loadPlaces();
  renderTripSelect();
  rerender();
}

async function createTrip() {
  const name = prompt('旅行の名前を入力してください（例：タイ旅行）');
  if (!name?.trim()) { renderTripSelect(); return; }
  const trip = { id: db.uid(), name: name.trim(), startDate: '', endDate: '', memo: '', legs: [], regions: [], createdAt: Date.now() };
  await db.saveTrip(trip);
  state.trips = await db.listTrips();
  await switchTrip(trip.id);
  show('trip');
  toast('旅行を作成しました');
}

// ---------- 画面切り替え ----------
function show(view) {
  state.view = view;
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  const isMap = view === 'map';
  $('#map-wrap').hidden = !isMap;
  $('#view').hidden = isMap;
  rerender();
  if (!isMap) window.scrollTo(0, 0);
}

function rerender(opts) {
  if (state.view === 'trip') renderTrip();
  else if (state.view === 'map') renderMap(opts);
  else if (state.view === 'search') renderSearch();
  else if (state.view === 'stamps') renderStamps();
}

// ---------- 旅行タブ ----------
function emptyTripHtml() {
  return `<section class="card empty"><p>旅行がまだありません</p><button class="btn primary" data-act="new-trip">旅行を作成</button></section>`;
}

function legSwatch(leg) {
  return `<svg class="leg-swatch" viewBox="0 0 36 8" aria-hidden="true"><line x1="2" y1="4" x2="34" y2="4" stroke="${esc(leg.color)}" stroke-width="4" stroke-linecap="round" ${leg.dash ? `stroke-dasharray="${esc(leg.dash)}"` : ''}/></svg>`;
}

function placeItem(p) {
  const c = cat(p.category);
  return `<li data-place="${esc(p.id)}">
    <span class="cat-icon" aria-hidden="true">${c.icon}</span>
    <div class="pl-main"><b>${esc(p.name)}</b><span class="small muted">${c.label}${p.rating ? ` · <span class="stars-inline">${stars(p.rating)}</span>` : ''}${p.lat == null ? ' · 位置未設定' : ''}</span></div>
    <span class="badge ${p.status}">${p.status === 'visited' ? '行った' : '行きたい'}</span>
  </li>`;
}

function renderTrip() {
  const view = $('#view');
  const t = currentTrip();
  if (!t) { view.innerHTML = emptyTripHtml(); return; }
  const places = state.places;
  const visited = places.filter((p) => p.status === 'visited').length;
  const pct = places.length ? Math.round((visited / places.length) * 100) : 0;
  const shown = places.filter((p) => state.filter === 'all' || p.status === state.filter);
  const dates = t.startDate || t.endDate ? `${t.startDate || '?'} 〜 ${t.endDate || '?'}` : '日程未定';
  const chip = (key, label) => `<button class="chip ${state.filter === key ? 'on' : ''}" data-filter="${key}">${label}</button>`;

  view.innerHTML = `
    <section class="card trip-head">
      <div class="row-between"><h1>${esc(t.name)}</h1><button class="icon-btn" data-act="edit-trip" aria-label="旅行を編集">✎</button></div>
      <p class="muted small">${esc(dates)}</p>
      <div class="progress" aria-hidden="true"><div class="bar" style="width:${pct}%"></div></div>
      <p class="small muted">行った場所 ${visited} / ${places.length}</p>
      ${t.memo ? `<p class="memo">${esc(t.memo)}</p>` : ''}
    </section>

    ${t.legs?.length ? `
    <section class="card">
      <div class="row-between"><h2>移動ルート</h2><button class="btn small" data-act="show-map">地図で見る</button></div>
      <ol class="leg-list">
        ${t.legs.map((l) => `<li class="${l.reference ? 'ref' : ''}">${legSwatch(l)}<div><b>${esc(l.from)} → ${esc(l.to)}</b>${l.note ? `<p class="small muted">${esc(l.note)}</p>` : ''}</div></li>`).join('')}
      </ol>
    </section>` : ''}

    <section class="card">
      <div class="row-between"><h2>場所</h2><button class="btn small primary" data-act="go-search">＋ 検索して追加</button></div>
      <div class="chips">${chip('all', 'すべて')}${chip('want', '行きたい')}${chip('visited', '行った')}</div>
      ${shown.length ? `<ul class="place-list">${shown.map(placeItem).join('')}</ul>` : '<p class="muted small">まだ場所がありません。検索タブか、地図をタップして追加できます。</p>'}
    </section>

    ${t.regions?.length ? `
    <section class="card">
      <h2>地域メモ</h2>
      ${t.regions.map((r) => `<details class="region"><summary>${esc(r.name)}</summary><p>${esc(r.body)}</p></details>`).join('')}
    </section>` : ''}

    <section class="card">
      <h2>データ</h2>
      <p class="small muted">データはこの端末の中に保存されます。機種変更や共有の前に書き出してください。</p>
      <div class="btn-row">
        <button class="btn" data-act="export">書き出し</button>
        <label class="btn">読み込み<input type="file" accept="application/json,.json" hidden id="import-file"></label>
        <button class="btn danger" data-act="delete-trip">この旅行を削除</button>
      </div>
    </section>`;

  $('#import-file').addEventListener('change', onImport);
}

// ---------- 旅行の編集 ----------
function editTrip() {
  const t = currentTrip();
  openSheet(`
    <div class="sheet-head"><h2>旅行を編集</h2><button class="icon-btn" data-close aria-label="閉じる">✕</button></div>
    <label class="field">名前<input id="t-name" value="${esc(t.name)}"></label>
    <div class="two-col">
      <label class="field">出発日<input type="date" id="t-start" value="${esc(t.startDate)}"></label>
      <label class="field">帰着日<input type="date" id="t-end" value="${esc(t.endDate)}"></label>
    </div>
    <label class="field">メモ<textarea id="t-memo" rows="4">${esc(t.memo)}</textarea></label>
    <button class="btn primary wide" id="t-save">保存</button>`);
  $('#t-save').addEventListener('click', async () => {
    const updated = { ...t, name: $('#t-name').value.trim() || t.name, startDate: $('#t-start').value, endDate: $('#t-end').value, memo: $('#t-memo').value };
    await db.saveTrip(updated);
    state.trips = await db.listTrips();
    renderTripSelect();
    closeSheet();
    rerender();
    toast('保存しました');
  });
}

async function deleteCurrentTrip() {
  const t = currentTrip();
  if (!t || !confirm(`「${t.name}」と、その中の場所・写真をすべて削除します。元に戻せません。よろしいですか？`)) return;
  await db.deleteTrip(t.id);
  state.trips = await db.listTrips();
  state.tripId = state.trips[0]?.id ?? null;
  await db.setMeta('currentTripId', state.tripId);
  await loadPlaces();
  renderTripSelect();
  rerender();
  toast('削除しました');
}

// ---------- バックアップ ----------
async function exportData() {
  const data = await db.exportAll();
  const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `trip-backup-${today()}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function onImport(e) {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  if (!confirm('今あるデータをすべて、このファイルの内容に置き換えます。よろしいですか？')) return;
  try {
    await db.importAll(JSON.parse(await file.text()));
    state.trips = await db.listTrips();
    state.tripId = state.trips[0]?.id ?? null;
    await db.setMeta('currentTripId', state.tripId);
    await loadPlaces();
    renderTripSelect();
    rerender();
    toast('読み込みました');
  } catch (err) {
    alert(`読み込めませんでした：${err.message}`);
  }
}

// ---------- 場所の詳細シート ----------
async function addPlace(data) {
  if (!state.tripId) { alert('先に旅行を作成してください'); return null; }
  const p = {
    id: db.uid(), tripId: state.tripId, name: data.name, category: data.category || 'other',
    lat: data.lat ?? null, lng: data.lng ?? null, address: data.address || '', note: '',
    status: 'want', rating: 0, visitedAt: '', source: data.source || 'manual', osmId: data.osmId || '',
    createdAt: Date.now(),
  };
  await db.savePlace(p);
  state.places.push(p);
  return p;
}

async function updatePlace(p, changes) {
  Object.assign(p, changes);
  await db.savePlace(p);
}

let photoUrls = [];
function revokePhotoUrls() { photoUrls.forEach(URL.revokeObjectURL); photoUrls = []; }

async function openPlace(id) {
  const p = state.places.find((x) => x.id === id);
  if (!p) return;
  const catOptions = Object.entries(CATEGORIES).map(([k, v]) => `<option value="${k}" ${p.category === k ? 'selected' : ''}>${v.icon} ${v.label}</option>`).join('');
  openSheet(`
    <div class="sheet-head"><input class="title-input" id="p-name" value="${esc(p.name)}" aria-label="名前"><button class="icon-btn" data-close aria-label="閉じる">✕</button></div>
    <div class="seg" role="group" aria-label="状態">
      <button data-status="want" class="${p.status === 'want' ? 'on' : ''}">行きたい</button>
      <button data-status="visited" class="${p.status === 'visited' ? 'on' : ''}">行った</button>
    </div>
    <label class="field" id="p-date-wrap" ${p.status === 'visited' ? '' : 'hidden'}>行った日<input type="date" id="p-date" value="${esc(p.visitedAt)}"></label>
    <div class="field">評価
      <div class="stars" id="p-stars">${[1, 2, 3, 4, 5].map((n) => `<button data-star="${n}" class="${n <= p.rating ? 'on' : ''}" aria-label="${n}つ星">★</button>`).join('')}</div>
    </div>
    <label class="field">カテゴリ<select id="p-cat">${catOptions}</select></label>
    <label class="field">メモ<textarea id="p-note" rows="4" placeholder="行きたい理由、営業時間、感想など">${esc(p.note)}</textarea></label>
    <div class="field">写真
      <div class="photo-grid" id="p-photos"></div>
      <label class="btn">📷 写真を追加<input type="file" accept="image/*" multiple hidden id="p-file"></label>
    </div>
    ${p.address ? `<p class="small muted">${esc(p.address)}</p>` : ''}
    <div class="btn-row">
      ${p.lat != null ? `<button class="btn" data-act="place-map">地図で見る</button>
      <a class="btn" href="https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lng}" target="_blank" rel="noopener">Googleマップ</a>` : ''}
      <button class="btn danger" data-act="place-delete">削除</button>
    </div>`, () => { revokePhotoUrls(); rerender(); });

  const body = $('#sheet-body');
  let noteTimer;
  $('#p-name').addEventListener('change', (e) => updatePlace(p, { name: e.target.value.trim() || p.name }));
  $('#p-cat').addEventListener('change', (e) => updatePlace(p, { category: e.target.value }));
  $('#p-date').addEventListener('change', (e) => updatePlace(p, { visitedAt: e.target.value }));
  $('#p-note').addEventListener('input', (e) => {
    clearTimeout(noteTimer);
    noteTimer = setTimeout(() => updatePlace(p, { note: e.target.value }), 400);
  });
  $('#p-file').addEventListener('change', async (e) => {
    const files = [...e.target.files];
    e.target.value = '';
    for (const f of files) {
      try {
        await db.addPhoto(p.id, await resizeImage(f));
      } catch (err) {
        alert(`写真を追加できませんでした：${err.message}`);
      }
    }
    renderPhotos(p.id);
  });
  body.addEventListener('click', async (e) => {
    const st = e.target.closest('[data-status]');
    if (st) {
      const status = st.dataset.status;
      const changes = { status };
      if (status === 'visited' && !p.visitedAt) changes.visitedAt = today();
      await updatePlace(p, changes);
      body.querySelectorAll('[data-status]').forEach((b) => b.classList.toggle('on', b.dataset.status === status));
      $('#p-date-wrap').hidden = status !== 'visited';
      $('#p-date').value = p.visitedAt;
      if (status === 'visited') toast('スタンプを押しました！');
      return;
    }
    const star = e.target.closest('[data-star]');
    if (star) {
      const n = Number(star.dataset.star);
      const rating = p.rating === n ? 0 : n;
      await updatePlace(p, { rating });
      body.querySelectorAll('[data-star]').forEach((b) => b.classList.toggle('on', Number(b.dataset.star) <= rating));
      return;
    }
    const delPhoto = e.target.closest('[data-photo-del]');
    if (delPhoto) {
      if (confirm('この写真を削除しますか？')) {
        await db.deletePhoto(delPhoto.dataset.photoDel);
        renderPhotos(p.id);
      }
      return;
    }
    const img = e.target.closest('[data-photo-view]');
    if (img) { openLightbox(img.src); return; }
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'place-map') {
      closeSheet(false);
      focusOnMap([p.lat, p.lng]);
    } else if (act === 'place-delete') {
      if (!confirm(`「${p.name}」と写真を削除します。元に戻せません。よろしいですか？`)) return;
      await db.deletePlace(p.id);
      state.places = state.places.filter((x) => x.id !== p.id);
      closeSheet();
      toast('削除しました');
    }
  });
  renderPhotos(p.id);
}

async function renderPhotos(placeId) {
  const wrap = $('#p-photos');
  if (!wrap) return;
  revokePhotoUrls();
  const photos = await db.listPhotos(placeId);
  wrap.innerHTML = photos.map((ph) => {
    const url = URL.createObjectURL(ph.blob);
    photoUrls.push(url);
    return `<div class="photo"><img src="${url}" alt="" data-photo-view><button class="photo-del" data-photo-del="${esc(ph.id)}" aria-label="写真を削除">✕</button></div>`;
  }).join('') || '<p class="small muted">まだ写真はありません</p>';
}

function resizeImage(file, max = 1600) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('画像の変換に失敗しました'))), 'image/jpeg', 0.82);
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('この画像形式は読み込めません')); };
    img.src = url;
  });
}

function openLightbox(src) {
  const box = document.createElement('div');
  box.className = 'lightbox';
  box.innerHTML = `<img src="${src}" alt="">`;
  box.addEventListener('click', () => box.remove());
  document.body.appendChild(box);
}

// ---------- シート（下から出るパネル） ----------
let onSheetClose = null;
function openSheet(html, onClose) {
  $('#sheet-body').innerHTML = html;
  $('#sheet').hidden = false;
  document.body.classList.add('no-scroll');
  onSheetClose = onClose || null;
  $('#sheet-body').querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeSheet()));
}
function closeSheet(runCallback = true) {
  $('#sheet').hidden = true;
  document.body.classList.remove('no-scroll');
  const cb = onSheetClose;
  onSheetClose = null;
  $('#sheet-body').innerHTML = '';
  if (cb && runCallback) cb();
  else revokePhotoUrls();
}

// ---------- 地図タブ ----------
let map;
let layer;
let mapFitted = false;

function ensureMap() {
  if (map) return true;
  if (!window.L) {
    $('#map').innerHTML = '<p class="map-error">地図を読み込めませんでした。インターネット接続を確認してください。</p>';
    return false;
  }
  map = L.map('map', { zoomControl: true }).setView([46.8, 8.2], 7);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  }).addTo(map);
  layer = L.layerGroup().addTo(map);
  map.on('click', (e) => showAddPopup(e.latlng.lat, e.latlng.lng));
  return true;
}

function showAddPopup(lat, lng, preset) {
  const el = document.createElement('div');
  el.className = 'popup-add';
  el.innerHTML = preset
    ? `<b>${esc(preset.name)}</b><p class="small muted">${esc(preset.displayName || '')}</p><button class="btn primary small">行きたい場所に追加</button>`
    : '<p class="small">ここを場所として追加しますか？</p><button class="btn primary small">追加する</button>';
  el.querySelector('button').addEventListener('click', async () => {
    let data = preset;
    if (!data) {
      const name = prompt('場所の名前を入力してください');
      if (!name?.trim()) return;
      data = { name: name.trim(), lat, lng, category: 'other', source: 'map' };
    }
    const p = await addPlace({ ...data, address: data.displayName || '' });
    if (!p) return;
    map.closePopup();
    toast(`「${p.name}」を追加しました`);
    renderMap({ keepView: true });
  });
  L.popup().setLatLng([lat, lng]).setContent(el).openOn(map);
}

function pinIcon(p) {
  return L.divIcon({
    className: 'pin-wrap',
    html: `<div class="pin ${p.status}"><span>${cat(p.category).icon}</span></div>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

function renderMap(opts = {}) {
  if (!ensureMap()) return;
  const t = currentTrip();
  layer.clearLayers();
  const bounds = [];
  (t?.legs || []).forEach((leg) => {
    L.polyline(leg.path, { color: leg.color, weight: leg.reference ? 2.5 : 4, opacity: leg.reference ? 0.6 : 0.95, dashArray: leg.dash || null })
      .bindTooltip(`${leg.from} → ${leg.to}`, { sticky: true })
      .addTo(layer);
    if (!leg.reference) bounds.push(...leg.path);
  });
  state.places.forEach((p) => {
    if (p.lat == null) return;
    L.marker([p.lat, p.lng], { icon: pinIcon(p) })
      .bindTooltip(esc(p.name), { direction: 'top', offset: [0, -14] })
      .on('click', (e) => { L.DomEvent.stopPropagation(e); openPlace(p.id); })
      .addTo(layer);
    bounds.push([p.lat, p.lng]);
  });

  const legend = $('#map-legend');
  const legs = (t?.legs || []).filter((l) => !l.reference);
  legend.innerHTML = `${legs.map((l) => `<div class="lg-row">${legSwatch(l)}<span>${esc(l.from)} → ${esc(l.to)}</span></div>`).join('')}
    <div class="lg-row"><span class="dot want"></span><span>行きたい</span><span class="dot visited"></span><span>行った</span></div>
    <div class="lg-hint">地図をタップすると場所を追加できます</div>`;

  requestAnimationFrame(() => {
    map.invalidateSize();
    if (opts.temp) {
      const r = opts.temp;
      L.circleMarker([r.lat, r.lng], { radius: 10, color: '#b8322a', weight: 3, fillOpacity: 0.2 }).addTo(layer);
      map.setView([r.lat, r.lng], 14);
      showAddPopup(r.lat, r.lng, r);
    } else if (opts.focus) {
      map.setView(opts.focus, 14);
    } else if (!opts.keepView && (!mapFitted || opts.refit) && bounds.length) {
      map.fitBounds(bounds, { padding: [30, 30] });
      mapFitted = true;
    }
  });
}

function focusOnMap(latlng) {
  state.view = 'map';
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.view === 'map'));
  $('#map-wrap').hidden = false;
  $('#view').hidden = true;
  renderMap({ focus: latlng });
}

// ---------- 検索タブ ----------
function renderSearch() {
  const t = currentTrip();
  const added = new Set(state.places.map((p) => p.osmId).filter(Boolean));
  $('#view').innerHTML = `
    <section class="card">
      <h2>場所を検索</h2>
      <form id="search-form" class="search-form">
        <input type="search" id="q" value="${esc(state.query)}" placeholder="例：ゴルナーグラート、Zermatt restaurant" enterkeyhint="search" autocomplete="off">
        <button class="btn primary" ${state.searching ? 'disabled' : ''}>${state.searching ? '検索中…' : '検索'}</button>
      </form>
      <p class="small muted">追加先：${t ? esc(t.name) : '（旅行がありません）'}。日本語で見つからないときは英語や現地の言葉で試してください。</p>
    </section>
    ${state.searchError ? `<p class="error">${esc(state.searchError)}</p>` : ''}
    ${state.results.length ? `<ul class="result-list">${state.results.map((r, i) => `
      <li>
        <span class="cat-icon" aria-hidden="true">${cat(r.category).icon}</span>
        <div class="pl-main"><b>${esc(r.name)}</b><span class="small muted">${esc(r.displayName)}</span></div>
        <div class="res-actions">
          <button class="btn small" data-res-map="${i}">地図</button>
          ${added.has(r.osmId) ? '<span class="small muted">追加済み</span>' : `<button class="btn small primary" data-res-add="${i}">追加</button>`}
        </div>
      </li>`).join('')}</ul>` : ''}
    <p class="attrib">検索データ © OpenStreetMap contributors（Nominatim）</p>`;
}

async function runSearch(q) {
  state.query = q;
  if (!q) return;
  state.searching = true;
  state.searchError = '';
  renderSearch();
  try {
    state.results = await searchPlaces(q);
    if (!state.results.length) state.searchError = '見つかりませんでした。別の言葉で試してください。';
  } catch (err) {
    state.results = [];
    state.searchError = navigator.onLine ? err.message : 'オフラインのため検索できません。';
  }
  state.searching = false;
  if (state.view === 'search') renderSearch();
}

// ---------- スタンプ帳タブ ----------
function renderStamps() {
  const t = currentTrip();
  if (!t) { $('#view').innerHTML = emptyTripHtml(); return; }
  const visited = state.places.filter((p) => p.status === 'visited')
    .sort((a, b) => (a.visitedAt || '').localeCompare(b.visitedAt || ''));
  const want = state.places.filter((p) => p.status !== 'visited');
  const stamp = (p) => {
    const h = Math.abs(hash(p.id));
    const rot = (h % 25) - 12;
    const color = STAMP_COLORS[h % STAMP_COLORS.length];
    return `<button class="stamp" data-place="${esc(p.id)}" style="--rot:${rot}deg;--c:${color}">
      <span class="st-icon">${cat(p.category).icon}</span>
      <span class="st-name">${esc(p.name)}</span>
      <span class="st-date">${esc((p.visitedAt || '').replaceAll('-', '.'))}</span>
    </button>`;
  };
  const blank = (p) => `<button class="stamp blank" data-place="${esc(p.id)}"><span class="st-icon">？</span><span class="st-name">${esc(p.name)}</span></button>`;
  $('#view').innerHTML = `
    <section class="card stamp-head">
      <h1>スタンプ帳</h1>
      <p>${esc(t.name)}：<b>${visited.length}</b> / ${state.places.length} 個</p>
      <p class="small muted">場所を「行った」にするとスタンプが押されます。</p>
    </section>
    <div class="stamp-grid">${visited.map(stamp).join('')}${want.map(blank).join('')}</div>`;
}

// ---------- イベント ----------
async function onViewClick(e) {
  const placeEl = e.target.closest('[data-place]');
  if (placeEl) { openPlace(placeEl.dataset.place); return; }
  const f = e.target.closest('[data-filter]');
  if (f) { state.filter = f.dataset.filter; renderTrip(); return; }
  const resMap = e.target.closest('[data-res-map]');
  if (resMap) {
    const r = state.results[Number(resMap.dataset.resMap)];
    state.view = 'map';
    document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('active', b.dataset.view === 'map'));
    $('#map-wrap').hidden = false;
    $('#view').hidden = true;
    renderMap({ temp: { ...r, source: 'search' } });
    return;
  }
  const resAdd = e.target.closest('[data-res-add]');
  if (resAdd) {
    const r = state.results[Number(resAdd.dataset.resAdd)];
    const p = await addPlace({ ...r, address: r.displayName, source: 'search' });
    if (p) { toast(`「${p.name}」を追加しました`); renderSearch(); }
    return;
  }
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'edit-trip') editTrip();
  else if (act === 'new-trip') createTrip();
  else if (act === 'show-map') { mapFitted = false; show('map'); }
  else if (act === 'go-search') show('search');
  else if (act === 'export') exportData();
  else if (act === 'delete-trip') deleteCurrentTrip();
}

function onViewSubmit(e) {
  if (e.target.id !== 'search-form') return;
  e.preventDefault();
  const q = $('#q').value.trim();
  $('#q').blur();
  runSearch(q);
}

init();
