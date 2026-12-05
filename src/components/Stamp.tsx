import { useId } from 'react';

interface Props {
  label: string;
  top?: string;
  date?: string | null;
  ink: string;
  thumb?: string | null;
  seed: string;
  empty?: boolean;
  size?: number;
}

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** 判子風の旅スタンプ。未取得のときは点線の空枠 */
export function Stamp({ label, top = 'TABI STAMP', date, ink, thumb, seed, empty, size = 104 }: Props) {
  const id = useId().replace(/:/g, '');
  const h = hash(seed);
  const rot = empty ? 0 : (h % 25) - 12;
  const len = [...label].length;
  const fs = len <= 2 ? 30 : len <= 3 ? 26 : len <= 4 ? 21 : len <= 5 ? 17 : len <= 7 ? 13.5 : 11;

  if (empty) {
    return (
      <svg viewBox="0 0 120 120" width={size} height={size} className="stamp stamp-empty" aria-label={`${label}（未訪問）`}>
        <circle cx="60" cy="60" r="52" fill="none" stroke="#c9bfae" strokeWidth="2" strokeDasharray="5 5" />
        <text x="60" y="60" textAnchor="middle" dominantBaseline="central" fontSize={Math.min(fs, 20)} fill="#b3a893" fontWeight="700">
          {label}
        </text>
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 120 120" width={size} height={size} className="stamp" style={{ transform: `rotate(${rot}deg)` }} aria-label={`${label}のスタンプ`}>
      <defs>
        <path id={`t${id}`} d="M 18 60 A 42 42 0 0 1 102 60" />
        <path id={`b${id}`} d="M 14 60 A 46 46 0 0 0 106 60" />
        <clipPath id={`c${id}`}>
          <circle cx="60" cy="60" r="39" />
        </clipPath>
      </defs>
      {thumb && (
        <g clipPath={`url(#c${id})`}>
          <image href={thumb} x="16" y="16" width="88" height="88" preserveAspectRatio="xMidYMid slice" opacity="0.38" />
          <rect x="16" y="16" width="88" height="88" fill={ink} opacity="0.1" />
        </g>
      )}
      <g filter="url(#ink-rough)" opacity="0.92">
        <circle cx="60" cy="60" r="55" fill="none" stroke={ink} strokeWidth="4.5" />
        <circle cx="60" cy="60" r="41" fill="none" stroke={ink} strokeWidth="1.6" />
        <text fontSize="9" fill={ink} fontWeight="700" letterSpacing="2.5">
          <textPath href={`#t${id}`} startOffset="50%" textAnchor="middle">
            {top}
          </textPath>
        </text>
        <text fontSize="9.5" fill={ink} fontWeight="700" letterSpacing="1.5">
          <textPath href={`#b${id}`} startOffset="50%" textAnchor="middle" dominantBaseline="hanging">
            {date ?? ''}
          </textPath>
        </text>
        <text x="13" y="63" fontSize="8" fill={ink}>★</text>
        <text x="99" y="63" fontSize="8" fill={ink}>★</text>
        <text
          x="60"
          y="60"
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={fs}
          fill={ink}
          fontWeight="900"
          stroke={thumb ? '#fffaf0' : 'none'}
          strokeWidth={thumb ? 4 : 0}
          paintOrder="stroke"
        >
          {label}
        </text>
      </g>
    </svg>
  );
}

/** スタンプのにじみ表現用フィルター（アプリで1回だけ描画） */
export function StampDefs() {
  return (
    <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden>
      <defs>
        <filter id="ink-rough" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3" result="n" />
          <feDisplacementMap in="SourceGraphic" in2="n" scale="1.4" result="d" />
          <feTurbulence type="fractalNoise" baseFrequency="0.35" numOctaves="1" seed="8" result="n2" />
          <feColorMatrix in="n2" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.6 1.75" result="mask" />
          <feComposite in="d" in2="mask" operator="in" />
        </filter>
      </defs>
    </svg>
  );
}
