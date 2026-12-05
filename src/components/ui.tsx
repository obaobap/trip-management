import { useEffect, useRef, type ReactNode } from 'react';
import type { Member, Spot } from '../lib/types';
import { useApp } from '../lib/ctx';
import { CATEGORY_BY_KEY, regionLabel } from '../lib/geo';
import { avgStars, formatDate } from '../lib/stats';

const openSheets: object[] = [];

export function Sheet({ title, onClose, children, tall }: { title?: ReactNode; onClose: () => void; children: ReactNode; tall?: boolean }) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Esc はいちばん上のシートだけを閉じる
  useEffect(() => {
    const token = {};
    openSheets.push(token);
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && openSheets[openSheets.length - 1] === token) {
        e.stopImmediatePropagation();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', k);
    return () => {
      window.removeEventListener('keydown', k);
      openSheets.splice(openSheets.indexOf(token), 1);
    };
  }, []);
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className={`sheet ${tall ? 'sheet-tall' : ''}`} onClick={(e) => e.stopPropagation()} role="dialog">
        <div className="sheet-grip" />
        <div className="sheet-head">
          <div className="sheet-title">{title}</div>
          <button className="icon-btn" onClick={onClose} aria-label="閉じる">
            ✕
          </button>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function Stars({ value, onChange, size = 22 }: { value: number; onChange?: (n: number) => void; size?: number }) {
  return (
    <span className="stars" style={{ fontSize: size }}>
      {[1, 2, 3, 4, 5].map((n) =>
        onChange ? (
          <button key={n} type="button" className={n <= value ? 'on' : ''} onClick={() => onChange(n === value ? 0 : n)} aria-label={`${n}つ星`}>
            ★
          </button>
        ) : (
          <span key={n} className={n <= Math.round(value) ? 'on' : ''}>
            ★
          </span>
        ),
      )}
    </span>
  );
}

export function Avatar({ m, size = 26 }: { m?: Member; size?: number }) {
  if (!m) return null;
  return m.photoURL ? (
    <img className="avatar" src={m.photoURL} width={size} height={size} alt={m.name} style={{ borderColor: m.color }} referrerPolicy="no-referrer" />
  ) : (
    <span className="avatar avatar-letter" style={{ width: size, height: size, background: m.color, fontSize: size * 0.48 }}>
      {[...m.name][0]}
    </span>
  );
}

export function SpotRow({ s }: { s: Spot }) {
  const { photos, members, openSpot } = useApp();
  const thumb = photos.filter((p) => p.spotId === s.id).sort((a, b) => a.createdAt - b.createdAt)[0]?.thumb;
  const cat = CATEGORY_BY_KEY[s.category] ?? CATEGORY_BY_KEY.other;
  const avg = avgStars(s);
  const hearts = members.filter((m) => s.wants?.[m.id]);
  return (
    <button className="spot-row" onClick={() => openSpot(s.id)}>
      <div className="spot-thumb">{thumb ? <img src={thumb} alt="" /> : <span>{cat.icon}</span>}</div>
      <div className="spot-main">
        <div className="spot-name">{s.name}</div>
        <div className="spot-meta">
          {regionLabel(s)} ・ {cat.label}
        </div>
        <div className="spot-badges">
          {s.status === 'visited' ? <span className="badge badge-visited">行った {formatDate(s.visitedAt)}</span> : <span className="badge badge-want">行きたい</span>}
          {hearts.length > 0 && (
            <span className={`hearts ${hearts.length === members.length && members.length > 1 ? 'hearts-both' : ''}`}>
              {hearts.map((m) => (
                <span key={m.id} style={{ color: m.color }}>
                  ♥
                </span>
              ))}
            </span>
          )}
          {avg != null && (
            <span className="avg">
              ★ {avg.toFixed(1)}
            </span>
          )}
        </div>
      </div>
    </button>
  );
}
