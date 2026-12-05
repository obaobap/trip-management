import { useEffect, useState } from 'react';
import { useApp } from '../lib/ctx';
import { DEMO_MEMBERS, resetDemo, seedDemo } from '../lib/demoBackend';
import { Avatar } from './ui';

export function Settings({ onSwitchPersona, onRename }: { onSwitchPersona?: (id: string) => void; onRename?: (name: string) => Promise<void> }) {
  const { backend, book, members, me, toast } = useApp();
  const [name, setName] = useState(book?.name ?? '');
  const [myName, setMyName] = useState(members.find((m) => m.id === me.id)?.name ?? me.name);
  const [code, setCode] = useState<string | null>(null);
  useEffect(() => setName(book?.name ?? ''), [book?.name]);

  const invite = async () => {
    try {
      setCode(await backend.createInvite());
    } catch (e) {
      console.error(e);
      toast('招待コードを作れませんでした');
    }
  };
  const share = async () => {
    if (!code) return;
    const url = `${location.origin}${location.pathname}?invite=${code}`;
    const text = `ふたりの旅スタンプに招待します！\n招待コード：${code}\n${url}`;
    if (navigator.share) await navigator.share({ title: 'ふたりの旅スタンプ', text }).catch(() => {});
    else {
      await navigator.clipboard.writeText(text);
      toast('コピーしました');
    }
  };

  return (
    <div className="page">
      <h1 className="page-title">設定</h1>

      <section className="card">
        <h3>旅帳の名前</h3>
        <div className="inline-form">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          <button className="btn" disabled={!name.trim() || name === book?.name} onClick={() => backend.renameBook(name.trim()).then(() => toast('変更しました'))}>
            変更
          </button>
        </div>
      </section>

      <section className="card">
        <h3>メンバー</h3>
        {members.map((m) => (
          <div key={m.id} className="member-row">
            <Avatar m={m} size={32} />
            <span>{m.name}</span>
            {m.id === me.id && <span className="badge">あなた</span>}
          </div>
        ))}
        {onRename && (
          <div className="inline-form" style={{ marginTop: 10 }}>
            <input className="input" value={myName} onChange={(e) => setMyName(e.target.value)} placeholder="表示名" />
            <button className="btn" disabled={!myName.trim()} onClick={() => onRename(myName.trim()).then(() => toast('表示名を変更しました'))}>
              表示名を変更
            </button>
          </div>
        )}
        {members.length < 2 && (
          <div className="invite">
            <p>パートナーを招待しましょう。発行した招待コード（7日間有効）を相手に送り、相手はログイン後にコードを入力します。</p>
            {code ? (
              <>
                <div className="invite-code">{code}</div>
                <button className="btn btn-primary btn-block" onClick={share}>
                  コードを送る
                </button>
              </>
            ) : (
              <button className="btn btn-primary btn-block" onClick={invite}>
                招待コードを発行
              </button>
            )}
          </div>
        )}
      </section>

      {backend.mode === 'demo' && (
        <section className="card demo-card">
          <h3>デモモード</h3>
          <p className="muted">Firebase を設定する前のお試しモードです。データはこのブラウザの中だけに保存されます。</p>
          <div className="field">
            <span>操作する人を切り替え</span>
            <div className="seg">
              {DEMO_MEMBERS.map((m) => (
                <button key={m.id} className={me.id === m.id ? 'on' : ''} onClick={() => onSwitchPersona?.(m.id)}>
                  {m.name}
                </button>
              ))}
            </div>
          </div>
          <div className="row-btns">
            <button className="btn" onClick={() => seedDemo().then(() => toast('サンプルを入れました'))}>
              サンプルを入れる
            </button>
            <button className="btn btn-danger" onClick={() => confirm('デモのデータをすべて消しますか？') && resetDemo()}>
              データを消す
            </button>
          </div>
        </section>
      )}

      {backend.mode === 'firebase' && (
        <section className="card">
          <button className="btn btn-block" onClick={() => backend.signOut()}>
            ログアウト
          </button>
        </section>
      )}
      <p className="version">ふたりの旅スタンプ v1.0</p>
    </div>
  );
}
