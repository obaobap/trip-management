import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { Ctx, type AppCtx, type Celebration, type Prefill } from './lib/ctx';
import type { Backend, Book, Member, Photo, Plan, Spot } from './lib/types';
import { computeRegions, formatDate } from './lib/stats';
import { PREFS, PREF_BY_CODE, REGIONS, countryName } from './lib/geo';
import { createDemoBackend, DEMO_MEMBERS } from './lib/demoBackend';
import { firebaseEnabled, watchAuth, signIn, ensureUser, createBook, joinBook, createFirebaseBackend, updateMyName } from './lib/firebaseBackend';
import { MapView } from './components/MapView';
import { SpotList } from './components/SpotList';
import { StampBook } from './components/StampBook';
import { Settings } from './components/Settings';
import { SpotForm } from './components/SpotForm';
import { SpotDetail } from './components/SpotDetail';
import { CelebrateOverlay, RegionSheet } from './components/Overlays';
import { StampDefs } from './components/Stamp';
import { PlanForm, PlanList } from './components/Plans';
import { PlanDetail } from './components/PlanDetail';

export default function App() {
  return (
    <>
      <StampDefs />
      {firebaseEnabled && !new URLSearchParams(location.search).has('demo') ? <FirebaseRoot /> : <DemoRoot />}
    </>
  );
}

/* ---------------- デモモード ---------------- */
function DemoRoot() {
  const [personaId, setPersonaId] = useState(() => localStorage.getItem('demo:persona') ?? DEMO_MEMBERS[0].id);
  const backend = useMemo(() => createDemoBackend(DEMO_MEMBERS.find((m) => m.id === personaId) ?? DEMO_MEMBERS[0]), [personaId]);
  const switchPersona = (id: string) => {
    localStorage.setItem('demo:persona', id);
    setPersonaId(id);
  };
  return <Main key={personaId} backend={backend} onSwitchPersona={switchPersona} />;
}

/* ---------------- Firebase モード ---------------- */
function FirebaseRoot() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [bookId, setBookId] = useState<string | null | undefined>(undefined);

  useEffect(
    () =>
      watchAuth(async (u) => {
        setUser(u);
        setBookId(undefined);
        if (u) setBookId(await ensureUser(u).catch(() => null));
      }),
    [],
  );

  const backend = useMemo(() => (user && bookId ? createFirebaseBackend(user, bookId) : null), [user, bookId]);

  if (user === undefined || (user && bookId === undefined)) return <Splash />;
  if (!user) return <Login />;
  if (!backend) return <BookSetup user={user} onReady={setBookId} />;
  return <Main backend={backend} onRename={(n) => updateMyName(user, n)} />;
}

function Splash() {
  return (
    <div className="splash">
      <div className="logo-stamp">旅</div>
    </div>
  );
}

function Login() {
  const [err, setErr] = useState('');
  return (
    <div className="auth">
      <div className="logo-stamp">旅</div>
      <h1>ふたりの旅スタンプ</h1>
      <p>行きたい場所をふたりで集めて、{'\n'}行った場所にスタンプを押そう。</p>
      <button className="btn btn-primary btn-lg" onClick={() => signIn().catch((e) => setErr(String(e?.message ?? e)))}>
        Googleでログイン
      </button>
      {err && <p className="error">{err}</p>}
    </div>
  );
}

function BookSetup({ user, onReady }: { user: User; onReady: (id: string) => void }) {
  const [code, setCode] = useState(() => new URLSearchParams(location.search).get('invite') ?? '');
  const [name, setName] = useState('ふたりの旅帳');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setErr('');
    try {
      onReady(await fn());
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  };
  return (
    <div className="auth">
      <div className="logo-stamp">旅</div>
      <h1>ようこそ、{user.displayName ?? ''}さん</h1>
      <div className="card setup-card">
        <h3>招待コードで参加する</h3>
        <p className="muted">パートナーから届いた6文字のコードを入力</p>
        <div className="inline-form">
          <input className="input code-input" value={code} maxLength={6} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="ABC123" />
          <button className="btn btn-primary" disabled={busy || code.trim().length !== 6} onClick={() => run(() => joinBook(user, code))}>
            参加
          </button>
        </div>
      </div>
      <div className="or">または</div>
      <div className="card setup-card">
        <h3>新しい旅帳をつくる</h3>
        <div className="inline-form">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn" disabled={busy || !name.trim()} onClick={() => run(() => createBook(user, name.trim()))}>
            つくる
          </button>
        </div>
      </div>
      {err && <p className="error">{err}</p>}
    </div>
  );
}

/* ---------------- メイン画面 ---------------- */
type Tab = 'map' | 'list' | 'plans' | 'stamps' | 'settings';
type Modal = { kind: 'spot'; id: string } | { kind: 'new'; prefill?: Prefill } | { kind: 'edit'; id: string } | { kind: 'region'; key: string } | { kind: 'planForm'; id?: string } | null;

function Main({ backend, onSwitchPersona, onRename }: { backend: Backend; onSwitchPersona?: (id: string) => void; onRename?: (n: string) => Promise<void> }) {
  const [tab, setTab] = useState<Tab>('map');
  const [book, setBook] = useState<Book | null>(null);
  const [members, setMembers] = useState<Member[]>([backend.me]);
  const [spots, setSpots] = useState<Spot[] | null>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [planId, setPlanId] = useState<string | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const [stack, setStack] = useState<Modal[]>([]);
  const [celebrations, setCelebrations] = useState<Celebration[]>([]);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  useEffect(() => backend.subscribeBook(setBook), [backend]);
  useEffect(() => backend.subscribeMembers(setMembers), [backend]);
  useEffect(() => backend.subscribeSpots(setSpots), [backend]);
  useEffect(() => backend.subscribePhotos(setPhotos), [backend]);
  useEffect(() => backend.subscribePlans(setPlans), [backend]);

  const regions = useMemo(() => computeRegions(spots ?? [], photos), [spots, photos]);

  // 新しく「行った」になった地域を検出してスタンプ演出（パートナーの記録もリアルタイムで届く）
  const prevVisited = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!spots) return;
    const now = new Set([...regions.values()].filter((r) => r.visited > 0 && r.key !== 'JP').map((r) => r.key));
    const prev = prevVisited.current;
    prevVisited.current = now;
    if (!prev) return;
    const fresh = [...now].filter((k) => !prev.has(k));
    if (!fresh.length) return;
    // 同時に複数のスタンプが増えたら、1つずつ順番に演出する
    const completedNow = new Set<string>();
    const queue: Celebration[] = fresh.map((key) => {
      const r = regions.get(key)!;
      if (!key.startsWith('JP-')) return { regionKey: key, label: countryName(key), date: formatDate(r.firstVisit), ink: '#3d3a8c', thumb: r.coverThumb };
      const p = PREF_BY_CODE[key.slice(3)];
      const reg = REGIONS.find((x) => x.key === p.region)!;
      const all = PREFS.filter((x) => x.region === p.region);
      const done = all.every((x) => now.has(`JP-${x.code}`)) && !all.every((x) => prev.has(`JP-${x.code}`)) && !completedNow.has(reg.key);
      if (done) completedNow.add(reg.key);
      return { regionKey: key, label: p.short, date: formatDate(r.firstVisit), ink: reg.ink, thumb: r.coverThumb, completedRegion: done ? reg.name : undefined };
    });
    setCelebrations((q) => [...q, ...queue]);
  }, [regions, spots]);

  const toast = useCallback((m: string) => {
    setToastMsg(m);
    setTimeout(() => setToastMsg((x) => (x === m ? null : x)), 2200);
  }, []);

  const push = useCallback(
    (m: Modal) => {
      setStack((s) => (modal ? [...s, modal] : s));
      setModal(m);
    },
    [modal],
  );
  const pop = useCallback(() => {
    setModal(stack[stack.length - 1] ?? null);
    setStack(stack.slice(0, -1));
  }, [stack]);

  // 端末の「戻る」で、いちばん上の画面（シート → プラン詳細）を閉じる
  const depth = (planId ? 1 : 0) + (modal ? 1 + stack.length : 0);
  const depthRef = useRef(0);
  const skipPops = useRef(0);
  const popping = useRef(false);
  const closeTop = useRef<() => void>(() => {});
  closeTop.current = () => {
    if (modal) pop();
    else if (planId) setPlanId(null);
  };
  useEffect(() => {
    const prev = depthRef.current;
    depthRef.current = depth;
    if (depth > prev) for (let i = prev; i < depth; i++) history.pushState({ layer: i + 1 }, '');
    else if (depth < prev && !popping.current) {
      skipPops.current += prev - depth;
      history.go(-(prev - depth));
    }
    popping.current = false;
  }, [depth]);
  useEffect(() => {
    const onPop = () => {
      if (skipPops.current > 0) {
        skipPops.current--;
        return;
      }
      popping.current = true;
      closeTop.current();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const memberById = useCallback((id: string) => members.find((m) => m.id === id), [members]);
  const ctx: AppCtx = {
    backend,
    me: members.find((m) => m.id === backend.me.id) ?? backend.me,
    members,
    memberById,
    book,
    spots: spots ?? [],
    photos,
    plans,
    regions,
    openSpot: (id) => push({ kind: 'spot', id }),
    openNew: (prefill) => push({ kind: 'new', prefill }),
    openEdit: (id) => push({ kind: 'edit', id }),
    openRegion: (key) => push({ kind: 'region', key }),
    openPlan: (id) => {
      setPlanId(id);
      setModal(null);
      setStack([]);
    },
    openPlanForm: (id) => push({ kind: 'planForm', id }),
    toast,
  };

  return (
    <Ctx.Provider value={ctx}>
      <div className="app">
        <header className="topbar">
          <div className="brand">
            <span className="brand-mark">旅</span>
            <span>{book?.name ?? 'ふたりの旅スタンプ'}</span>
          </div>
          <div className="topbar-members">
            {members.map((m) => (
              <span key={m.id} className="mini-avatar" style={{ background: m.color }} title={m.name}>
                {m.photoURL ? <img src={m.photoURL} alt="" referrerPolicy="no-referrer" /> : [...m.name][0]}
              </span>
            ))}
            {backend.mode === 'demo' && <span className="demo-flag">DEMO</span>}
          </div>
        </header>

        <main className="content">
          {spots === null ? (
            <div className="loading">
              <span className="spinner" /> 読み込み中…
            </div>
          ) : tab === 'map' ? (
            <MapView />
          ) : tab === 'list' ? (
            <SpotList />
          ) : tab === 'plans' ? (
            <PlanList />
          ) : tab === 'stamps' ? (
            <StampBook />
          ) : (
            <Settings onSwitchPersona={onSwitchPersona} onRename={onRename} />
          )}
        </main>

        {(tab === 'map' || tab === 'list') && (
          <button className="fab" onClick={() => ctx.openNew()} aria-label="行きたい場所を追加">
            ＋
          </button>
        )}

        <nav className="tabbar">
          {(
            [
              ['map', '地図', 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15 M15 6v15'],
              ['list', 'スポット', 'M4 6h16 M4 12h16 M4 18h10'],
              ['plans', 'プラン', 'M4 7h16v13H4z M9 7V4h6v3 M4 12h16'],
              ['stamps', 'スタンプ帳', 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18z M12 7l1.5 3.2 3.5.4-2.6 2.4.7 3.5L12 14.8 8.9 16.5l.7-3.5L7 10.6l3.5-.4z'],
              ['settings', '設定', 'M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6z M19 12l2-1-1-3-2 .3-1.4-1.4.3-2-3-1-1 2h-2l-1-2-3 1 .3 2L5.8 7.3 4 7 3 10l2 1v2l-2 1 1 3 2-.3 1.4 1.4-.3 2 3 1 1-2h2l1 2 3-1-.3-2 1.4-1.4 2 .3 1-3-2-1z'],
            ] as [Tab, string, string][]
          ).map(([k, label, d]) => (
            <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round">
                <path d={d} />
              </svg>
              <span>{label}</span>
            </button>
          ))}
        </nav>

        {planId && <PlanDetail key={planId} id={planId} onClose={() => setPlanId(null)} />}
        {modal?.kind === 'planForm' && (
          <PlanForm
            plan={modal.id ? plans.find((p) => p.id === modal.id) : undefined}
            onClose={pop}
            onSaved={(id) => {
              pop();
              setPlanId(id);
            }}
          />
        )}
        {modal?.kind === 'spot' && <SpotDetail id={modal.id} onClose={pop} />}
        {modal?.kind === 'region' && <RegionSheet regionKey={modal.key} onClose={pop} />}
        {(modal?.kind === 'new' || modal?.kind === 'edit') && (
          <SpotForm
            spot={modal.kind === 'edit' ? spots?.find((s) => s.id === modal.id) : undefined}
            prefill={modal.kind === 'new' ? modal.prefill : undefined}
            onClose={pop}
            onSaved={(id) => {
              if (modal.kind === 'edit') pop();
              else {
                setModal({ kind: 'spot', id });
              }
            }}
          />
        )}
        {celebrations[0] && <CelebrateOverlay key={celebrations[0].regionKey + celebrations.length} c={celebrations[0]} onClose={() => setCelebrations((q) => q.slice(1))} />}
        {toastMsg && <div className="toast">{toastMsg}</div>}
      </div>
    </Ctx.Provider>
  );
}
