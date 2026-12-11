import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { TEXT, TOKENS } from '../config';
import { play } from '../audio/audio';
import { session } from '../net/session';

export const icon = (name: string) => `${import.meta.env.BASE_URL}icons/${name}.svg`;

export function Icon({ name, size, className, alt = '' }: { name: string; size?: number | string; className?: string; alt?: string }) {
  return <img src={icon(name)} alt={alt} className={`icon ${className ?? ''}`} style={size ? { width: size, height: size } : undefined} draggable={false} />;
}

export function useSession() {
  return useSyncExternalStore(session.subscribe, session.get);
}

export function Button({
  children,
  onClick,
  kind = 'primary',
  disabled,
  className,
  title,
}: {
  children: ReactNode;
  onClick?: () => void;
  kind?: 'primary' | 'secondary' | 'ghost' | 'danger';
  disabled?: boolean;
  className?: string;
  title?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      className={`btn btn-${kind} ${className ?? ''}`}
      disabled={disabled}
      onClick={() => {
        play('tap');
        onClick?.();
      }}
    >
      {children}
    </button>
  );
}

const PIPS: Record<number, [number, number][]> = {
  1: [[50, 50]],
  2: [[28, 28], [72, 72]],
  3: [[28, 28], [50, 50], [72, 72]],
  4: [[28, 28], [72, 28], [28, 72], [72, 72]],
  5: [[28, 28], [72, 28], [50, 50], [28, 72], [72, 72]],
  6: [[28, 26], [72, 26], [28, 50], [72, 50], [28, 74], [72, 74]],
};

export function Die({ value, rolling }: { value: number; rolling: boolean }) {
  const [shown, setShown] = useState(value);
  const ref = useRef<SVGSVGElement>(null);
  const wasRolling = useRef(rolling);
  useEffect(() => {
    // Land with a squash and a bounce.
    if (wasRolling.current && !rolling && !reducedMotion()) {
      ref.current?.animate?.(
        [
          { transform: 'translateY(-14%) rotate(-8deg)' },
          { transform: 'translateY(0) scale(1.22, 0.78)', offset: 0.35 },
          { transform: 'translateY(-6%) scale(0.92, 1.1)', offset: 0.6 },
          { transform: 'translateY(0) scale(1.04, 0.97)', offset: 0.8 },
          { transform: 'none' },
        ],
        { duration: 460, easing: 'ease-out' },
      );
    }
    if (wasRolling.current && !rolling) setTimeout(() => play('land'), 120 + Math.random() * 60);
    wasRolling.current = rolling;
  }, [rolling]);
  useEffect(() => {
    if (!rolling) {
      setShown(value);
      return;
    }
    const id = setInterval(() => setShown(1 + Math.floor(Math.random() * 6)), 70);
    return () => clearInterval(id);
  }, [rolling, value]);
  return (
    <svg ref={ref} viewBox="0 0 100 100" className={`die ${rolling ? 'rolling' : ''}`}>
      <rect x="4" y="4" width="92" height="92" rx="22" className="die-face" />
      {PIPS[shown].map(([x, y], i) => (
        // Paw-print pips: a toe bean cluster for each pip.
        <g key={i} transform={`translate(${x} ${y})`} className="pip">
          <ellipse cx="0" cy="2" rx="7" ry="6" />
          <circle cx="-6" cy="-6" r="2.6" />
          <circle cx="0" cy="-8.5" r="2.6" />
          <circle cx="6" cy="-6" r="2.6" />
        </g>
      ))}
    </svg>
  );
}

/**
 * While any sheet is open, pin the page behind it in place, so a swipe on the
 * sheet scrolls the sheet and not the board underneath (iPhones otherwise
 * pass the swipe through). The page goes back to where it was on close.
 */
let openSheets = 0;
let savedScroll = 0;
function lockPage() {
  if (openSheets++ > 0) return;
  savedScroll = window.scrollY;
  const b = document.body.style;
  b.position = 'fixed';
  b.top = `-${savedScroll}px`;
  b.left = '0';
  b.right = '0';
  b.overflow = 'hidden';
  document.documentElement.style.overflow = 'hidden';
}
function unlockPage() {
  if (--openSheets > 0) return;
  const b = document.body.style;
  b.position = b.top = b.left = b.right = b.overflow = '';
  document.documentElement.style.overflow = '';
  window.scrollTo(0, savedScroll);
}

/** True when the person has asked their device for less motion. */
export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

const SHEET_CLOSE_MS = 180;

export function Sheet({ children, onClose, title, wide }: { children: ReactNode; onClose?: () => void; title?: ReactNode; wide?: boolean }) {
  const [closing, setClosing] = useState(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const closingRef = useRef(false);
  // Slide the sheet away first, then tell the parent it closed.
  const requestClose = useCallback(() => {
    if (!closeRef.current) return;
    if (closingRef.current) return;
    if (reducedMotion()) return closeRef.current();
    closingRef.current = true;
    setClosing(true);
    setTimeout(() => closeRef.current?.(), SHEET_CLOSE_MS);
  }, []);
  useEffect(() => {
    lockPage();
    return unlockPage;
  }, []);
  useEffect(() => {
    if (!onClose) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && requestClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose, requestClose]);
  return (
    <div className={`sheet-backdrop ${closing ? 'closing' : ''}`} onClick={onClose ? requestClose : undefined}>
      <div className={`sheet ${wide ? 'sheet-wide' : ''} ${closing ? 'closing' : ''}`} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-grip" />
        {(title || onClose) && (
          <div className="sheet-head">
            <h2>{title}</h2>
            {onClose && (
              <button className="icon-btn" aria-label={TEXT.aria.close} onClick={requestClose}>
                ✕
              </button>
            )}
          </div>
        )}
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}

export function TokenPicker({ value, onChange, taken = [] }: { value: string; onChange: (t: string) => void; taken?: string[] }) {
  return (
    <div className="token-picker">
      {TOKENS.map((t) => (
        <button
          key={t.id}
          type="button"
          className={`token-choice ${value === t.id ? 'selected' : ''}`}
          disabled={taken.includes(t.id) && value !== t.id}
          aria-label={TEXT.aria.token(t.label)}
          aria-pressed={value === t.id}
          onClick={() => {
            play('pop');
            onChange(t.id);
          }}
        >
          <Icon name={t.id} />
        </button>
      ))}
    </div>
  );
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  }
}
