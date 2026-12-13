import { useState } from 'react';
import { AI, APP, KIBBLE, PLAYER_COLORS, RULES, TEXT, money, type BoardId } from '../config';
import { eloRange, matchingPreset, profileOf, presetProfile } from '../engine/ai';
import type { AiProfile, SeatConfig } from '../engine/types';
import { session } from '../net/session';
import { Button, Icon, Sheet, TokenPicker, copyText, useSession } from './common';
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
  const [picking, setPicking] = useState<string | null>(null);
  const pickingSeat = lobby.seats.find((s) => s.id === picking) ?? null;
  const [tuning, setTuning] = useState<string | null>(null);
  const tuningSeat = lobby.seats.find((s) => s.id === tuning && s.kind === 'ai') ?? null;
  // Who can change a seat's name and cat here: on this device, everyone; as host, yourself and the AI cats.
  const canEditSeat = (seat: SeatConfig) => !isGuest && (role === 'local' || seat.id === profile.pid || seat.kind === 'ai');
  const editSeat = (seat: SeatConfig, patch: Partial<SeatConfig>) => {
    if (seat.id === profile.pid) session.setProfile(patch);
    else session.updateSeat(seat.id, patch);
  };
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

      {role !== 'local' && (
      <div className="card">
        <h2>{TEXT.setup.yourName}</h2>
        <input className="text-input" value={profile.name} maxLength={20} onChange={(e) => session.setProfile({ name: e.target.value })} />
        <h3>{TEXT.setup.pickToken}</h3>
        <TokenPicker value={profile.token} taken={taken} onChange={(token) => session.setProfile({ token })} />
      </div>
      )}

      <div className="card">
        <h2>{TEXT.setup.players}</h2>
        {role === 'local' && <p className="muted small">{TEXT.setup.tapToChange}</p>}
        <ul className="seat-list">
          {lobby.seats.map((seat, i) => {
            const editable = canEditSeat(seat);
            return (
              <li key={seat.id} className="seat" style={{ ['--pc' as string]: PLAYER_COLORS[i % PLAYER_COLORS.length] }}>
                <button className="seat-avatar" disabled={!editable} aria-label={TEXT.aria.changeToken(seat.name)} onClick={() => setPicking(seat.id)}>
                  <Icon name={seat.token} size={40} />
                  <span className="seat-num">{i + 1}</span>
                </button>
                <div className="seat-main">
                  <div className="seat-top">
                    {editable ? (
                      <input
                        className="text-input slim"
                        value={seat.name}
                        maxLength={20}
                        placeholder={TEXT.setup.namePlaceholder}
                        aria-label={TEXT.aria.seatName(i + 1)}
                        onChange={(e) => editSeat(seat, { name: e.target.value })}
                      />
                    ) : (
                      <strong className="seat-name">
                        {seat.name} {seat.id === profile.pid && <span className="muted">{TEXT.misc.yourSeat}</span>}
                      </strong>
                    )}
                    {canEdit && seat.id !== profile.pid && (
                      <button className="icon-btn" aria-label={`${TEXT.setup.remove} ${seat.name}`} onClick={() => session.removeSeat(seat.id)}>
                        ✕
                      </button>
                    )}
                  </div>
                  <div className="muted small">
                    {seat.kind === 'ai'
                      ? aiSummary(seat)
                      : role !== 'local' && seat.id !== profile.pid
                        ? online[seat.id]
                          ? TEXT.setup.online
                          : TEXT.setup.offline
                        : TEXT.setup.human}
                  </div>
                  {seat.kind === 'ai' && canEdit && (
                    <div className="ai-row">
                      <div className="segmented" role="radiogroup" aria-label={TEXT.setup.difficulty}>
                        {AI.difficulties.map((d) => {
                          const on = matchingPreset(profileOf(seat)) === d;
                          return (
                            <button key={d} role="radio" aria-checked={on} className={on ? 'on' : ''} onClick={() => session.setAiPreset(seat.id, d)}>
                              {TEXT.setup.difficultyNames[d]}
                            </button>
                          );
                        })}
                      </div>
                      <button className={`tune-btn${matchingPreset(profileOf(seat)) ? '' : ' on'}`} onClick={() => setTuning(seat.id)}>
                        {TEXT.setup.tune}
                      </button>
                    </div>
                  )}
                </div>
                {canEdit && lobby.seats.length > 1 && (
                  <div className="seat-order">
                    <button className="order-btn" disabled={i === 0} aria-label={TEXT.aria.moveUp(seat.name)} onClick={() => session.moveSeat(seat.id, -1)}>
                      ▲
                    </button>
                    <button className="order-btn" disabled={i === lobby.seats.length - 1} aria-label={TEXT.aria.moveDown(seat.name)} onClick={() => session.moveSeat(seat.id, 1)}>
                      ▼
                    </button>
                  </div>
                )}
              </li>
            );
          })}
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
        {canEdit && lobby.seats.length >= RULES.maxPlayers && <p className="muted small">{TEXT.setup.maxPlayers(RULES.maxPlayers)}</p>}
        <div className="option first-turn">
          <div className="option-label">{TEXT.setup.firstTurn}</div>
          <div className="muted small">{TEXT.setup.firstTurnHint}</div>
          <div className="chips">
            {(['random', 'list'] as const).map((m) => (
              <button key={m} disabled={!canEdit} className={`chip ${(lobby.settings.firstTurn ?? 'random') === m ? 'on' : ''}`} onClick={() => session.setSettings({ firstTurn: m })}>
                {m === 'random' ? TEXT.setup.firstRandom : TEXT.setup.firstList}
              </button>
            ))}
          </div>
        </div>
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

      {pickingSeat && (
        <Sheet title={TEXT.setup.pickTokenFor(pickingSeat.name)} onClose={() => setPicking(null)}>
          <TokenPicker
            value={pickingSeat.token}
            taken={lobby.seats.filter((x) => x.id !== pickingSeat.id).map((x) => x.token)}
            onChange={(token) => {
              editSeat(pickingSeat, { token });
              setPicking(null);
            }}
          />
        </Sheet>
      )}

      {tuningSeat && <TuneSheet seat={tuningSeat} onClose={() => setTuning(null)} />}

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

/** One line under an AI seat: its preset or "Custom", and its Elo. */
function aiSummary(seat: SeatConfig): string {
  const prof = profileOf(seat);
  const preset = matchingPreset(prof);
  return `${preset ? TEXT.setup.difficultyHints[preset] : TEXT.setup.customHint} ${TEXT.setup.elo(prof.elo)}.`;
}

const STYLE_KEYS = ['caution', 'building', 'trading', 'bidding'] as const;

/** Strength and play style for one AI cat. */
function TuneSheet({ seat, onClose }: { seat: SeatConfig; onClose: () => void }) {
  const prof = profileOf(seat);
  const [lo, hi] = eloRange();
  const set = (patch: Partial<AiProfile>) => session.setAiProfile(seat.id, { ...prof, ...patch });
  return (
    <Sheet title={TEXT.setup.tuneTitle(seat.name)} onClose={onClose}>
      <p className="muted small">{TEXT.setup.tuneIntro}</p>
      <label className="slider tune">
        <span>
          {TEXT.setup.eloLabel} <strong>{prof.elo}</strong>
        </span>
        <input type="range" min={lo} max={hi} step={AI.eloStep} value={Math.min(hi, Math.max(lo, prof.elo))} onChange={(e) => set({ elo: +e.target.value })} />
        <span className="tune-ends muted small">
          <span>{TEXT.setup.difficultyNames.easy}</span>
          <span>{TEXT.setup.difficultyNames.hard}</span>
        </span>
      </label>
      {STYLE_KEYS.map((k) => {
        const t = TEXT.setup.styles[k];
        return (
          <label key={k} className="slider tune">
            <span>{t.label}</span>
            <input type="range" min={0} max={100} step={10} value={prof[k]} onChange={(e) => set({ [k]: +e.target.value })} />
            <span className="tune-ends muted small">
              <span>{t.low}</span>
              <span>{t.high}</span>
            </span>
          </label>
        );
      })}
      <div className="row">
        <Button kind="secondary" onClick={() => session.setAiProfile(seat.id, presetProfile('normal'))}>
          {TEXT.setup.tuneReset}
        </Button>
        <Button onClick={onClose}>{TEXT.setup.tuneDone}</Button>
      </div>
    </Sheet>
  );
}
