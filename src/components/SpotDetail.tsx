import { useEffect, useRef, useState } from 'react';
import { useApp } from '../lib/ctx';
import { CATEGORY_BY_KEY, regionLabel } from '../lib/geo';
import { prepareImage } from '../lib/image';
import { formatDate, today } from '../lib/stats';
import type { Photo, Spot } from '../lib/types';
import { Avatar, Sheet, Stars } from './ui';

export function SpotDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const { spots, photos, backend, me, members, memberById, openEdit, toast } = useApp();
  const spot = spots.find((s) => s.id === id);
  const [visitOpen, setVisitOpen] = useState(false);
  const [visitDate, setVisitDate] = useState(today());
  const [uploading, setUploading] = useState(0);
  const [viewer, setViewer] = useState<Photo | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!spot) return null;
  const cat = CATEGORY_BY_KEY[spot.category] ?? CATEGORY_BY_KEY.other;
  const spotPhotos = photos.filter((p) => p.spotId === spot.id).sort((a, b) => a.createdAt - b.createdAt);

  const toggleWant = () => backend.patchSpot(spot.id, { wants: { ...spot.wants, [me.id]: !spot.wants?.[me.id] } });

  const markVisited = async () => {
    await backend.patchSpot(spot.id, { status: 'visited', visitedAt: visitDate || today() });
    setVisitOpen(false);
  };

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    const list = [...files];
    setUploading(list.length);
    for (const f of list) {
      try {
        const { full, thumb } = await prepareImage(f);
        await backend.addPhoto(spot.id, full, thumb);
      } catch (e) {
        console.error(e);
        toast('写真を追加できませんでした');
      }
      setUploading((n) => n - 1);
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  const remove = async () => {
    if (!confirm(`「${spot.name}」を削除しますか？写真や評価も消えます。`)) return;
    await backend.deleteSpot(spot.id);
    onClose();
  };

  const creator = memberById(spot.createdBy);

  return (
    <Sheet
      tall
      onClose={onClose}
      title={
        <span>
          <span className="title-icon">{cat.icon}</span>
          {spot.name}
        </span>
      }
    >
      <div className="detail">
        <div className="detail-meta">
          <span>{regionLabel(spot)}</span>・<span>{cat.label}</span>
          {creator && <span className="muted">（{creator.name}が追加）</span>}
        </div>

        {spot.status === 'visited' ? (
          <div className="visited-banner">
            <div>
              <b>行った！</b> {formatDate(spot.visitedAt)}
            </div>
            <button className="link" onClick={() => backend.patchSpot(spot.id, { status: 'want', visitedAt: null })}>
              行きたいに戻す
            </button>
          </div>
        ) : visitOpen ? (
          <div className="visit-box">
            <label className="field">
              <span>行った日</span>
              <input className="input" type="date" value={visitDate} onChange={(e) => setVisitDate(e.target.value)} />
            </label>
            <div className="row-btns">
              <button className="btn" onClick={() => setVisitOpen(false)}>
                やめる
              </button>
              <button className="btn btn-stamp" onClick={markVisited}>
                スタンプを押す
              </button>
            </div>
          </div>
        ) : (
          <button className="btn btn-stamp btn-block" onClick={() => setVisitOpen(true)}>
            行った！ スタンプを押す
          </button>
        )}

        {spot.note && <p className="note">{spot.note}</p>}

        <section>
          <h3>行きたい♥</h3>
          <div className="want-row">
            {members.map((m) => {
              const on = !!spot.wants?.[m.id];
              const mine = m.id === me.id;
              return (
                <button key={m.id} className={`want-pill ${on ? 'on' : ''}`} style={{ ['--c' as string]: m.color }} disabled={!mine} onClick={toggleWant}>
                  <Avatar m={m} size={22} />
                  {m.name} {on ? '♥' : '♡'}
                </button>
              );
            })}
          </div>
        </section>

        {spot.status === 'visited' && (
          <section>
            <h3>ふたりの評価</h3>
            {members.map((m) => (
              <RatingRow key={m.id} spot={spot} memberId={m.id} />
            ))}
          </section>
        )}

        <section>
          <h3>写真 {spotPhotos.length > 0 && <small>{spotPhotos.length}枚</small>}</h3>
          <div className="photo-grid">
            {spotPhotos.map((p) => (
              <button key={p.id} className="photo-tile" onClick={() => setViewer(p)}>
                <img src={p.thumb} alt="" />
                <span className="photo-by" style={{ background: memberById(p.uid)?.color }} />
              </button>
            ))}
            {Array.from({ length: uploading }).map((_, i) => (
              <div key={'u' + i} className="photo-tile photo-loading">
                <span className="spinner" />
              </div>
            ))}
            <button className="photo-tile photo-add" onClick={() => fileRef.current?.click()}>
              <span>＋</span>
              <small>写真を追加</small>
            </button>
          </div>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => onFiles(e.target.files)} />
        </section>

        <div className="detail-foot">
          <button className="btn" onClick={() => openEdit(spot.id)}>
            編集
          </button>
          <button className="btn btn-danger" onClick={remove}>
            削除
          </button>
        </div>
      </div>
      {viewer && <PhotoViewer photo={viewer} onClose={() => setViewer(null)} />}
    </Sheet>
  );
}

function RatingRow({ spot, memberId }: { spot: Spot; memberId: string }) {
  const { backend, me, memberById } = useApp();
  const m = memberById(memberId);
  const r = spot.ratings?.[memberId];
  const mine = memberId === me.id;
  const [comment, setComment] = useState(r?.comment ?? '');
  useEffect(() => setComment(r?.comment ?? ''), [r?.comment]);

  const save = (stars: number, c: string) => backend.patchSpot(spot.id, { ratings: { ...spot.ratings, [memberId]: { stars, comment: c } } });

  return (
    <div className="rating-row">
      <div className="rating-head">
        <Avatar m={m} size={24} />
        <b>{m?.name}</b>
        {mine ? <Stars value={r?.stars ?? 0} onChange={(n) => save(n, comment)} /> : r?.stars ? <Stars value={r.stars} size={18} /> : <span className="muted">評価待ち…</span>}
      </div>
      {mine ? (
        <input
          className="input input-sm"
          placeholder="ひとことコメント"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          onBlur={() => comment !== (r?.comment ?? '') && save(r?.stars ?? 0, comment)}
        />
      ) : (
        r?.comment && <p className="rating-comment">「{r.comment}」</p>
      )}
    </div>
  );
}

function PhotoViewer({ photo, onClose }: { photo: Photo; onClose: () => void }) {
  const { backend, me, memberById } = useApp();
  const [src, setSrc] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    backend.getPhotoData(photo.id).then((d) => alive && setSrc(d ?? photo.thumb));
    return () => {
      alive = false;
    };
  }, [backend, photo]);
  const del = async () => {
    if (!confirm('この写真を削除しますか？')) return;
    await backend.deletePhoto(photo.id);
    onClose();
  };
  return (
    <div className="viewer" onClick={onClose}>
      <img src={src ?? photo.thumb} alt="" className={src ? '' : 'blur'} />
      <div className="viewer-bar" onClick={(e) => e.stopPropagation()}>
        <span>{memberById(photo.uid)?.name}が追加</span>
        {photo.uid === me.id && (
          <button className="btn btn-danger btn-sm" onClick={del}>
            削除
          </button>
        )}
        <button className="btn btn-sm" onClick={onClose}>
          閉じる
        </button>
      </div>
    </div>
  );
}
