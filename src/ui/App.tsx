import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { APP, TEXT, UI } from '../config';
import { unlockAudio } from '../audio/audio';
import { session } from '../net/session';
import { Button, useSession } from './common';
import { Home } from './Home';
import { Setup } from './Setup';
import { Join } from './Join';
import { Game } from './Game';

export function App() {
  const snap = useSession();
  const { needRefresh, updateServiceWorker } = useRegisterSW({ onRegisteredSW: watchForUpdates });
  const [refresh, setRefresh] = needRefresh;

  // Invite links: ?room=CODE opens the join screen.
  useEffect(() => {
    const code = new URLSearchParams(location.search).get(APP.roomParam);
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
      {snap.screen === 'home' && <Home />}
      {snap.screen === 'setup' && <Setup />}
      {snap.screen === 'join' && <Join />}
      {snap.screen === 'game' && snap.game && <Game />}
      {snap.error && <ErrorToast text={snap.error} />}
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

function ErrorToast({ text }: { text: string }) {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    setShown(true);
    const id = setTimeout(() => {
      setShown(false);
      session.clearError();
    }, 3500);
    return () => clearTimeout(id);
  }, [text]);
  if (!shown) return null;
  return (
    <div className="toast toast-error" role="alert" onClick={() => session.clearError()}>
      {text}
    </div>
  );
}
