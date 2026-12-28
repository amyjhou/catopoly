import { useState } from 'react';
import { TEXT } from '../config';
import { session } from '../net/session';
import type { ManualLinks } from '../net/transport';
import { Button, copyText } from './common';

/** Host side of the copy-paste invite flow. */
export function ManualHost({ api = session }: { api?: { hostManual(): ManualLinks } }) {
  const [invite, setInvite] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const make = async () => {
    setBusy(true);
    setMsg('');
    try {
      const code = await api.hostManual().createInvite();
      setInvite(code);
      await copyText(code);
    } finally {
      setBusy(false);
    }
  };

  const connect = async () => {
    try {
      await api.hostManual().acceptReply(reply);
      setMsg(TEXT.room.manualConnected);
      setInvite('');
      setReply('');
    } catch {
      setMsg(TEXT.room.badCode);
    }
  };

  return (
    <div className="manual">
      <h3>{TEXT.room.manualTitle}</h3>
      <p className="muted small">{TEXT.room.manualHint}</p>
      <p>{TEXT.room.manualHostStep1}</p>
      {invite ? (
        <div className="code-box">
          <textarea readOnly value={invite} onFocus={(e) => e.target.select()} rows={3} />
          <Button kind="secondary" onClick={() => void copyText(invite)}>
            {TEXT.room.copyLink}
          </Button>
        </div>
      ) : (
        <Button kind="secondary" disabled={busy} onClick={make}>
          {busy ? TEXT.room.working : TEXT.room.makeInvite}
        </Button>
      )}
      <p>{TEXT.room.manualHostStep2}</p>
      <textarea placeholder={TEXT.room.pasteHere} value={reply} onChange={(e) => setReply(e.target.value)} rows={3} />
      <Button disabled={!invite || !reply.trim()} onClick={connect}>
        {TEXT.room.connect}
      </Button>
      {msg && <p className="small">{msg}</p>}
    </div>
  );
}

/** Guest side of the copy-paste invite flow. */
export function ManualGuest({ api = session }: { api?: { joinManual(invite: string): Promise<string> } }) {
  const [invite, setInvite] = useState('');
  const [reply, setReply] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const make = async () => {
    setBusy(true);
    setMsg('');
    try {
      const code = await api.joinManual(invite);
      setReply(code);
      await copyText(code);
    } catch {
      setMsg(TEXT.room.badCode);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="manual">
      <h3>{TEXT.room.manualTitle}</h3>
      <p className="muted small">{TEXT.room.manualHint}</p>
      <p>{TEXT.room.manualGuestStep1}</p>
      <textarea placeholder={TEXT.room.pasteHere} value={invite} onChange={(e) => setInvite(e.target.value)} rows={3} />
      <Button kind="secondary" disabled={!invite.trim() || busy} onClick={make}>
        {busy ? TEXT.room.working : TEXT.room.makeReply}
      </Button>
      {reply && (
        <>
          <p>{TEXT.room.manualGuestStep2}</p>
          <div className="code-box">
            <textarea readOnly value={reply} onFocus={(e) => e.target.select()} rows={3} />
            <Button kind="secondary" onClick={() => void copyText(reply)}>
              {TEXT.room.copyLink}
            </Button>
          </div>
        </>
      )}
      {msg && <p className="small">{msg}</p>}
    </div>
  );
}
