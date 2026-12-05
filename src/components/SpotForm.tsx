import { useState } from 'react';
import { useApp, type Prefill } from '../lib/ctx';
import { CATEGORIES, COUNTRY_OPTIONS, PREFS, REGIONS } from '../lib/geo';
import type { Category, Spot, SpotStatus } from '../lib/types';
import { today } from '../lib/stats';
import { Sheet } from './ui';

export function SpotForm({ spot, prefill, onClose, onSaved }: { spot?: Spot; prefill?: Prefill; onClose: () => void; onSaved: (id: string) => void }) {
  const { backend, me, toast } = useApp();
  const [name, setName] = useState(spot?.name ?? '');
  const [country, setCountry] = useState(spot?.country ?? prefill?.country ?? 'JP');
  const [pref, setPref] = useState<string>(spot?.pref ?? prefill?.pref ?? '');
  const [category, setCategory] = useState<Category>(spot?.category ?? 'sight');
  const [status, setStatus] = useState<SpotStatus>(spot?.status ?? 'want');
  const [visitedAt, setVisitedAt] = useState(spot?.visitedAt ?? today());
  const [note, setNote] = useState(spot?.note ?? '');
  const [busy, setBusy] = useState(false);

  const valid = name.trim() && (country !== 'JP' || pref);

  const save = async () => {
    if (!valid || busy) return;
    setBusy(true);
    try {
      const id = await backend.saveSpot({
        id: spot?.id,
        name: name.trim(),
        country,
        pref: country === 'JP' ? pref : null,
        category,
        status,
        visitedAt: status === 'visited' ? visitedAt || today() : null,
        note: note.trim(),
        wants: spot?.wants ?? (status === 'want' ? { [me.id]: true } : {}),
        ratings: spot?.ratings ?? {},
      });
      onSaved(id);
    } catch (e) {
      console.error(e);
      toast('保存できませんでした');
      setBusy(false);
    }
  };

  return (
    <Sheet title={spot ? 'スポットを編集' : '行きたい場所を追加'} onClose={onClose} tall>
      <div className="form">
        <label className="field">
          <span>名前</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="例：伏見稲荷大社" autoFocus={!spot} />
        </label>
        <div className="field-row">
          <label className="field">
            <span>国</span>
            <select className="input" value={country} onChange={(e) => setCountry(e.target.value)}>
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          {country === 'JP' && (
            <label className="field">
              <span>都道府県</span>
              <select className="input" value={pref} onChange={(e) => setPref(e.target.value)}>
                <option value="">選択してください</option>
                {REGIONS.map((r) => (
                  <optgroup key={r.key} label={r.name}>
                    {PREFS.filter((p) => p.region === r.key).map((p) => (
                      <option key={p.code} value={p.code}>
                        {p.name}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="field">
          <span>カテゴリ</span>
          <div className="chips">
            {CATEGORIES.map((c) => (
              <button key={c.key} type="button" className={`chip ${category === c.key ? 'on' : ''}`} onClick={() => setCategory(c.key)}>
                {c.icon} {c.label}
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span>状態</span>
          <div className="seg">
            <button type="button" className={status === 'want' ? 'on' : ''} onClick={() => setStatus('want')}>
              行きたい
            </button>
            <button type="button" className={status === 'visited' ? 'on' : ''} onClick={() => setStatus('visited')}>
              もう行った
            </button>
          </div>
        </div>
        {status === 'visited' && (
          <label className="field">
            <span>行った日</span>
            <input className="input" type="date" value={visitedAt ?? ''} onChange={(e) => setVisitedAt(e.target.value)} />
          </label>
        )}
        <label className="field">
          <span>メモ</span>
          <textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="見たいもの、食べたいもの、ベストシーズンなど" />
        </label>
        <button className="btn btn-primary btn-block" disabled={!valid || busy} onClick={save}>
          {busy ? '保存中…' : '保存する'}
        </button>
      </div>
    </Sheet>
  );
}
