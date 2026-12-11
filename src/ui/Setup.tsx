import { useState } from 'react';
import { AI, APP, KIBBLE, RULES, TEXT, money, type BoardId } from '../config';
import { session } from '../net/session';
import { Button, Icon, TokenPicker, copyText, useSession } from './common';
import { ManualHost } from './Manual';

export function Setup() {
  const snap = useSession();
  const profile = session.getProfile();
  const { lobby, role, roomCode, online } = snap;
  const isGuest = role === 'guest';
  const isHost = role === 'host';
  const canEdit = !isGuest;
  const taken = lobby.seats.filter((s) => s.id !== profile.pid).map((s) => s.token);
  const [copied, setCopied] = useState(false);
  const [showManual, setShowManual] = useState(false);
  const link = roomCode ? `${location.origin}${location.pathname}?${APP.roomParam}=${roomCode}` : '';

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: APP.name, text: TEXT.room.shareHint, url: link });
        return;
      } catch {
        /* fall back to copy */
      }
    }
    if (await copyText(link)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };

  return (
    <div className="setup page">
      <header className="page-head">
        <Button kind="ghost" onClick={() => session.goHome()}>
          ← {TEXT.setup.back}
        </Button>
        <h1>{role === 'local' ? TEXT.setup.titleLocal : TEXT.setup.titleHost}</h1>
      </header>

      {isHost && roomCode && (
        <div className="card room-card">
          <div className="muted small">{TEXT.room.codeLabel}</div>
          <div className="room-code" aria-live="polite">
            {roomCode}
          </div>
          <p className="muted small">{snap.net === 'connecting' ? TEXT.room.connecting : TEXT.room.shareHint}</p>
          <div className="row center">
            <Button onClick={share}>{copied ? TEXT.room.copied : TEXT.room.copyLink}</Button>
            <Button kind="ghost" onClick={() => setShowManual((v) => !v)}>
              {TEXT.room.useManual}
            </Button>
          </div>
          {showManual && <ManualHost />}
        </div>
      )}

      <div className="card">
        <h2>{TEXT.setup.yourName}</h2>
        <input className="text-input" value={profile.name} maxLength={20} onChange={(e) => session.setProfile({ name: e.target.value })} />
        <h3>{TEXT.setup.pickToken}</h3>
        <TokenPicker value={profile.token} taken={taken} onChange={(token) => session.setProfile({ token })} />
      </div>

      <div className="card">
        <h2>{TEXT.setup.players}</h2>
        <ul className="seat-list">
          {lobby.seats.map((seat) => (
            <li key={seat.id} className="seat">
              <Icon name={seat.token} size={40} />
              <div className="seat-main">
                {seat.kind === 'human' && seat.id.startsWith('local-') && canEdit ? (
                  <input className="text-input slim" value={seat.name} maxLength={20} onChange={(e) => session.updateSeat(seat.id, { name: e.target.value })} />
                ) : (
                  <strong>
                    {seat.name} {seat.id === profile.pid && <span className="muted">{TEXT.misc.yourSeat}</span>}
                  </strong>
                )}
                <div className="muted small">
                  {seat.kind === 'ai'
                    ? TEXT.setup.difficultyHints[seat.difficulty]
                    : role !== 'local' && seat.id !== profile.pid
                      ? online[seat.id]
                        ? TEXT.setup.online
                        : TEXT.setup.offline
                      : TEXT.setup.human}
                </div>
                {seat.kind === 'ai' && canEdit && (
                  <div className="segmented" role="radiogroup" aria-label={TEXT.setup.difficulty}>
                    {AI.difficulties.map((d) => (
                      <button key={d} role="radio" aria-checked={seat.difficulty === d} className={seat.difficulty === d ? 'on' : ''} onClick={() => session.updateSeat(seat.id, { difficulty: d })}>
                        {TEXT.setup.difficultyNames[d]}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {canEdit && seat.id !== profile.pid && (
                <button className="icon-btn" aria-label={TEXT.setup.remove} onClick={() => session.removeSeat(seat.id)}>
                  ✕
                </button>
              )}
            </li>
          ))}
        </ul>
        {canEdit && lobby.seats.length < RULES.maxPlayers && (
          <div className="row">
            <Button kind="secondary" onClick={() => session.addAi()}>
              + {TEXT.setup.addAi}
            </Button>
            {role === 'local' && (
              <Button kind="secondary" onClick={() => session.addLocalHuman()}>
                + {TEXT.setup.addHuman}
              </Button>
            )}
          </div>
        )}
        {isHost && lobby.seats.length < 2 && <p className="muted small waiting">{TEXT.setup.waitingForGuest}</p>}
      </div>

      <div className="card">
        <h2>{TEXT.setup.board}</h2>
        <div className="chips">
          {(['classic', 'giant'] as BoardId[]).map((b) => (
            <button key={b} disabled={!canEdit} className={`chip ${(lobby.settings.board ?? 'classic') === b ? 'on' : ''}`} onClick={() => session.setSettings({ board: b })}>
              {TEXT.setup.boardNames[b]}
            </button>
          ))}
        </div>
        <p className="muted small">{TEXT.setup.boardHints[lobby.settings.board ?? 'classic']}</p>
      </div>

      <div className="card">
        <h2>{TEXT.setup.options}</h2>
        <Option label={TEXT.setup.startingCash} disabled={!canEdit} value={lobby.settings.startingCash} choices={RULES.startingCashChoices} format={money} onChange={(v) => session.setSettings({ startingCash: v })} />
        <Option label={TEXT.setup.quickDeal} hint={TEXT.setup.quickDealHint} disabled={!canEdit} value={lobby.settings.quickDeal} choices={RULES.quickDealChoices} format={(n) => (n ? TEXT.setup.quickDealValue(n) : TEXT.setup.quickDealOff)} onChange={(v) => session.setSettings({ quickDeal: v })} />
        <Option label={TEXT.setup.roundLimit} disabled={!canEdit} value={lobby.settings.roundLimit} choices={RULES.roundLimitChoices} format={(n) => (n ? TEXT.setup.roundLimitValue(n) : TEXT.setup.roundLimitOff)} onChange={(v) => session.setSettings({ roundLimit: v })} />
        <div className="option">
          <div className="option-label">{TEXT.setup.declineMode}</div>
          <div className="muted small">{TEXT.setup.declineModeHint}</div>
          <div className="chips">
            {(['auction', 'skip'] as const).map((m) => (
              <button key={m} disabled={!canEdit} className={`chip ${(lobby.settings.declineMode ?? 'auction') === m ? 'on' : ''}`} onClick={() => session.setSettings({ declineMode: m })}>
                {m === 'auction' ? TEXT.setup.declineAuction : TEXT.setup.declineSkip}
              </button>
            ))}
          </div>
        </div>
        <Toggle label={TEXT.setup.autoSell} hint={TEXT.setup.autoSellHint} disabled={!canEdit} value={!!lobby.settings.autoSell} onText={TEXT.setup.autoSellOn} offText={TEXT.setup.autoSellOff} onChange={(v) => session.setSettings({ autoSell: v })} />
      </div>

      <div className="card">
        <h2>{TEXT.setup.houseRules}</h2>
        <p className="muted small">{TEXT.setup.houseRulesHint}</p>
        <Toggle label={TEXT.setup.balanced} hint={TEXT.setup.balancedHint} disabled={!canEdit} value={!!lobby.settings.balanced} onChange={(v) => session.setSettings({ balanced: v })} />
        <Toggle label={TEXT.setup.softPaws} hint={TEXT.setup.softPawsHint} disabled={!canEdit} value={!!lobby.settings.softPaws} onChange={(v) => session.setSettings({ softPaws: v })} />
        <Toggle label={TEXT.setup.dividends} hint={TEXT.setup.dividendsHint(KIBBLE.perCat, KIBBLE.perBed)} disabled={!canEdit} value={!!lobby.settings.dividends} onChange={(v) => session.setSettings({ dividends: v })} />
      </div>

      <div className="sticky-cta">
        {isGuest ? (
          <p className="muted center">{TEXT.room.joined}</p>
        ) : (
          <Button disabled={lobby.seats.length < RULES.minPlayers} onClick={() => session.startGame()} className="big">
            {lobby.seats.length < RULES.minPlayers ? TEXT.setup.needPlayers : TEXT.setup.start}
          </Button>
        )}
      </div>
    </div>
  );
}

function Option({ label, hint, value, choices, format, onChange, disabled }: { label: string; hint?: string; value: number; choices: readonly number[]; format: (n: number) => string; onChange: (n: number) => void; disabled?: boolean }) {
  return (
    <div className="option">
      <div className="option-label">{label}</div>
      {hint && <div className="muted small">{hint}</div>}
      <div className="chips">
        {choices.map((c) => (
          <button key={c} disabled={disabled} className={`chip ${value === c ? 'on' : ''}`} onClick={() => onChange(c)}>
            {format(c)}
          </button>
        ))}
      </div>
    </div>
  );
}

function Toggle({ label, hint, value, onChange, disabled, onText = TEXT.setup.on, offText = TEXT.setup.off }: { label: string; hint?: string; value: boolean; onChange: (v: boolean) => void; disabled?: boolean; onText?: string; offText?: string }) {
  return (
    <div className="option">
      <div className="option-label">{label}</div>
      {hint && <div className="muted small">{hint}</div>}
      <div className="chips">
        {[true, false].map((v) => (
          <button key={String(v)} disabled={disabled} className={`chip ${value === v ? 'on' : ''}`} onClick={() => onChange(v)}>
            {v ? onText : offText}
          </button>
        ))}
      </div>
    </div>
  );
}
