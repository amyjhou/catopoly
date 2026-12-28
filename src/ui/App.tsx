import { useEffect, useState, useSyncExternalStore } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { APP, TEXT, UI } from '../config';
import { unlockAudio } from '../audio/audio';
import { hogs } from '../hogs/session';
import { session } from '../net/session';
import { Button, useSession } from './common';
import { Home } from './Home';
import { Setup } from './Setup';
import { Join } from './Join';
import { Game } from './Game';
import { HogsApp } from './hogs/HogsApp';

export function App() {
  const snap = useSession();
  const cards = useSyncExternalStore(hogs.subscribe, hogs.get);
  const board = cards.screen === 'off';
  const { needRefresh, updateServiceWorker } = useRegisterSW({ onRegisteredSW: watchForUpdates });
  const [refresh, setRefresh] = needRefresh;

  // Invite links: ?room=CODE opens the join screen, and ?cards=CODE the card game's.
  useEffect(() => {
    session.onCardRoom = (room, t, host) => hogs.joinRoom(room, { t, host });
    const query = new URLSearchParams(location.search);
    const cardCode = query.get(APP.cardRoomParam);
    if (cardCode) {
      hogs.openJoin(cardCode);
      history.replaceState(null, '', location.pathname);
      return;
    }
    const code = query.get(APP.roomParam);
    if (code) {
      session.openJoin(code);
      history.replaceState(null, '', location.pathname);
    }
  }, []);

  // Audio can only start after a user gesture (phones are strict about this).
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, []);

  return (
    <>
      {board && snap.screen === 'home' && <Home />}
      {board && snap.screen === 'setup' && <Setup />}
      {board && snap.screen === 'join' && <Join />}
      {board && snap.screen === 'game' && snap.game && <Game />}
      {!board && <HogsApp />}
      {snap.error && <ErrorToast text={snap.error} onDone={() => session.clearError()} />}
      {cards.error && <ErrorToast text={cards.error} onDone={() => hogs.clearError()} />}
      {refresh && (
        <div className="update-bar">
          <span>{TEXT.update.ready}</span>
          <Button kind="secondary" onClick={() => void updateServiceWorker(true)}>
            {TEXT.update.reload}
          </Button>
          <button className="icon-btn" aria-label={TEXT.aria.close} onClick={() => setRefresh(false)}>
            ✕
          </button>
        </div>
      )}
    </>
  );
}

/**
 * Looks for a new version every minute while the app is open, and straight
 * away when it comes back to the front (opening the Home Screen app again).
 * A new version shows the update bar. This only asks the website, not GitHub
 * Actions, so once a minute is light.
 */
function watchForUpdates(swUrl: string, reg: ServiceWorkerRegistration | undefined) {
  if (!reg) return;
  let last = 0;
  const check = async () => {
    if (document.visibilityState !== 'visible' || !navigator.onLine || reg.installing) return;
    if (Date.now() - last < UI.updateCheckMs / 2) return;
    last = Date.now();
    try {
      // Skip the check if the site can't be reached, so offline play stays quiet.
      const res = await fetch(swUrl, { cache: 'no-store', headers: { 'cache-control': 'no-cache' } });
      if (res.ok) await reg.update();
    } catch {
      // Offline or the site is down; try again next time.
    }
  };
  setInterval(check, UI.updateCheckMs);
  document.addEventListener('visibilitychange', check);
  window.addEventListener('focus', check);
}

function ErrorToast({ text, onDone }: { text: string; onDone: () => void }) {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    setShown(true);
    const id = setTimeout(() => {
      setShown(false);
      onDone();
    }, 3500);
    return () => clearTimeout(id);
  }, [text]);
  if (!shown) return null;
  return (
    <div className="toast toast-error" role="alert" onClick={onDone}>
      {text}
    </div>
  );
}
