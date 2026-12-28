import { useEffect, useState, useSyncExternalStore } from 'react';
import { APP, AUDIO, TEXT } from '../config';
import { music, soundSettings } from '../audio/audio';
import { hogs } from '../hogs/session';
import { hasSave, session } from '../net/session';
import { Button, Icon, Sheet } from './common';
import { cardArt } from './hogs/HogCard';

type BeforeInstallPrompt = Event & { prompt: () => Promise<void> };

export function Home() {
  const [panel, setPanel] = useState<null | 'how' | 'credits' | 'sound'>(null);
  const [saved, setSaved] = useState(hasSave());
  const [install, setInstall] = useState<BeforeInstallPrompt | null>(null);

  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault();
      setInstall(e as BeforeInstallPrompt);
    };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);

  return (
    <div className="home">
      <div className="home-hero">
        <div className="hero-cats">
          <Icon name="cat_face" className="hero-cat c1" />
          <Icon name="black_cat" className="hero-cat c2" />
          <Icon name="yarn" className="hero-cat c3" />
        </div>
        <h1 className="logo">{APP.name}</h1>
        <p className="tagline">{APP.tagline}</p>
      </div>

      {saved && (
        <div className="card resume-card">
          <p>{TEXT.misc.resumeHint}</p>
          <div className="row">
            <Button onClick={() => session.resume()}>{TEXT.home.resume}</Button>
            <Button
              kind="ghost"
              onClick={() => {
                session.discardSave();
                setSaved(null);
              }}
            >
              {TEXT.misc.discard}
            </Button>
          </div>
        </div>
      )}

      <div className="home-choices">
        <div className="card choice">
          <Icon name="sparkling_heart" size={44} />
          <h2>{TEXT.home.playOnline}</h2>
          <p>{TEXT.home.playOnlineHint}</p>
          <div className="row">
            <Button onClick={() => session.startHosting()}>{TEXT.home.createRoom}</Button>
            <Button kind="secondary" onClick={() => session.openJoin()}>
              {TEXT.home.joinRoom}
            </Button>
          </div>
        </div>
        <div className="card choice">
          <Icon name="robot" size={44} />
          <h2>{TEXT.home.playLocal}</h2>
          <p>{TEXT.home.playLocalHint}</p>
          <div className="row">
            <Button onClick={() => session.startLocalSetup()}>{TEXT.home.playLocal}</Button>
          </div>
        </div>
      </div>

      <div className="card hog-promo">
        <div className="hog-promo-art" aria-hidden="true">
          <img src={cardArt('biscuit')} alt="" />
          <img src={cardArt('domino')} alt="" />
          <img src={cardArt('marigold')} alt="" />
        </div>
        <div>
          <h2>{TEXT.home.cardGame}</h2>
          <p>{TEXT.home.cardGameHint}</p>
          <Button onClick={() => hogs.open()}>{TEXT.home.cardGameOpen}</Button>
        </div>
      </div>

      <div className="home-links">
        <Button kind="ghost" onClick={() => setPanel('how')}>
          {TEXT.home.howTo}
        </Button>
        <Button kind="ghost" onClick={() => setPanel('sound')}>
          {TEXT.home.settings}
        </Button>
        <Button kind="ghost" onClick={() => setPanel('credits')}>
          {TEXT.home.credits}
        </Button>
        {install && (
          <Button
            kind="ghost"
            onClick={() => {
              void install.prompt();
              setInstall(null);
            }}
          >
            {TEXT.home.install}
          </Button>
        )}
      </div>

      {panel === 'how' && <HowTo onClose={() => setPanel(null)} />}
      {panel === 'credits' && <Credits onClose={() => setPanel(null)} />}
      {panel === 'sound' && <SoundPanel onClose={() => setPanel(null)} />}
    </div>
  );
}

export function HowTo({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title={TEXT.howTo.title} onClose={onClose} wide>
      <div className="prose">
        {TEXT.howTo.sections.map((s) => (
          <section key={s.h}>
            <h3>{s.h}</h3>
            <p>{s.p}</p>
          </section>
        ))}
      </div>
    </Sheet>
  );
}

export function Credits({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title={TEXT.credits.title} onClose={onClose} wide>
      <div className="prose">
        <p>{TEXT.credits.intro}</p>
        <ul className="credits">
          {[...TEXT.credits.items, ...AUDIO.tracks.map((t) => ({ what: t.title, who: t.artist, license: t.license, url: t.url }))].map((c) => (
            <li key={c.what + c.who}>
              <strong>{c.what}</strong>
              <br />
              {c.url ? (
                <a href={c.url} target="_blank" rel="noreferrer">
                  {c.who}
                </a>
              ) : (
                c.who
              )}{' '}
              · {c.license}
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}

export function SoundPanel({ onClose }: { onClose: () => void }) {
  const s = useSyncExternalStore(soundSettings.subscribe, soundSettings.get);
  return (
    <Sheet title={TEXT.settings.title} onClose={onClose}>
      <label className="slider">
        <span>
          <Icon name="musical_note" size={22} /> {TEXT.settings.music}
        </span>
        <input type="range" min={0} max={1} step={0.05} value={s.music} onChange={(e) => soundSettings.set({ music: +e.target.value })} />
      </label>
      <label className="slider">
        <span>
          <Icon name="bell" size={22} /> {TEXT.settings.sfx}
        </span>
        <input type="range" min={0} max={1} step={0.05} value={s.sfx} onChange={(e) => soundSettings.set({ sfx: +e.target.value })} />
      </label>
      <p className="muted small">
        {TEXT.settings.nowPlaying}: {music.currentTitle() ?? TEXT.settings.generative}
      </p>
    </Sheet>
  );
}
