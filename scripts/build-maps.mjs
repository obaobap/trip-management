// 地図データ（TopoJSON）から SVG パス文字列を事前生成するスクリプト
// 使い方: node scripts/build-maps.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import * as topo from 'topojson-client';
import { presimplify, simplify, quantile } from 'topojson-simplify';
import { geoPath, geoNaturalEarth1, geoIdentity } from 'd3-geo';
const require = createRequire(import.meta.url);
const countries = require('i18n-iso-countries');

const round = (d) => d.replace(/(\d+)\.(\d)\d*/g, '$1.$2').replace(/\.0(?=\D)/g, '');

// --- 日本（jpn-atlas は投影済みのSVG座標） ---
const jp = JSON.parse(readFileSync(require.resolve('jpn-atlas/japan/japan.json'), 'utf8'));
delete jp.objects.municipalities;
const jps = simplify(presimplify(jp), 0.02);
const pf = topo.feature(jps, jps.objects.prefectures);
const idp = geoPath(geoIdentity());
const japan = {};
const bounds = {};
// 沖縄は右下（太平洋側）の枠内に表示、東京の小笠原など遠方の島は省略
const OKI = { sx: 13, sy: 552, k: 1.0, tx: 488, ty: 398 };
const mapCoords = (g, fn) => {
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.coordinates;
  return { type: 'MultiPolygon', coordinates: polys.map((poly) => poly.map((ring) => ring.map(fn))) };
};
for (const f of pf.features) {
  if (f.id === '13') {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    f.geometry = { type: 'MultiPolygon', coordinates: polys.filter((poly) => poly[0][0][1] < 400) };
  }
  if (f.id === '47') {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    f.geometry = { type: 'MultiPolygon', coordinates: polys.filter((poly) => poly[0][0][0] < 175 && poly[0][0][1] > 552) };
    f.geometry = mapCoords(f.geometry, ([x, y]) => [OKI.tx + (x - OKI.sx) * OKI.k, OKI.ty + (y - OKI.sy) * OKI.k]);
  }
  japan[f.id] = round(idp(f));
  bounds[f.id] = idp.bounds(f).map((p) => p.map((v) => Math.round(v)));
}
const ob = idp.bounds(pf.features.find((f) => f.id === '47'));
const inset = { x: Math.round(ob[0][0] - 14), y: Math.round(ob[0][1] - 30), w: Math.round(ob[1][0] - ob[0][0] + 28), h: Math.round(ob[1][1] - ob[0][1] + 44) };
writeFileSync('src/data/japan.json', JSON.stringify({ viewBox: [176, 0, 482, 492], inset, paths: japan, bounds }));

// --- 世界（Natural Earth 1 投影, 幅1000） ---
const w = JSON.parse(readFileSync(require.resolve('world-atlas/countries-50m.json'), 'utf8'));
const ws = presimplify(w);
const wsim = simplify(ws, quantile(ws, 0.35));
const wf = topo.feature(wsim, wsim.objects.countries);
const W = 1000, H = 520;
const proj = geoNaturalEarth1().fitExtent([[5, 5], [W - 5, H - 5]], { type: 'Sphere' });
const wp = geoPath(proj);
const world = {};
const centers = {};
let skipped = [];
for (const f of wf.features) {
  const a2 = f.id ? countries.numericToAlpha2(f.id) : undefined;
  const d = wp(f);
  if (!d) continue;
  if (!a2 || a2 === 'AQ') { skipped.push(f.properties.name); continue; }
  // 同じ国コードが複数（例:北キプロス等）あれば結合
  world[a2] = (world[a2] || '') + round(d);
  centers[a2] = wp.centroid(f).map((v) => Math.round(v));
}
writeFileSync('src/data/world.json', JSON.stringify({ width: W, height: H, sphere: round(wp({ type: 'Sphere' })), paths: world, centers }));
console.log('japan', Object.keys(japan).length, 'world', Object.keys(world).length, 'skipped', skipped.join(', '));
