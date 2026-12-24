// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useRef, type ReactNode } from 'react';
import { IconButton } from './Button';
import { PlusIcon } from './icons';

interface Props {
  label: string;
  value: number;
  min: number;
  /** Highest value; none = no limit. */
  max?: number;
  onChange: (v: number) => void;
  decreaseLabel: string;
  increaseLabel: string;
  /** Text shown instead of the number at `min` (e.g. "—" for "none"). */
  minText?: string;
  /** A press starts and ends (e.g. to make a held press one undo step). */
  onPressStart?: () => void;
  onPressEnd?: () => void;
}

/** Holding a button repeats the step after this delay, faster and faster down to `HOLD_FASTEST`. */
export const HOLD_DELAY = 400;
const HOLD_FIRST = 160;
const HOLD_FASTEST = 40;
const HOLD_SPEEDUP = 0.82;

/**
 * − value + with 44px buttons: easier than typing a number with cold fingers. A tap is one step;
 * holding a button keeps stepping, faster the longer it is held.
 */
export function Stepper({ label, value, min, max, onChange, decreaseLabel, increaseLabel, minText, onPressStart, onPressEnd }: Props) {
  // Latest props for the timers: the value moves on while a button is held.
  const latest = useRef({ value, min, max, onChange, onPressEnd });
  latest.current = { value, min, max, onChange, onPressEnd };
  const timer = useRef<number | null>(null);
  const pressed = useRef(false);

  /** One step; false when the end of the range stops it. */
  const step = (dir: 1 | -1): boolean => {
    const { value: v, min: lo, max: hi, onChange: set } = latest.current;
    const next = v + dir;
    if (next < lo || (hi !== undefined && next > hi)) return false;
    latest.current.value = next; // ahead of the re-render, so a fast repeat never repeats a value
    set(next);
    return true;
  };

  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    if (pressed.current) {
      pressed.current = false;
      latest.current.onPressEnd?.();
    }
  };

  const start = (dir: 1 | -1) => {
    stop();
    pressed.current = true;
    onPressStart?.();
    if (!step(dir)) return stop();
    let wait = HOLD_FIRST;
    const repeat = () => {
      if (!step(dir)) return stop();
      wait = Math.max(HOLD_FASTEST, wait * HOLD_SPEEDUP);
      timer.current = window.setTimeout(repeat, wait);
    };
    timer.current = window.setTimeout(repeat, HOLD_DELAY);
  };

  // A button that turns disabled at the end of the range gets no pointerup: listen on the window.
  useEffect(() => {
    window.addEventListener('pointerup', stop);
    window.addEventListener('pointercancel', stop);
    window.addEventListener('blur', stop);
    return () => {
      window.removeEventListener('pointerup', stop);
      window.removeEventListener('pointercancel', stop);
      window.removeEventListener('blur', stop);
      stop();
    };
  }, []);

  const button = (dir: 1 | -1, text: string, disabled: boolean, icon: ReactNode) => (
    <IconButton
      label={text}
      disabled={disabled}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        start(dir);
      }}
      onPointerLeave={stop}
      // The pointer already stepped; a click without a pointer (keyboard: detail 0) steps once here.
      onClick={(e) => {
        if (e.detail === 0) step(dir);
      }}
      onContextMenu={(e) => e.preventDefault()}
      className="touch-manipulation border border-line bg-panel [-webkit-touch-callout:none] disabled:opacity-35"
    >
      {icon}
    </IconButton>
  );

  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-[15px] font-semibold">{label}</span>
      <div className="flex items-center gap-2" role="group" aria-label={label}>
        {button(
          -1,
          decreaseLabel,
          value <= min,
          <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden>
            <path d="M5 12h14" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" />
          </svg>,
        )}
        <output className="min-w-10 text-center font-serif text-2xl font-semibold tabular-nums" aria-live="polite">
          {value === min && minText ? minText : value}
        </output>
        {button(1, increaseLabel, max !== undefined && value >= max, <PlusIcon />)}
      </div>
    </div>
  );
}
