import { useMemo, useState } from 'react';
import { useApp } from '../lib/ctx';
import { regionKeyOf, regionLabel } from '../lib/geo';
import { avgStars } from '../lib/stats';
import { SpotRow } from './ui';

type Filter = 'all' | 'want' | 'visited';
type Sort = 'new' | 'region' | 'hearts' | 'stars';

export function SpotList() {
  const { spots, members, openNew } = useApp();
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('new');
  const [q, setQ] = useState('');

  const list = useMemo(() => {
    const kw = q.trim();
    let l = spots.filter((s) => (filter === 'all' || s.status === filter) && (!kw || s.name.includes(kw) || regionLabel(s).includes(kw) || s.note?.includes(kw)));
    const hearts = (s: (typeof l)[number]) => members.filter((m) => s.wants?.[m.id]).length;
    l = [...l].sort((a, b) => {
      if (sort === 'region') return regionKeyOf(a).localeCompare(regionKeyOf(b)) || a.name.localeCompare(b.name, 'ja');
      if (sort === 'hearts') return hearts(b) - hearts(a) || b.createdAt - a.createdAt;
      if (sort === 'stars') return (avgStars(b) ?? -1) - (avgStars(a) ?? -1);
      return b.updatedAt - a.updatedAt;
    });
    return l;
  }, [spots, filter, sort, q, members]);

  const counts = { all: spots.length, want: spots.filter((s) => s.status === 'want').length, visited: spots.filter((s) => s.status === 'visited').length };

  return (
    <div className="page">
      <h1 className="page-title">スポット</h1>
      <div className="seg seg-3">
        {(['all', 'want', 'visited'] as Filter[]).map((f) => (
          <button key={f} className={filter === f ? 'on' : ''} onClick={() => setFilter(f)}>
            {f === 'all' ? 'すべて' : f === 'want' ? '行きたい' : '行った'} <small>{counts[f]}</small>
          </button>
        ))}
      </div>
      <div className="list-tools">
        <input className="input" placeholder="名前・地域で検索" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
          <option value="new">更新順</option>
          <option value="region">地域順</option>
          <option value="hearts">♥の多い順</option>
          <option value="stars">評価順</option>
        </select>
      </div>
      {list.length === 0 ? (
        <div className="empty">
          <p>{spots.length === 0 ? 'まだスポットがありません。\n行きたい場所を登録してみましょう！' : '条件に合うスポットがありません'}</p>
          {spots.length === 0 && (
            <button className="btn btn-primary" onClick={() => openNew()}>
              ＋ 行きたい場所を追加
            </button>
          )}
        </div>
      ) : (
        <div className="spot-list">
          {list.map((s) => (
            <SpotRow key={s.id} s={s} />
          ))}
        </div>
      )}
    </div>
  );
}
