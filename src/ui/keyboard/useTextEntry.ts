import { useCallback, useEffect, useRef, useState } from 'react';

export interface TextEntryHandlers {
  onEnter?: () => void;
  /** Called when a letter is added or removed (e.g. to clear a wobble). */
  onChange?: (value: string) => void;
}

/**
 * Text state fed by the on-screen keyboard AND the physical keyboard (R-KEY-3, R-KEY-5).
 * `enabled=false` ignores physical keys (e.g. while a dialog is open).
 */
const isAsciiLetter = (ch: string) => /^[a-z]$/i.test(ch);

/**
 * `isAllowed` decides which physical-keyboard characters are accepted (default a–z). Lessons in
 * Portuguese, French and Spanish also accept that language's accented letters.
 */
export function useTextEntry(
  maxLength: number,
  enabled: boolean,
  handlers: TextEntryHandlers = {},
  isAllowed: (ch: string) => boolean = isAsciiLetter,
) {
  const [value, setValue] = useState('');
  const valueRef = useRef('');
  const handlersRef = useRef(handlers);
  useEffect(() => {
    handlersRef.current = handlers;
  });

  const set = useCallback((v: string) => {
    valueRef.current = v;
    setValue(v);
    handlersRef.current.onChange?.(v);
  }, []);

  const letter = useCallback(
    (ch: string) => {
      if (valueRef.current.length >= maxLength) return;
      set((valueRef.current + ch.toLowerCase()).normalize('NFC'));
    },
    [maxLength, set],
  );
  const backspace = useCallback(() => {
    if (valueRef.current.length === 0) return;
    // Remove one whole letter (NFC keeps accented letters as one code unit).
    set(Array.from(valueRef.current).slice(0, -1).join(''));
  }, [set]);
  const enter = useCallback(() => handlersRef.current.onEnter?.(), []);
  const clear = useCallback(() => set(''), [set]);

  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key.length === 1 && isAllowed(e.key)) {
        e.preventDefault();
        letter(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspace();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (!e.repeat) enter();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled, letter, backspace, enter, isAllowed]);

  const getValue = useCallback(() => valueRef.current, []);

  return { value, setValue: set, getValue, letter, backspace, enter, clear };
}
