import { useState } from 'react';
import japan from '../data/japan.json';
import { useApp } from '../lib/ctx';
import { COUNTRY_OPTIONS, PREFS, REGIONS } from '../lib/geo';
import { PLAN_EMOJIS, addDays, dayCount, daysUntil, nextOrder, normalizeItems, phaseOf, rangeLabel, regionName } from '../lib/plan';
import { today } from '../lib/stats';
import type { Plan, PlanInput } from '../lib/types';
import { Sheet } from './ui';

const JP = japan as unknown as { viewBox: [number, number, number, number]; paths: Record<string, string> };

/** プラン一覧（タブ） */
export function PlanList() {
  const { plans, openPlan, openPlanForm } = useApp();
  const t = today();
  const upcoming = plans.filter((p) => phaseOf(p, t) !== 'past').sort((a, b) => a.startDate.localeCompare(b.startDate));
  const past = plans.filter((p) => phaseOf(p, t) === 'past').sort((a, b) => b.startDate.localeCompare(a.startDate));

  return (
    <div className="page">
      <div className="page-head">
        <h1 className="page-title">旅行プラン</h1>
        <button className="btn btn-primary btn-sm" onClick={() => openPlanForm()}>
          ＋ 新しいプラン
        </button>
      </div>
      {plans.length === 0 && (
        <div className="empty">
          <div className="empty-emoji">🧳</div>
          <p>次の旅の計画を立てましょう。{'\n'}「行きたい」に登録した場所から日程を組めます。</p>
          <button className="btn btn-primary" onClick={() => openPlanForm()}>
            ＋ 最初のプランをつくる
          </button>
        </div>
      )}
      {upcoming.length > 0 && <h2 className="section-label">これからの旅</h2>}
      {upcoming.map((p) => (
        <PlanCard key={p.id} p={p} onClick={() => openPlan(p.id)} />
      ))}
      {past.length > 0 && <h2 className="section-label">思い出の旅</h2>}
      {past.map((p) => (
        <PlanCard key={p.id} p={p} onClick={() => openPlan(p.id)} />
      ))}
    </div>
  );
}

function PlanCard({ p, onClick }: { p: Plan; onClick: () => void }) {
  const t = today();
  const phase = phaseOf(p, t);
  const left = daysUntil(p, t);
  const scheduled = p.items.filter((i) => i.day != null).length;
  return (
    <button className={`plan-card plan-${phase}`} onClick={onClick}>
      <div className="plan-emoji">{p.emoji}</div>
      <div className="plan-card-main">
        <div className="plan-card-title">{p.title}</div>
        <div className="plan-card-date">{rangeLabel(p)}</div>
        <div className="plan-card-regions">{p.regions.map(regionName).join('・') || '行き先未定'}</div>
        <div className="plan-card-foot">
          <span>予定 {scheduled}件</span>
          {p.checklist.length > 0 && (
            <span>
              持ち物 {p.checklist.filter((c) => c.done).length}/{p.checklist.length}
            </span>
          )}
          {phase === 'past' && p.recorded && <span className="badge badge-visited">記録済み</span>}
        </div>
      </div>
      <div className="plan-count">
        {phase === 'upcoming' ? (
          <>
            <small>あと</small>
            <b>{left}</b>
            <small>日</small>
          </>
        ) : phase === 'ongoing' ? (
          <b className="ongoing">旅行中</b>
        ) : (
          <small>思い出</small>
        )}
      </div>
    </button>
  );
}

/** プランの作成・編集 */
export function PlanForm({ plan, onClose, onSaved }: { plan?: Plan; onClose: () => void; onSaved: (id: string) => void }) {
  const { backend, toast } = useApp();
  const t = today();
  const [title, setTitle] = useState(plan?.title ?? '');
  const [emoji, setEmoji] = useState(plan?.emoji ?? '🧳');
  const [startDate, setStart] = useState(plan?.startDate ?? addDays(t, 14));
  const [endDate, setEnd] = useState(plan?.endDate ?? addDays(t, 15));
  const [regions, setRegions] = useState<string[]>(plan?.regions ?? []);
  const [memo, setMemo] = useState(plan?.memo ?? '');
  const [busy, setBusy] = useState(false);

  const valid = title.trim() && startDate && endDate && endDate >= startDate && dayCount({ startDate, endDate }) <= 60;
  const addRegion = (k: string) => k && !regions.includes(k) && setRegions([...regions, k]);

  const save = async () => {
    if (!valid || busy) return;
    setBusy(true);
    try {
      if (plan) {
        // 期間を縮めたとき、はみ出した予定は候補箱の末尾へ
        const n = dayCount({ startDate, endDate });
        await backend.patchPlan(plan.id, (cur) => {
          let next = nextOrder(cur, null);
          const items = cur.items.map((i) => (i.day != null && i.day >= n ? { ...i, day: null, order: next++ } : i));
          return { title: title.trim(), emoji, startDate, endDate, regions, memo, items: normalizeItems(items) };
        });
        onSaved(plan.id);
      } else {
        const input: PlanInput = { title: title.trim(), emoji, startDate, endDate, regions, memo, items: [], checklist: [], expenses: [], recorded: false };
        onSaved(await backend.createPlan(input));
      }
    } catch (e) {
      console.error(e);
      toast('保存できませんでした');
      setBusy(false);
    }
  };

  return (
    <Sheet title={plan ? 'プランを編集' : '新しい旅行プラン'} onClose={onClose} tall>
      <div className="form">
        <label className="field">
          <span>タイトル</span>
          <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="例：冬の京都 紅葉さんぽ" autoFocus={!plan} />
        </label>
        <div className="field">
          <span>アイコン</span>
          <div className="emoji-pick">
            {PLAN_EMOJIS.map((e) => (
              <button key={e} type="button" className={emoji === e ? 'on' : ''} onClick={() => setEmoji(e)}>
                {e}
              </button>
            ))}
          </div>
        </div>
        <div className="field-row">
          <label className="field">
            <span>出発日</span>
            <input
              className="input"
              type="date"
              value={startDate}
              onChange={(e) => {
                const v = e.target.value;
                const len = dayCount({ startDate, endDate });
                setStart(v);
                if (v) setEnd(addDays(v, len - 1));
              }}
            />
          </label>
          <label className="field">
            <span>帰る日</span>
            <input className="input" type="date" value={endDate} min={startDate} onChange={(e) => setEnd(e.target.value)} />
          </label>
        </div>
        {startDate && endDate && endDate >= startDate && <div className="muted">{rangeLabel({ startDate, endDate })}</div>}
        {endDate < startDate && <div className="error">帰る日は出発日以降にしてください</div>}
        {endDate >= startDate && dayCount({ startDate, endDate }) > 60 && <div className="error">期間は60日までにしてください</div>}
        <div className="field">
          <span>行き先</span>
          <div className="chips">
            {regions.map((r) => (
              <button key={r} type="button" className="chip on" onClick={() => setRegions(regions.filter((x) => x !== r))}>
                {regionName(r)} ✕
              </button>
            ))}
          </div>
          <div className="field-row">
            <select className="input" value="" onChange={(e) => addRegion(e.target.value)}>
              <option value="">＋ 都道府県</option>
              {REGIONS.map((r) => (
                <optgroup key={r.key} label={r.name}>
                  {PREFS.filter((p) => p.region === r.key).map((p) => (
                    <option key={p.code} value={`JP-${p.code}`}>
                      {p.name}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
            <select className="input" value="" onChange={(e) => addRegion(e.target.value)}>
              <option value="">＋ 海外の国</option>
              {COUNTRY_OPTIONS.filter((c) => c.code !== 'JP').map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
        </div>
        <label className="field">
          <span>メモ</span>
          <textarea className="input" rows={3} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="旅のテーマ、予算の目安、やりたいことなど" />
        </label>
        <button className="btn btn-primary btn-block" disabled={!valid || busy} onClick={save}>
          {busy ? '保存中…' : plan ? '保存する' : 'プランをつくる'}
        </button>
      </div>
    </Sheet>
  );
}

/** 行き先の都道府県をハイライトした小さな日本地図 */
export function PlanMiniMap({ regions }: { regions: string[] }) {
  const jp = new Set(regions.filter((r) => r.startsWith('JP-')).map((r) => r.slice(3)));
  if (!jp.size) return null;
  return (
    <svg viewBox={JP.viewBox.join(' ')} className="mini-map" aria-label="行き先の地図">
      {Object.entries(JP.paths).map(([code, d]) => (
        <path key={code} d={d} fill={jp.has(code) ? '#c8381f' : '#e6dfd2'} stroke="#fffaf1" strokeWidth="0.8" />
      ))}
    </svg>
  );
}
