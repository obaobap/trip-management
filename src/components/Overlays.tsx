import { useEffect } from 'react';
import { useApp, type Celebration } from '../lib/ctx';
import { PREF_BY_CODE, countryName, regionKeyOf } from '../lib/geo';
import { Stamp } from './Stamp';
import { Sheet, SpotRow } from './ui';

/** 都道府県・国をタップしたときのスポット一覧 */
export function RegionSheet({ regionKey, onClose }: { regionKey: string; onClose: () => void }) {
  const { spots, openNew } = useApp();
  const isJp = regionKey.startsWith('JP-');
  const pref = isJp ? regionKey.slice(3) : null;
  const country = isJp ? 'JP' : regionKey;
  const label = isJp ? PREF_BY_CODE[pref!]?.name : countryName(regionKey);
  const list = spots
    .filter((s) => (regionKey === 'JP' ? s.country === 'JP' : regionKeyOf(s) === regionKey))
    .sort((a, b) => (a.status === b.status ? b.updatedAt - a.updatedAt : a.status === 'visited' ? -1 : 1));
  return (
    <Sheet title={label} onClose={onClose}>
      {list.length ? (
        <div className="spot-list">
          {list.map((s) => (
            <SpotRow key={s.id} s={s} />
          ))}
        </div>
      ) : (
        <p className="muted center">まだスポットがありません</p>
      )}
      <button className="btn btn-primary btn-block" style={{ marginTop: 14 }} onClick={() => openNew({ country, pref })}>
        ＋ {label}に行きたい場所を追加
      </button>
    </Sheet>
  );
}

/** スタンプGET の演出 */
export function CelebrateOverlay({ c, onClose }: { c: Celebration; onClose: () => void }) {
  useEffect(() => {
    try {
      navigator.vibrate?.([30, 40, 60]);
    } catch {
      /* noop */
    }
    const t = setTimeout(onClose, c.completedRegion ? 4200 : 3200);
    return () => clearTimeout(t);
  }, [c, onClose]);
  return (
    <div className="celebrate" onClick={onClose}>
      <div className="celebrate-inner">
        <div className="celebrate-stamp">
          <Stamp label={c.label} top={c.regionKey.startsWith('JP-') ? 'JAPAN' : 'WORLD TRIP'} date={c.date} ink={c.ink} thumb={c.thumb} seed={c.regionKey} size={210} />
        </div>
        <div className="celebrate-text">スタンプGET！</div>
        <div className="celebrate-sub">はじめての{c.label}</div>
        {c.completedRegion && <div className="celebrate-complete">{c.completedRegion} 制覇！</div>}
      </div>
    </div>
  );
}

