import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { sfx } from '../../audio/sfxEngine';
import { BackspaceIcon, EnterIcon } from '../icons';

const ROW1 = 'qwertyuiop'.split('');
const ROW2 = 'asdfghjkl'.split('');
const ROW3 = 'zxcvbnm'.split('');

/** How long a key must be held before its accent pop-up opens (R-KEY-7). */
const LONG_PRESS_MS = 380;

export interface KeyboardLabels {
  keyboard: string;
  backspace: string;
  accentsFor: (letter: string) => string;
}

const DEFAULT_LABELS: KeyboardLabels = {
  keyboard: 'Keyboard',
  backspace: 'Backspace',
  accentsFor: (l) => `Accents for ${l}`,
};

export interface KeyboardProps {
  onLetter: (ch: string) => void;
  onBackspace: () => void;
  /** Omit to hide the Enter key (e.g. when the screen has its own submit button). */
  onEnter?: () => void;
  disabled?: boolean;
  /** Icon shown on the Enter key (defaults to the return arrow). */
  enterIcon?: ReactNode;
  /** Accented letters per base key, offered by long-press (R-KEY-7). Omit for a–z only. */
  accents?: Readonly<Record<string, readonly string[]>>;
  labels?: KeyboardLabels;
}

interface KeyProps {
  label: ReactNode;
  ariaLabel: string;
  span: number;
  start?: number;
  variant?: 'letter' | 'enter' | 'back';
  onPress: () => void;
  disabled?: boolean;
  repeat?: boolean;
}

function Key({ label, ariaLabel, span, start, variant = 'letter', onPress, disabled, repeat }: KeyProps) {
  const [pressed, setPressed] = useState(false);
  const timers = useRef<{ delay?: number; interval?: number }>({});

  const stop = () => {
    window.clearTimeout(timers.current.delay);
    window.clearInterval(timers.current.interval);
    setPressed(false);
  };

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (disabled) return;
    setPressed(true);
    sfx.play('key');
    onPress();
    if (repeat) {
      timers.current.delay = window.setTimeout(() => {
        timers.current.interval = window.setInterval(onPress, 70);
      }, 420);
    }
  };

  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label={ariaLabel}
      className={`key key-${variant}${pressed ? ' is-pressed' : ''}`}
      style={{ gridColumn: `${start ?? 'auto'} / span ${span}` }}
      onPointerDown={down}
      onPointerUp={stop}
      onPointerCancel={stop}
      onPointerLeave={stop}
      onContextMenu={(e) => e.preventDefault()}
      onClick={(e) => e.preventDefault()}
      disabled={disabled}
    >
      {label}
    </button>
  );
}

interface PopupPos {
  left?: number;
  right?: number;
  bottom: number;
}

/** Above the key, opening towards the middle of the screen so it never runs off an edge. */
function popupPosition(r: DOMRect): PopupPos {
  const bottom = window.innerHeight - r.top + 8;
  const margin = 8;
  if (r.left + r.width / 2 < window.innerWidth / 2) return { left: Math.max(margin, r.left - margin), bottom };
  return { right: Math.max(margin, window.innerWidth - r.right - margin), bottom };
}

interface AccentKeyProps {
  letter: string;
  accents: readonly string[];
  span: number;
  start?: number;
  disabled?: boolean;
  onLetter: (ch: string) => void;
  popupLabel: string;
}

/**
 * A letter key with accented forms (R-KEY-7). A quick tap types the plain letter on release.
 * Holding it opens a pop-up above the key: slide onto an accent and let go to type it, or let go
 * first and then tap an accent. Tapping anywhere else closes the pop-up.
 */
function AccentKey({ letter, accents, span, start, disabled, onLetter, popupLabel }: AccentKeyProps) {
  const [pressed, setPressed] = useState(false);
  const [popup, setPopup] = useState<PopupPos | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const holding = useRef(false);

  const close = () => {
    setPopup(null);
    setHover(null);
  };

  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (disabled) close();
  }, [disabled]);

  // A tap outside an open pop-up closes it.
  useEffect(() => {
    if (!popup) return;
    const onDown = (e: globalThis.PointerEvent) => {
      if (holding.current) return;
      const t = e.target as Element | null;
      if (!t?.closest?.('.accent-pop')) close();
    };
    window.addEventListener('pointerdown', onDown, true);
    return () => window.removeEventListener('pointerdown', onDown, true);
  }, [popup]);

  const accentAt = (x: number, y: number): number | null => {
    const el = document.elementFromPoint(x, y)?.closest?.('[data-accent-index]');
    return el ? Number(el.getAttribute('data-accent-index')) : null;
  };

  const type = (ch: string) => {
    sfx.play('key');
    onLetter(ch);
  };

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    if (disabled) return;
    holding.current = true;
    setPressed(true);
    close();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    timer.current = window.setTimeout(() => {
      const r = btn.current?.getBoundingClientRect();
      if (!r) return;
      setPopup(popupPosition(r));
      setHover(null);
    }, LONG_PRESS_MS);
  };

  const move = (e: PointerEvent<HTMLButtonElement>) => {
    if (!holding.current || !popup) return;
    setHover(accentAt(e.clientX, e.clientY));
  };

  const up = (e: PointerEvent<HTMLButtonElement>) => {
    if (!holding.current) return;
    holding.current = false;
    window.clearTimeout(timer.current);
    setPressed(false);
    if (!popup) {
      if (!disabled) type(letter);
      return;
    }
    const i = accentAt(e.clientX, e.clientY);
    if (i !== null) {
      type(accents[i]);
      close();
    }
    // Released elsewhere: the pop-up stays open so the child can tap an accent.
  };

  const cancel = () => {
    holding.current = false;
    window.clearTimeout(timer.current);
    setPressed(false);
  };

  return (
    <>
      <button
        ref={btn}
        type="button"
        tabIndex={-1}
        aria-label={letter}
        aria-haspopup="true"
        className={`key key-letter key-has-accents${pressed ? ' is-pressed' : ''}`}
        style={{ gridColumn: `${start ?? 'auto'} / span ${span}` }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={cancel}
        onContextMenu={(e) => e.preventDefault()}
        onClick={(e) => e.preventDefault()}
        disabled={disabled}
      >
        {letter}
        <span className="key-dot" aria-hidden="true" />
      </button>
      {popup &&
        createPortal(
          <div
            className="accent-pop"
            role="group"
            aria-label={popupLabel}
            style={popup}
            onContextMenu={(e) => e.preventDefault()}
          >
            {accents.map((ch, i) => (
              <button
                key={ch}
                type="button"
                tabIndex={-1}
                data-accent-index={i}
                aria-label={ch}
                className={`accent-key${hover === i ? ' is-hover' : ''}`}
                onPointerDown={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  type(ch);
                  close();
                }}
                onClick={(e) => e.preventDefault()}
              >
                {ch}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  );
}

/** Custom QWERTY keyboard (R-KEY-1..4, R-KEY-7). Never uses a focusable input (R-KEY-2). */
export default function Keyboard({
  onLetter,
  onBackspace,
  onEnter,
  disabled,
  enterIcon,
  accents,
  labels = DEFAULT_LABELS,
}: KeyboardProps) {
  const letterKey = (c: string, start?: number) => {
    const forms = accents?.[c];
    if (forms && forms.length > 0) {
      return (
        <AccentKey
          key={c}
          letter={c}
          accents={forms}
          span={2}
          start={start}
          disabled={disabled}
          onLetter={onLetter}
          popupLabel={labels.accentsFor(c)}
        />
      );
    }
    return <Key key={c} label={c} ariaLabel={c} span={2} start={start} disabled={disabled} onPress={() => onLetter(c)} />;
  };

  return (
    <div className="keyboard" role="group" aria-label={labels.keyboard} onContextMenu={(e) => e.preventDefault()}>
      <div className="kb-row">{ROW1.map((c) => letterKey(c))}</div>
      <div className="kb-row">{ROW2.map((c, i) => letterKey(c, 2 + i * 2))}</div>
      <div className="kb-row">
        {onEnter && (
          <Key
            label={enterIcon ?? <EnterIcon size={28} />}
            ariaLabel="Enter"
            span={3}
            variant="enter"
            disabled={disabled}
            onPress={onEnter}
          />
        )}
        {ROW3.map((c, i) => letterKey(c, i === 0 ? 4 : undefined))}
        <Key
          label={<BackspaceIcon size={28} />}
          ariaLabel={labels.backspace}
          span={3}
          variant="back"
          repeat
          disabled={disabled}
          onPress={onBackspace}
        />
      </div>
    </div>
  );
}
