import { useState } from 'react';
import { useApp } from '../lib/ctx';
import { PREFS, REGIONS, countryName, type RegionKey } from '../lib/geo';
import { formatDate } from '../lib/stats';
import { Stamp } from './Stamp';

type Page = RegionKey | 'world';

export function StampBook() {
  const { regions, openRegion } = useApp();
  // 最後にスタンプを押した地方のページを最初に開く
  const [page, setPage] = useState<Page>(() => {
    const latest = [...regions.values()].filter((r) => r.visited > 0 && r.key !== 'JP' && r.firstVisit).sort((a, b) => b.firstVisit!.localeCompare(a.firstVisit!))[0];
    if (!latest) return 'hokkaido-tohoku';
    return latest.key.startsWith('JP-') ? PREFS.find((p) => `JP-${p.code}` === latest.key)!.region : 'world';
  });

  const prefGot = PREFS.filter((p) => (regions.get(`JP-${p.code}`)?.visited ?? 0) > 0);
  const abroad = [...regions.values()].filter((r) => !r.key.startsWith('JP') && r.visited > 0).sort((a, b) => (a.firstVisit ?? '').localeCompare(b.firstVisit ?? ''));
  const total = prefGot.length + abroad.length;

  const region = REGIONS.find((r) => r.key === page);
  const prefs = region ? PREFS.filter((p) => p.region === region.key) : [];
  const got = prefs.filter((p) => (regions.get(`JP-${p.code}`)?.visited ?? 0) > 0).length;
  const complete = region && got === prefs.length;

  return (
    <div className="page">
      <div className="book-cover">
        <div className="book-cover-title">ふたりの旅スタンプ帳</div>
        <div className="book-cover-num">
          {total}
          <small> 個のスタンプ</small>
        </div>
        <div className="book-cover-sub">
          日本 {prefGot.length}/47 ・ 海外 {abroad.length}か国
        </div>
      </div>

      <div className="book-tabs">
        {REGIONS.map((r) => {
          const ps = PREFS.filter((p) => p.region === r.key);
          const g = ps.filter((p) => (regions.get(`JP-${p.code}`)?.visited ?? 0) > 0).length;
          return (
            <button key={r.key} className={page === r.key ? 'on' : ''} onClick={() => setPage(r.key)} style={{ ['--ink' as string]: r.ink }}>
              {r.name}
              <small>
                {g}/{ps.length}
              </small>
              {g === ps.length && <i className="tab-crown">制覇</i>}
            </button>
          );
        })}
        <button className={page === 'world' ? 'on' : ''} onClick={() => setPage('world')} style={{ ['--ink' as string]: '#3d3a8c' }}>
          海外<small>{abroad.length}</small>
        </button>
      </div>

      <div className="book-page" key={page}>
        <div className="book-page-head">
          <h2>{region ? region.name : '海外'}</h2>
          {region && (
            <span className="muted">
              {got} / {prefs.length}
            </span>
          )}
          {complete && <span className="seal">制覇</span>}
        </div>
        {region ? (
          <div className="stamp-grid">
            {prefs.map((p) => {
              const r = regions.get(`JP-${p.code}`);
              const has = (r?.visited ?? 0) > 0;
              return (
                <button key={p.code} className="stamp-cell" onClick={() => openRegion(`JP-${p.code}`)}>
                  <Stamp label={p.short} top={region.name.replace('・', ' ')} date={formatDate(r?.firstVisit ?? null)} ink={region.ink} thumb={r?.coverThumb} seed={p.code} empty={!has} />
                  {has && r!.visited > 1 && <span className="stamp-count">×{r!.visited}</span>}
                </button>
              );
            })}
          </div>
        ) : abroad.length ? (
          <div className="stamp-grid">
            {abroad.map((r) => (
              <button key={r.key} className="stamp-cell" onClick={() => openRegion(r.key)}>
                <Stamp label={countryName(r.key)} top="WORLD TRIP" date={formatDate(r.firstVisit)} ink="#3d3a8c" thumb={r.coverThumb} seed={r.key} />
                {r.visited > 1 && <span className="stamp-count">×{r.visited}</span>}
              </button>
            ))}
          </div>
        ) : (
          <div className="empty">
            <p>海外のスタンプはまだありません。{'\n'}初めての国に行くとここに押されます。</p>
          </div>
        )}
      </div>
    </div>
  );
}
