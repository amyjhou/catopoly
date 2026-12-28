import { useEffect, useState, useSyncExternalStore } from 'react';
import { AI, APP, FAMILIES, FAMILY_IDS, TEXT, type FamilyId } from '../../config';
import { play as sound } from '../../audio/audio';
import { bossOf } from '../../hogs/engine';
import { hogLink, hogs, type HogSeat } from '../../hogs/session';
import { randomFamilies } from '../../hogs/ai';
import { Button, Icon, Sheet, TokenPicker, copyText } from '../common';
import { SoundPanel } from '../Home';
import { ManualGuest, ManualHost } from '../Manual';
import { cardArt, FullCard } from './HogCard';
import { Match } from './Match';
import { CardGallery, RulesSheet } from './Rules';
import './hogs.css';

const T = TEXT.hogs;
const SLOW_MS = 15000;
const useHogs = () => useSyncExternalStore(hogs.subscribe, hogs.get);

/** Every screen of the card game. */
export function HogsApp() {
  const { screen } = useHogs();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);
  if (screen === 'home') return <HogsHome />;
  if (screen === 'cards') return <AllCards />;
  if (screen === 'join') return <JoinCards />;
  if (screen === 'lobby') return <Lobby />;
  if (screen === 'match') return <Match />;
  return null;
}

function Head({ title, back, onBack }: { title: string; back: string; onBack: () => void }) {
  return (
    <header className="page-head">
      <Button kind="ghost" onClick={onBack}>
        ← {back}
      </Button>
      <h1>{title}</h1>
    </header>
  );
}

function HogsHome() {
  useHogs();
  const [panel, setPanel] = useState<null | 'rules' | 'sound'>(null);
  const taught = hogs.taught();
  const learn = (
    <div className={`card hog-learn ${taught ? '' : 'first'}`}>
      <img src={cardArt('mittens')} alt={T.tutorial.teacher} />
      <div>
        <h2>{T.home.learn}</h2>
        <p>{taught ? T.home.learnHint : T.home.learnFirst}</p>
        <div className="row">
          <Button kind={taught ? 'secondary' : 'primary'} onClick={() => hogs.startTutorial()}>
            {T.home.learn}
          </Button>
          {!taught && (
            <Button kind="ghost" onClick={() => hogs.markTaught()}>
              {T.home.skip}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
  return (
    <div className="page hog-home">
      <header className="page-head">
        <Button kind="ghost" onClick={() => hogs.close()}>
          ← {T.home.back}
        </Button>
      </header>
      <div className="hog-hero">
        <div className="hog-fan" aria-hidden="true">
          <FullCard id="duchess" />
          <FullCard id="biscuit" />
          <FullCard id="domino" />
        </div>
        <h1 className="logo">{T.title}</h1>
        <p className="tagline">{T.tagline}</p>
      </div>
      {hogs.hasSave() && (
        <div className="card resume-card">
          <p>{T.home.resumeHint}</p>
          <div className="row">
            <Button onClick={() => hogs.resume()}>{T.home.resume}</Button>
            <Button kind="ghost" onClick={() => hogs.discardSave()}>
              {TEXT.misc.discard}
            </Button>
          </div>
        </div>
      )}
      {!taught && learn}
      <div className="home-choices">
        <div className="card choice">
          <Icon name="sparkling_heart" size={44} />
          <h2>{T.home.online}</h2>
          <p>{TEXT.home.playOnlineHint}</p>
          <div className="row">
            <Button onClick={() => hogs.startHosting()}>{TEXT.home.createRoom}</Button>
            <Button kind="secondary" onClick={() => hogs.openJoin()}>
              {TEXT.home.joinRoom}
            </Button>
          </div>
        </div>
        <div className="card choice">
          <Icon name="robot" size={44} />
          <h2>{T.home.computer}</h2>
          <p>{T.home.computerHint}</p>
          <div className="row">
            <Button onClick={() => hogs.startVsComputer()}>{T.home.computer}</Button>
          </div>
        </div>
      </div>
      {taught && learn}
      <div className="home-links">
        <Button kind="ghost" onClick={() => hogs.showCards()}>
          {T.home.cards}
        </Button>
        <Button kind="ghost" onClick={() => setPanel('rules')}>
          {T.home.rules}
        </Button>
        <Button kind="ghost" onClick={() => setPanel('sound')}>
          {T.home.sound}
        </Button>
      </div>
      {panel === 'rules' && <RulesSheet onClose={() => setPanel(null)} />}
      {panel === 'sound' && <SoundPanel onClose={() => setPanel(null)} />}
    </div>
  );
}

function AllCards() {
  return (
    <div className="page hog-cards">
      <Head title={T.home.cards} back={T.title} onBack={() => hogs.open()} />
      <CardGallery />
    </div>
  );
}

function You({ seat }: { seat: HogSeat }) {
  return (
    <div className="card">
      <h2>{TEXT.setup.yourName}</h2>
      <input className="text-input" value={seat.name} maxLength={20} aria-label={TEXT.setup.yourName} onChange={(e) => hogs.setMe({ name: e.target.value })} />
      <h3>{TEXT.setup.pickToken}</h3>
      <TokenPicker value={seat.token} onChange={(token) => hogs.setMe({ token })} />
    </div>
  );
}

function JoinCards() {
  const snap = useHogs();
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
    <div className="page">
      <Head title={TEXT.room.joinTitle} back={T.title} onBack={() => hogs.open()} />
      <You seat={snap.seats[0]} />
      <div className="card">
        <h2>{TEXT.room.enterCode}</h2>
        <form
          className="row"
          onSubmit={(e) => {
            e.preventDefault();
            if (code.trim()) hogs.joinRoom(code);
          }}
        >
          <input className="text-input code-input" value={code} autoCapitalize="characters" autoComplete="off" maxLength={APP.roomCodeLength} onChange={(e) => setCode(e.target.value.toUpperCase())} aria-label={TEXT.room.enterCode} />
          <Button disabled={!code.trim() || connecting} onClick={() => hogs.joinRoom(code)}>
            {connecting ? TEXT.room.joining : TEXT.room.join}
          </Button>
        </form>
        {connecting && slow && <p className="muted small">{TEXT.room.joinSlow}</p>}
        <Button kind="ghost" onClick={() => setManual((v) => !v)}>
          {TEXT.room.useManual}
        </Button>
        {manual && <ManualGuest api={hogs} />}
      </div>
    </div>
  );
}

/** Pick two families. Tapping a third swaps out the one picked first. */
function DeckPicker({ value, onChange }: { value: [FamilyId, FamilyId]; onChange: (f: [FamilyId, FamilyId]) => void }) {
  const [picked, setPicked] = useState<FamilyId[]>(value);
  const [cards, setCards] = useState<FamilyId | null>(null);
  useEffect(() => setPicked(value), [value[0], value[1]]);
  const tap = (f: FamilyId) => {
    sound('pop');
    const next = picked.includes(f) ? picked.filter((x) => x !== f) : [...picked, f].slice(-2);
    setPicked(next);
    if (next.length === 2) onChange(next as [FamilyId, FamilyId]);
  };
  return (
    <>
      <div className="fam-grid">
        {FAMILY_IDS.map((f) => (
          <div key={f} className={`fam ${picked.includes(f) ? 'on' : ''}`} style={{ ['--fam' as string]: FAMILIES[f].color }}>
            <button className="fam-pick" aria-pressed={picked.includes(f)} onClick={() => tap(f)}>
              <img src={cardArt(bossOf(f))} alt="" draggable={false} />
              <strong>{FAMILIES[f].name}</strong>
              <span>{FAMILIES[f].hint}</span>
            </button>
            <button className="fam-see" aria-label={T.aria.family(FAMILIES[f].name)} onClick={() => setCards(f)}>
              {T.lobby.seeCards}
            </button>
          </div>
        ))}
      </div>
      {picked.length < 2 && <p className="why">{T.lobby.pickTwo}</p>}
      {cards && (
        <Sheet title={T.home.cards} onClose={() => setCards(null)} wide>
          <CardGallery start={cards} />
        </Sheet>
      )}
    </>
  );
}

function Lobby() {
  const snap = useHogs();
  const [host, other] = snap.seats;
  const guest = snap.role === 'guest';
  const mine = guest ? (other ?? host) : host;
  const theirs = guest ? host : other;
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const share = async () => {
    const url = hogLink(snap.roomCode!);
    if (navigator.share) {
      try {
        await navigator.share({ title: T.title, text: TEXT.room.shareHint, url });
        return;
      } catch {
        /* fall back to copy */
      }
    }
    if (await copyText(url)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    }
  };
  return (
    <div className="page setup">
      <Head title={snap.role === 'local' ? T.lobby.titleComputer : T.lobby.titleRoom} back={T.title} onBack={() => hogs.open()} />
      {snap.role === 'host' && snap.roomCode && !other && (
        <div className="card room-card">
          <div className="muted small">{TEXT.room.codeLabel}</div>
          <div className="room-code" aria-live="polite">
            {snap.roomCode}
          </div>
          <p className="muted small">{snap.net === 'connecting' ? TEXT.room.connecting : TEXT.room.shareHint}</p>
          <div className="row center">
            <Button onClick={share}>{copied ? TEXT.room.copied : TEXT.room.copyLink}</Button>
            <Button kind="ghost" onClick={() => setManual((v) => !v)}>
              {TEXT.room.useManual}
            </Button>
          </div>
          {manual && <ManualHost api={hogs} />}
        </div>
      )}
      <div className="card">
        <h2>{T.lobby.yourDeck}</h2>
        <p className="muted small">{T.lobby.deckHint}</p>
        <DeckPicker value={mine.families} onChange={(families) => hogs.setMe({ families })} />
      </div>
      {snap.role === 'local' && theirs ? (
        <div className="card">
          <h2>{T.lobby.level}</h2>
          <div className="segmented" role="radiogroup" aria-label={T.lobby.level}>
            {AI.difficulties.map((d) => (
              <button key={d} role="radio" aria-checked={theirs.difficulty === d} className={theirs.difficulty === d ? 'on' : ''} onClick={() => hogs.setDifficulty(d)}>
                {TEXT.setup.difficultyNames[d]}
              </button>
            ))}
          </div>
          <p className="muted small">{T.lobby.levelHints[theirs.difficulty ?? 'easy']}</p>
          <h3>{T.lobby.theirDeck(theirs.name)}</h3>
          <div className="row">
            <span>{T.lobby.theyPicked(theirs.name, FAMILIES[theirs.families[0]].name, FAMILIES[theirs.families[1]].name)}</span>
            <Button kind="secondary" onClick={() => hogs.setTheirFamilies(randomFamilies())}>
              {T.lobby.surprise}
            </Button>
          </div>
        </div>
      ) : (
        <>
          {theirs && (
            <div className="card hog-them">
              <Icon name={theirs.token} size={44} />
              <span>{T.lobby.theyPicked(theirs.name, FAMILIES[theirs.families[0]].name, FAMILIES[theirs.families[1]].name)}</span>
            </div>
          )}
          <You seat={mine} />
        </>
      )}
      <div className="sticky-cta">
        {guest ? (
          <p className="muted">{T.lobby.waitHost(host.name)}</p>
        ) : (
          <Button className="big" disabled={!other} onClick={() => hogs.start()}>
            {other ? T.lobby.start : T.lobby.waiting}
          </Button>
        )}
      </div>
    </div>
  );
}
