import { useEffect, useState } from 'react';
import { APP, TEXT } from '../config';
import { session } from '../net/session';
import { Button, TokenPicker, useSession } from './common';
import { ManualGuest } from './Manual';

const SLOW_MS = 15000;

export function Join() {
  const snap = useSession();
  const profile = session.getProfile();
  const [code, setCode] = useState(snap.roomCode ?? '');
  const [slow, setSlow] = useState(false);
  const [manual, setManual] = useState(false);
  const connecting = snap.net === 'connecting';

  useEffect(() => {
    if (!connecting) return;
    setSlow(false);
    const id = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(id);
  }, [connecting]);

  return (
    <div className="join page">
      <header className="page-head">
        <Button kind="ghost" onClick={() => session.goHome()}>
          ← {TEXT.setup.back}
        </Button>
        <h1>{TEXT.room.joinTitle}</h1>
      </header>
      <div className="card">
        <h2>{TEXT.setup.yourName}</h2>
        <input className="text-input" value={profile.name} maxLength={20} onChange={(e) => session.setProfile({ name: e.target.value })} />
        <h3>{TEXT.setup.pickToken}</h3>
        <TokenPicker value={profile.token} onChange={(token) => session.setProfile({ token })} />
      </div>
      <div className="card">
        <h2>{TEXT.room.enterCode}</h2>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim()) session.joinRoom(code);
          }}
        >
          <input
            className="text-input code-input"
            value={code}
            autoCapitalize="characters"
            autoComplete="off"
            maxLength={APP.roomCodeLength}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            aria-label={TEXT.room.enterCode}
          />
          <Button disabled={!code.trim() || connecting} onClick={() => session.joinRoom(code)}>
            {connecting ? TEXT.room.joining : TEXT.room.join}
          </Button>
        </form>
        {connecting && slow && <p className="muted small">{TEXT.room.joinSlow}</p>}
        <Button kind="ghost" onClick={() => setManual((v) => !v)}>
          {TEXT.room.useManual}
        </Button>
        {manual && <ManualGuest />}
      </div>
    </div>
  );
}
