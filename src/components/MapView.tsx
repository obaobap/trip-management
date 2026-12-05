import { useState } from 'react';
import japan from '../data/japan.json';
import world from '../data/world.json';
import { useApp } from '../lib/ctx';
import { PREFS, PREF_BY_CODE, countryName } from '../lib/geo';
import { ZoomSvg } from './ZoomSvg';

const JP = japan as unknown as { viewBox: [number, number, number, number]; inset: { x: number; y: number; w: number; h: number }; paths: Record<string, string> };
const WD = world as unknown as { width: number; height: number; sphere: string; paths: Record<string, string> };

export function fillFor(visited: number, want: number, base = '#e6dfd2') {
  if (visited >= 3) return '#c8381f';
  if (visited === 2) return '#e2785b';
  if (visited === 1) return '#f1b39f';
  if (want > 0) return '#f7e0a3';
  return base;
}

export function MapView() {
  const { regions, spots, openRegion } = useApp();
  const [tab, setTab] = useState<'jp' | 'world'>('jp');
  const [hover, setHover] = useState<string | null>(null);

  const prefVisited = PREFS.filter((p) => (regions.get(`JP-${p.code}`)?.visited ?? 0) > 0).length;
  const countriesVisited = new Set(spots.filter((s) => s.status === 'visited').map((s) => s.country)).size;
  const wantCount = spots.filter((s) => s.status === 'want').length;

  const stat = (k: string) => regions.get(k) ?? { visited: 0, want: 0 };
  const hoverLabel = hover ? (hover.startsWith('JP-') ? PREF_BY_CODE[hover.slice(3)]?.name : countryName(hover)) : null;
  const hoverStat = hover ? stat(hover) : null;

  return (
    <div className="page map-page">
      <div className="stats">
        <div className="stat">
          <div className="stat-label">都道府県</div>
          <div className="stat-num">
            {prefVisited}
            <small>/47</small>
          </div>
          <div className="bar">
            <div style={{ width: `${(prefVisited / 47) * 100}%` }} />
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">行った国</div>
          <div className="stat-num">
            {countriesVisited}
            <small>か国</small>
          </div>
        </div>
        <div className="stat">
          <div className="stat-label">行きたい</div>
          <div className="stat-num">
            {wantCount}
            <small>件</small>
          </div>
        </div>
      </div>

      <div className="seg">
        <button className={tab === 'jp' ? 'on' : ''} onClick={() => setTab('jp')}>
          日本
        </button>
        <button className={tab === 'world' ? 'on' : ''} onClick={() => setTab('world')}>
          世界
        </button>
      </div>

      <div className="map-card">
        <div className="map-hover">
          {hoverLabel ? (
            <>
              <b>{hoverLabel}</b>
              {hoverStat && (hoverStat.visited > 0 || hoverStat.want > 0) ? ` 行った ${hoverStat.visited}・行きたい ${hoverStat.want}` : ' まだ登録なし'}
            </>
          ) : (
            'エリアをタップするとスポットが見られます'
          )}
        </div>
        {tab === 'jp' ? (
          <ZoomSvg key="jp" base={JP.viewBox} maxZoom={6}>
            <rect x={JP.inset.x} y={JP.inset.y} width={JP.inset.w} height={JP.inset.h} rx="10" className="inset-box" />
            <text x={JP.inset.x + 8} y={JP.inset.y + 14} className="inset-label">
              沖縄
            </text>
            {PREFS.map((p) => {
              const k = `JP-${p.code}`;
              const s = stat(k);
              return (
                <path
                  key={p.code}
                  d={JP.paths[p.code]}
                  fill={fillFor(s.visited, s.want)}
                  className={`region ${s.visited === 0 && s.want > 0 ? 'region-want' : ''} ${hover === k ? 'region-hover' : ''}`}
                  onClick={() => openRegion(k)}
                  onPointerEnter={() => setHover(k)}
                  onPointerLeave={() => setHover((h) => (h === k ? null : h))}
                >
                  <title>{p.name}</title>
                </path>
              );
            })}
          </ZoomSvg>
        ) : (
          <ZoomSvg key="world" base={[0, 0, WD.width, WD.height]} maxZoom={14}>
            <path d={WD.sphere} className="sphere" />
            {Object.entries(WD.paths).map(([code, d]) => {
              const s = stat(code);
              return (
                <path
                  key={code}
                  d={d}
                  fill={fillFor(s.visited, s.want, '#ddd5c6')}
                  className={`region region-world ${s.visited === 0 && s.want > 0 ? 'region-want' : ''} ${hover === code ? 'region-hover' : ''}`}
                  onClick={() => openRegion(code)}
                  onPointerEnter={() => setHover(code)}
                  onPointerLeave={() => setHover((h) => (h === code ? null : h))}
                >
                  <title>{countryName(code)}</title>
                </path>
              );
            })}
          </ZoomSvg>
        )}
        <div className="legend">
          <span><i style={{ background: '#f1b39f' }} />1か所</span>
          <span><i style={{ background: '#e2785b' }} />2か所</span>
          <span><i style={{ background: '#c8381f' }} />3か所〜</span>
          <span><i className="legend-want" />行きたい</span>
        </div>
      </div>
    </div>
  );
}
