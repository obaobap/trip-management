import { useMemo, useState } from 'react';
import { useApp } from '../lib/ctx';
import { CATEGORY_BY_KEY, regionLabel } from '../lib/geo';
import {
  DEFAULT_CHECKLIST,
  ITEM_KINDS,
  TRANSPORTS,
  TRANSPORT_BY_KEY,
  addDays,
  blankItem,
  dayCount,
  dayLabel,
  duplicatePlan,
  itemsByOrder,
  mapsUrl,
  newId,
  nextOrder,
  normalizeItems,
  phaseOf,
  rangeLabel,
  rankCandidates,
  regionName,
  settle,
  visitsFromPlan,
  yen,
} from '../lib/plan';
import { today } from '../lib/stats';
import type { CheckItem, Plan, PlanItem, Spot, Transport } from '../lib/types';
import { PlanMiniMap } from './Plans';
import { Avatar, Sheet } from './ui';

type Tab = 'schedule' | 'check' | 'money' | 'memo';
type Upd = (fn: (p: Plan) => Partial<Plan>) => Promise<void>;

function timeAgo(t: number) {
  const s = Math.round((Date.now() - t) / 1000);
  if (s < 60) return 'たった今';
  if (s < 3600) return `${Math.floor(s / 60)}分前`;
  if (s < 86400) return `${Math.floor(s / 3600)}時間前`;
  return `${Math.floor(s / 86400)}日前`;
}

export function PlanDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { plans, spots, backend, memberById, openPlanForm, openPlan, toast } = useApp();
  const plan = plans.find((p) => p.id === id);
  const [tab, setTab] = useState<Tab>('schedule');
  const [day, setDay] = useState<number | null>(0);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [dupOpen, setDupOpen] = useState(false);

  if (!plan) return null;
  const n = dayCount(plan);
  const t = today();
  const phase = phaseOf(plan, t);
  // 日数を減らしたあとに存在しない日を開いていたら最終日に戻す
  const curDay = day !== null && day >= n ? n - 1 : day;
  // 更新は「最新のプラン → 変更」の関数で渡す（2人が同時に編集しても相手の変更を消さない）
  const upd: Upd = (fn) => backend.patchPlan(plan.id, fn).catch(() => toast('保存できませんでした'));
  const updItems = (fn: (items: PlanItem[]) => PlanItem[]) => upd((p) => ({ items: normalizeItems(fn(p.items)) }));

  const move = (item: PlanItem, dir: -1 | 1) =>
    updItems((items) => {
      const list = items.filter((x) => x.day === item.day).sort((a, b) => a.order - b.order);
      const i = list.findIndex((x) => x.id === item.id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return items;
      const a = list[i];
      const b = list[j];
      return items.map((x) => (x.id === a.id ? { ...x, order: b.order } : x.id === b.id ? { ...x, order: a.order } : x));
    });

  const remove = async () => {
    if (!confirm(`プラン「${plan.title}」を削除しますか？`)) return;
    await backend.deletePlan(plan.id);
    onClose();
  };

  const record = async () => {
    const visits = visitsFromPlan(plan);
    const targets = [...visits.entries()].filter(([sid]) => spots.find((s) => s.id === sid)?.status === 'want');
    if (!targets.length) {
      await upd(() => ({ recorded: true }));
      return;
    }
    const names = targets.map(([sid]) => spots.find((s) => s.id === sid)!.name);
    if (!confirm(`次の${targets.length}か所を「行った」にしてスタンプを押します。\n\n${names.join('、')}`)) return;
    for (const [sid, date] of targets) await backend.patchSpot(sid, { status: 'visited', visitedAt: date });
    await upd(() => ({ recorded: true }));
    toast(`${targets.length}か所を記録しました`);
  };

  const editItem = editing ? plan.items.find((i) => i.id === editing) : null;
  const updater = memberById(plan.updatedBy);

  return (
    <div className="plan-page">
      <header className="plan-head no-print">
        <button className="icon-btn" onClick={onClose} aria-label="戻る">
          ←
        </button>
        <div className="plan-head-actions">
          <button className="btn btn-sm" onClick={() => openPlanForm(plan.id)}>
            編集
          </button>
          <button className="btn btn-sm" onClick={() => setDupOpen(true)}>
            複製
          </button>
          <button className="btn btn-sm" onClick={() => window.print()}>
            しおり印刷
          </button>
          <button className="btn btn-sm btn-danger" onClick={remove}>
            削除
          </button>
        </div>
      </header>

      <div className="plan-hero">
        <div className="plan-hero-emoji">{plan.emoji}</div>
        <div className="plan-hero-main">
          <h1>{plan.title}</h1>
          <div className="plan-hero-date">{rangeLabel(plan)}</div>
          <div className="plan-hero-regions">{plan.regions.map(regionName).join('・')}</div>
          <div className="plan-updated no-print">
            {updater && (
              <>
                <Avatar m={updater} size={16} /> 最終更新：{updater.name}（{timeAgo(plan.updatedAt)}）
              </>
            )}
          </div>
        </div>
        <PlanMiniMap regions={plan.regions} />
      </div>

      {phase !== 'upcoming' && plan.items.some((i) => i.spotId && i.day != null && spots.find((s) => s.id === i.spotId)?.status === 'want') && (
        <div className="record-banner no-print">
          <div>
            <b>旅はどうでしたか？</b>
            <div className="muted">プランの行き先を「行った」にして、スタンプを押しましょう</div>
          </div>
          <button className="btn btn-stamp" onClick={record}>
            旅の記録に反映
          </button>
        </div>
      )}

      <div className="seg plan-tabs no-print">
        {(
          [
            ['schedule', '日程'],
            ['check', '持ち物'],
            ['money', '費用'],
            ['memo', 'メモ'],
          ] as [Tab, string][]
        ).map(([k, l]) => (
          <button key={k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>
            {l}
          </button>
        ))}
      </div>

      <div className="no-print">
        {tab === 'schedule' && (
          <>
            <div className="day-chips">
              {Array.from({ length: n }, (_, d) => (
                <button key={d} className={curDay === d ? 'on' : ''} onClick={() => setDay(d)}>
                  <b>{d + 1}日目</b>
                  <small>{dayLabel(plan, d)}</small>
                  <i>{plan.items.filter((x) => x.day === d).length || ''}</i>
                </button>
              ))}
              <button className={`day-box ${curDay === null ? 'on' : ''}`} onClick={() => setDay(null)}>
                <b>候補箱</b>
                <small>日程未定</small>
                <i>{plan.items.filter((x) => x.day === null).length || ''}</i>
              </button>
            </div>
            <DayList plan={plan} day={curDay} onEdit={setEditing} onMove={move} />
            <button className="btn btn-primary btn-block" onClick={() => setAdding(true)}>
              ＋ {curDay === null ? '候補箱' : `${curDay + 1}日目`}に予定を追加
            </button>
          </>
        )}
        {tab === 'check' && <Checklist plan={plan} upd={upd} />}
        {tab === 'money' && <Money plan={plan} upd={upd} />}
        {tab === 'memo' && <MemoTab key={plan.memo} plan={plan} upd={upd} />}
      </div>

      <PrintView plan={plan} />

      {adding && (
        <AddItemSheet
          plan={plan}
          day={curDay}
          onClose={() => setAdding(false)}
          onAdd={(items) => {
            updItems((cur) => {
              let next = Math.max(0, ...cur.filter((x) => x.day === curDay).map((x) => x.order)) + 1;
              return [...cur, ...items.map((x) => ({ ...x, order: next++ }))];
            });
            setAdding(false);
          }}
        />
      )}
      {editItem && (
        <ItemSheet
          plan={plan}
          item={editItem}
          onClose={() => setEditing(null)}
          onSave={(it) => {
            updItems((cur) => {
              const moved = cur.find((x) => x.id === it.id)?.day !== it.day;
              const order = moved ? Math.max(0, ...cur.filter((x) => x.day === it.day).map((x) => x.order)) + 1 : it.order;
              return cur.map((x) => (x.id === it.id ? { ...it, order } : x));
            });
            setEditing(null);
          }}
          onDelete={() => {
            if (!confirm(`「${editItem.title}」をプランから外しますか？`)) return;
            updItems((cur) => cur.filter((x) => x.id !== editItem.id));
            setEditing(null);
          }}
        />
      )}
      {dupOpen && (
        <DuplicateSheet
          plan={plan}
          onClose={() => setDupOpen(false)}
          onDone={async (start) => {
            const nid = await backend.createPlan(duplicatePlan(plan, start));
            setDupOpen(false);
            toast('プランを複製しました');
            openPlan(nid);
          }}
        />
      )}
    </div>
  );
}

function itemIcon(i: PlanItem, spot?: Spot) {
  if (i.kind === 'spot') return spot ? CATEGORY_BY_KEY[spot.category]?.icon ?? '📍' : '📍';
  return ITEM_KINDS.find((k) => k.key === i.kind)?.icon ?? '📝';
}

function DayList({ plan, day, onEdit, onMove }: { plan: Plan; day: number | null; onEdit: (id: string) => void; onMove: (i: PlanItem, d: -1 | 1) => void }) {
  const { spots } = useApp();
  const list = itemsByOrder(plan, day);
  if (!list.length)
    return (
      <div className="empty empty-sm">
        <p>{day === null ? '行く日が決まっていない候補をここに置いておけます' : 'まだ予定がありません'}</p>
      </div>
    );
  return (
    <ol className="timeline">
      {list.map((i, idx) => {
        const spot = i.spotId ? spots.find((s) => s.id === i.spotId) : undefined;
        const tr = i.transport ? TRANSPORT_BY_KEY[i.transport as Transport] : null;
        return (
          <li key={i.id}>
            <div className="tl-item">
              <div className="tl-time">{i.time || '—'}</div>
              <button className="tl-card" onClick={() => onEdit(i.id)}>
                <span className="tl-icon">{itemIcon(i, spot)}</span>
                <span className="tl-body">
                  <span className="tl-title">
                    {i.title}
                    {spot?.status === 'visited' && <span className="tl-visited">行った</span>}
                  </span>
                  {spot && <span className="tl-sub">{regionLabel(spot)}</span>}
                  {i.note && <span className="tl-note">{i.note}</span>}
                  {i.booking && <span className="tl-booking">予約：{i.booking}</span>}
                </span>
              </button>
              <div className="tl-order">
                <button disabled={idx === 0} onClick={() => onMove(i, -1)} aria-label="上へ">
                  ▲
                </button>
                <button disabled={idx === list.length - 1} onClick={() => onMove(i, 1)} aria-label="下へ">
                  ▼
                </button>
              </div>
            </div>
            {idx < list.length - 1 && (
              <div className="tl-move">
                {tr ? (
                  <>
                    {tr.icon} {tr.label}
                    {i.minutes ? ` ${i.minutes}分` : ''}
                  </>
                ) : (
                  <span className="muted">移動</span>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function AddItemSheet({ plan, day, onClose, onAdd }: { plan: Plan; day: number | null; onClose: () => void; onAdd: (items: PlanItem[]) => void }) {
  const { spots, members, me, openNew } = useApp();
  const [mode, setMode] = useState<'spot' | 'free'>(spots.length ? 'spot' : 'free');
  const [picked, setPicked] = useState<string[]>([]);
  const [kind, setKind] = useState<(typeof ITEM_KINDS)[number]['key']>('food');
  const [title, setTitle] = useState('');
  const [time, setTime] = useState('');
  const ranked = useMemo(() => rankCandidates(spots, plan, members), [spots, plan, members]);
  const inPlan = new Set(plan.items.map((i) => i.spotId).filter(Boolean));
  const base = nextOrder(plan, day);

  const addSpots = () =>
    onAdd(
      picked.map((sid, k) => {
        const s = spots.find((x) => x.id === sid)!;
        return blankItem({ kind: 'spot', spotId: sid, title: s.name, day, order: base + k, by: me.id });
      }),
    );

  return (
    <Sheet title={`${day === null ? '候補箱' : `${day + 1}日目`}に追加`} onClose={onClose} tall>
      <div className="seg">
        <button className={mode === 'spot' ? 'on' : ''} onClick={() => setMode('spot')}>
          行きたい場所から
        </button>
        <button className={mode === 'free' ? 'on' : ''} onClick={() => setMode('free')}>
          自由に入力
        </button>
      </div>
      {mode === 'spot' ? (
        <>
          {ranked.length === 0 && (
            <div className="empty empty-sm">
              <p>行きたい場所がまだありません</p>
              <button className="btn" onClick={() => openNew()}>
                ＋ 行きたい場所を登録
              </button>
            </div>
          )}
          <div className="pick-list">
            {ranked.map(({ s, inRegion, both }) => {
              const on = picked.includes(s.id);
              const already = inPlan.has(s.id);
              return (
                <button key={s.id} className={`pick-row ${on ? 'on' : ''}`} onClick={() => setPicked(on ? picked.filter((x) => x !== s.id) : [...picked, s.id])}>
                  <span className="pick-check">{on ? '✓' : ''}</span>
                  <span className="pick-icon">{CATEGORY_BY_KEY[s.category]?.icon}</span>
                  <span className="pick-main">
                    <b>{s.name}</b>
                    <small>
                      {regionLabel(s)}
                      {s.status === 'visited' && '・行ったことあり'}
                      {already && '・プランに追加済み'}
                    </small>
                  </span>
                  <span className="pick-tags">
                    {both && <i className="tag-both">ふたりとも♥</i>}
                    {inRegion && <i className="tag-region">行き先</i>}
                  </span>
                </button>
              );
            })}
          </div>
          <div className="sheet-foot">
            <button className="btn btn-primary btn-block" disabled={!picked.length} onClick={addSpots}>
              {picked.length ? `${picked.length}件を追加` : '場所を選んでください'}
            </button>
          </div>
        </>
      ) : (
        <div className="form">
          <div className="chips">
            {ITEM_KINDS.map((k) => (
              <button key={k.key} className={`chip ${kind === k.key ? 'on' : ''}`} onClick={() => setKind(k.key)}>
                {k.icon} {k.label}
              </button>
            ))}
          </div>
          <label className="field">
            <span>内容</span>
            <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === 'stay' ? '例：ホテル〇〇 チェックイン' : kind === 'move' ? '例：のぞみ 東京→京都' : kind === 'food' ? '例：お昼ごはん' : '例：おみやげを買う'} />
          </label>
          <label className="field">
            <span>時刻（任意）</span>
            <input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
          </label>
          <button className="btn btn-primary btn-block" disabled={!title.trim()} onClick={() => onAdd([blankItem({ kind, title: title.trim(), time, day, order: base, by: me.id })])}>
            追加する
          </button>
        </div>
      )}
    </Sheet>
  );
}

function ItemSheet({ plan, item, onClose, onSave, onDelete }: { plan: Plan; item: PlanItem; onClose: () => void; onSave: (i: PlanItem) => void; onDelete: () => void }) {
  const { spots, memberById, openSpot } = useApp();
  const [it, setIt] = useState<PlanItem>(item);
  const spot = it.spotId ? spots.find((s) => s.id === it.spotId) : undefined;
  const n = dayCount(plan);
  const set = (p: Partial<PlanItem>) => setIt({ ...it, ...p });
  return (
    <Sheet title="予定の詳細" onClose={onClose} tall>
      <div className="form">
        <label className="field">
          <span>内容</span>
          <input className="input" value={it.title} onChange={(e) => set({ title: e.target.value })} />
        </label>
        <div className="field-row">
          <label className="field">
            <span>日にち</span>
            <select
              className="input"
              value={it.day === null ? '' : String(it.day)}
              onChange={(e) => {
                const d = e.target.value === '' ? null : Number(e.target.value);
                set({ day: d, order: d === item.day ? item.order : nextOrder(plan, d) });
              }}
            >
              {Array.from({ length: n }, (_, d) => (
                <option key={d} value={d}>
                  {d + 1}日目 {dayLabel(plan, d)}
                </option>
              ))}
              <option value="">候補箱（日程未定）</option>
            </select>
          </label>
          <label className="field">
            <span>時刻（任意）</span>
            <div className="time-row">
              <input className="input" type="time" value={it.time} onChange={(e) => set({ time: e.target.value })} />
              {it.time && (
                <button className="icon-btn" onClick={() => set({ time: '' })} aria-label="時刻をクリア">
                  ✕
                </button>
              )}
            </div>
          </label>
        </div>
        <label className="field">
          <span>メモ</span>
          <textarea className="input" rows={2} value={it.note} onChange={(e) => set({ note: e.target.value })} placeholder="食べたいもの、見どころ、注意点など" />
        </label>
        <label className="field">
          <span>予約メモ</span>
          <input className="input" value={it.booking} onChange={(e) => set({ booking: e.target.value })} placeholder="便名・予約番号・チェックイン時刻など" />
        </label>
        <div className="field">
          <span>次の予定への移動</span>
          <div className="chips">
            {TRANSPORTS.map((tr) => (
              <button key={tr.key} type="button" className={`chip ${it.transport === tr.key ? 'on' : ''}`} onClick={() => set({ transport: it.transport === tr.key ? '' : tr.key })}>
                {tr.icon} {tr.label}
              </button>
            ))}
          </div>
          <div className="time-row">
            <input className="input" type="number" min={0} inputMode="numeric" value={it.minutes ?? ''} onChange={(e) => set({ minutes: e.target.value === '' ? null : Math.max(0, Number(e.target.value)) })} placeholder="所要時間" />
            <span className="muted">分</span>
          </div>
        </div>
        <div className="item-links">
          <a className="btn btn-sm" href={mapsUrl(it.title, spot)} target="_blank" rel="noreferrer">
            🗺 Googleマップで開く
          </a>
          {spot && (
            <button className="btn btn-sm" onClick={() => openSpot(spot.id)}>
              スポットの詳細
            </button>
          )}
        </div>
        <div className="muted">{memberById(it.by)?.name ?? ''}が追加</div>
        <div className="row-btns">
          <button className="btn btn-danger" onClick={onDelete}>
            プランから外す
          </button>
          <button className="btn btn-primary" disabled={!it.title.trim()} onClick={() => onSave({ ...it, title: it.title.trim() })}>
            保存
          </button>
        </div>
      </div>
    </Sheet>
  );
}

function Checklist({ plan, upd }: { plan: Plan; upd: Upd }) {
  const { members, me, toast } = useApp();
  const [text, setText] = useState('');
  const [owner, setOwner] = useState<string | null>(me.id);
  const setList = (fn: (list: CheckItem[]) => CheckItem[]) => upd((p) => ({ checklist: fn(p.checklist) }));
  const add = (texts: string[], o: string | null) => {
    const exists = new Set(plan.checklist.filter((c) => c.owner === o).map((c) => c.text));
    const fresh = texts.filter((t) => t.trim() && !exists.has(t.trim())).map((t) => ({ id: newId(), text: t.trim(), owner: o, done: false }));
    if (!fresh.length) {
      toast('すでにリストにあります');
      return;
    }
    setList((list) => [...list, ...fresh.filter((f) => !list.some((c) => c.owner === o && c.text === f.text))]);
  };
  // 自分の持ち物を先頭に
  const others = members.filter((m) => m.id !== me.id);
  const groups: { key: string | null; label: string; color?: string }[] = [
    { key: me.id, label: `${me.name}の持ち物`, color: me.color },
    { key: null, label: 'ふたりで1つ（共有）' },
    ...others.map((m) => ({ key: m.id, label: `${m.name}の持ち物`, color: m.color })),
  ];
  return (
    <div className="checklist">
      <div className="inline-form">
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder="持ち物を追加" onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { add([text], owner); setText(''); } }} />
        <select className="input owner-select" value={owner ?? ''} onChange={(e) => setOwner(e.target.value || null)}>
          <option value="">共有</option>
          {members.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <button className="btn" disabled={!text.trim()} onClick={() => { add([text], owner); setText(''); }}>
          追加
        </button>
      </div>
      <button className="link" onClick={() => add(DEFAULT_CHECKLIST, me.id)}>
        よく使う持ち物を「{me.name}の持ち物」に入れる
      </button>
      {groups.map((g) => {
        const items = plan.checklist.filter((c) => c.owner === g.key);
        const done = items.filter((c) => c.done).length;
        return (
          <section key={g.key ?? 'shared'} className="check-group">
            <h3 style={{ color: g.color }}>
              {g.label} <small>{items.length ? `${done}/${items.length}` : ''}</small>
            </h3>
            {items.length === 0 && <p className="muted">まだありません</p>}
            {items.map((c) => (
              <div key={c.id} className={`check-row ${c.done ? 'done' : ''}`}>
                <button className="check-box" onClick={() => setList((list) => list.map((x) => (x.id === c.id ? { ...x, done: !c.done } : x)))} aria-label="チェック">
                  {c.done ? '✓' : ''}
                </button>
                <span>{c.text}</span>
                <button className="link" onClick={() => setList((list) => list.filter((x) => x.id !== c.id))} aria-label="削除">
                  ✕
                </button>
              </div>
            ))}
          </section>
        );
      })}
    </div>
  );
}

function Money({ plan, upd }: { plan: Plan; upd: Upd }) {
  const { members, me, memberById } = useApp();
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [paidBy, setPaidBy] = useState(me.id);
  const r = settle(plan, members);
  const amt = Math.round(Number(amount));
  const amountOk = amt >= 1 && amt <= 100_000_000;
  const add = () => {
    if (!title.trim() || !amountOk) return;
    const e = { id: newId(), title: title.trim(), amount: amt, paidBy };
    upd((p) => ({ expenses: [...p.expenses, e] }));
    setTitle('');
    setAmount('');
  };
  return (
    <div className="money">
      <div className="money-summary">
        <div>
          <small>合計</small>
          <b>{yen(r.total)}</b>
        </div>
        {r.paid.map(({ m, sum }) => (
          <div key={m.id}>
            <small style={{ color: m.color }}>{m.name}が支払い</small>
            <b>{yen(sum)}</b>
          </div>
        ))}
      </div>
      <div className="settle">
        {r.transfer ? (
          <>
            精算：<b>{r.transfer.from.name}</b> → <b>{r.transfer.to.name}</b> に <b>{yen(r.transfer.amount)}</b>
          </>
        ) : r.total > 0 ? (
          '精算の必要はありません'
        ) : (
          '支払いを記録すると、半分ずつにする精算額が出ます'
        )}
      </div>
      <div className="form money-form">
        <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="内容（例：新幹線）" />
        <div className="inline-form">
          <input className="input" type="number" inputMode="numeric" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="金額（円）" />
          <select className="input owner-select" value={paidBy} onChange={(e) => setPaidBy(e.target.value)}>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}が払った
              </option>
            ))}
          </select>
          <button className="btn btn-primary" disabled={!title.trim() || !amountOk} onClick={add}>
            追加
          </button>
        </div>
      </div>
      <div className="expense-list">
        {[...plan.expenses].reverse().map((e) => {
          const m = memberById(e.paidBy);
          return (
            <div key={e.id} className="expense-row">
              <Avatar m={m} size={22} />
              <span className="expense-title">{e.title}</span>
              <b>{yen(e.amount)}</b>
              <button className="link" onClick={() => confirm(`「${e.title}」を削除しますか？`) && upd((p) => ({ expenses: p.expenses.filter((x) => x.id !== e.id) }))} aria-label="削除">
                ✕
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function MemoTab({ plan, upd }: { plan: Plan; upd: Upd }) {
  const [memo, setMemo] = useState(plan.memo);
  return (
    <div className="form">
      <textarea className="input" rows={10} value={memo} onChange={(e) => setMemo(e.target.value)} placeholder="旅のテーマ、やりたいこと、集合場所など" />
      <button className="btn btn-primary" disabled={memo === plan.memo} onClick={() => upd(() => ({ memo }))}>
        メモを保存
      </button>
    </div>
  );
}

function DuplicateSheet({ plan, onClose, onDone }: { plan: Plan; onClose: () => void; onDone: (start: string) => void }) {
  const [start, setStart] = useState(addDays(today(), 30));
  return (
    <Sheet title="プランを複製" onClose={onClose}>
      <div className="form">
        <p className="muted">日程・持ち物リスト・メモをコピーします（費用はコピーしません）。</p>
        <label className="field">
          <span>新しい出発日</span>
          <input className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <div className="muted">{start && rangeLabel({ startDate: start, endDate: addDays(start, dayCount(plan) - 1) })}</div>
        <button className="btn btn-primary btn-block" disabled={!start} onClick={() => onDone(start)}>
          複製する
        </button>
      </div>
    </Sheet>
  );
}

/** 印刷用のしおり（画面では非表示） */
function PrintView({ plan }: { plan: Plan }) {
  const { spots, members } = useApp();
  const n = dayCount(plan);
  return (
    <div className="print-only">
      {Array.from({ length: n }, (_, d) => {
        const list = itemsByOrder(plan, d);
        return (
          <section key={d} className="print-day">
            <h2>
              {d + 1}日目　{dayLabel(plan, d)}
            </h2>
            {list.length === 0 ? (
              <p>（予定なし）</p>
            ) : (
              <table>
                <tbody>
                  {list.map((i) => {
                    const spot = i.spotId ? spots.find((s) => s.id === i.spotId) : undefined;
                    const tr = i.transport ? TRANSPORT_BY_KEY[i.transport as Transport] : null;
                    return (
                      <tr key={i.id}>
                        <td className="p-time">{i.time}</td>
                        <td>
                          <b>
                            {itemIcon(i, spot)} {i.title}
                          </b>
                          {i.note && <div>{i.note}</div>}
                          {i.booking && <div>予約：{i.booking}</div>}
                          {tr && (
                            <div className="p-move">
                              ↓ {tr.label}
                              {i.minutes ? ` ${i.minutes}分` : ''}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </section>
        );
      })}
      {plan.checklist.length > 0 && (
        <section className="print-day">
          <h2>持ち物</h2>
          {[null, ...members.map((m) => m.id)].map((o) => {
            const items = plan.checklist.filter((c) => c.owner === o);
            if (!items.length) return null;
            return (
              <div key={o ?? 's'}>
                <h3>{o ? members.find((m) => m.id === o)?.name : '共有'}</h3>
                <p>{items.map((c) => `${c.done ? '☑' : '☐'} ${c.text}`).join('　')}</p>
              </div>
            );
          })}
        </section>
      )}
      {plan.memo && (
        <section className="print-day">
          <h2>メモ</h2>
          <p>{plan.memo}</p>
        </section>
      )}
    </div>
  );
}
