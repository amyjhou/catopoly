import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { APP, TEXT } from '../config';
import { unlockAudio } from '../audio/audio';
import { session } from '../net/session';
import { Button, useSession } from './common';
import { Home } from './Home';
import { Setup } from './Setup';
import { Join } from './Join';
import { Game } from './Game';

export function App() {
  const snap = useSession();
  const { needRefresh, updateServiceWorker } = useRegisterSW();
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
