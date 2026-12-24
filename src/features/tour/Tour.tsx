// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useId, useLayoutEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../../i18n';
import { markTourSeen, useOnboarding, type TourName } from '../../store/onboarding';
import { Button } from '../../ui/Button';
import { tourSteps, tourTarget, type TourContext, type TourStep } from './tours';

/** Room around the highlighted control. */
const PAD = 6;

/**
 * The first-visit tour of a screen: the page goes dark except for one control at a time, and a
 * card in the thumb zone (or at the top, when the control is down there) says what it does.
 * "Next" moves on, "Skip all" ends it; either way the screen does not show it again (Profile ›
 * Help brings it back). While it is open nothing under it can be tapped.
 */
export function Tour({ name, ready, context }: { name: TourName; ready: boolean; context?: TourContext }) {
  const seen = useOnboarding().seen.includes(name);
  const [steps, setSteps] = useState<TourStep[] | null>(null);
  const [index, setIndex] = useState(0);
  const examples = context?.examples;

  // Start once the screen has drawn its controls; keep only the steps whose control is there.
  useEffect(() => {
    if (seen || !ready) {
      setSteps(null);
      return;
    }
    const id = window.setTimeout(() => {
      const available = tourSteps(name, { examples }).filter((s) => !s.target || tourTarget(s));
      if (available.length === 0) markTourSeen(name);
      else {
        setIndex(0);
        setSteps(available);
      }
    }, 350);
    return () => window.clearTimeout(id);
  }, [name, seen, ready, examples]);

  if (!steps || seen) return null;
  const step = steps[Math.min(index, steps.length - 1)]!;
  const last = index >= steps.length - 1;
  const finish = () => {
    setSteps(null);
    markTourSeen(name);
  };
  return (
    <TourCard
      step={step}
      index={index}
      count={steps.length}
      last={last}
      onNext={() => (last ? finish() : setIndex(index + 1))}
      onSkip={finish}
    />
  );
}

interface Rect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function useTargetRect(step: TourStep): Rect | null {
  const [rect, setRect] = useState<Rect | null>(null);
  useLayoutEffect(() => {
    const el = tourTarget(step);
    if (!el) {
      setRect(null);
      return;
    }
    const measure = () => {
      const r = el.getBoundingClientRect();
      setRect({ top: r.top, left: r.left, width: r.width, height: r.height });
    };
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    measure();
    // A smooth scroll or a late layout moves it: follow for a moment, then on resize and scroll.
    const ids = [120, 300, 600].map((ms) => window.setTimeout(measure, ms));
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, true);
    return () => {
      ids.forEach((id) => window.clearTimeout(id));
      window.removeEventListener('resize', measure);
      window.removeEventListener('scroll', measure, true);
    };
  }, [step]);
  return rect;
}

function TourCard({
  step,
  index,
  count,
  last,
  onNext,
  onSkip,
}: {
  step: TourStep;
  index: number;
  count: number;
  last: boolean;
  onNext: () => void;
  onSkip: () => void;
}) {
  const rect = useTargetRect(step);
  const titleId = useId();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onSkip();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onSkip]);

  // The card goes where the control is not: at the bottom (thumb zone) unless the control is low.
  const atTop = !!rect && rect.top + rect.height / 2 > window.innerHeight * 0.55;

  return createPortal(
    <div className="fixed inset-0 z-[60]" data-testid="tour">
      {/* Swallows every tap: the screen under the tour is only to look at. */}
      <div className="absolute inset-0" aria-hidden onPointerDown={(e) => e.preventDefault()} />
      {rect ? (
        <div
          aria-hidden
          className="pointer-events-none absolute rounded-2xl ring-[3px] ring-accent transition-all duration-200"
          style={{
            top: rect.top - PAD,
            left: rect.left - PAD,
            width: rect.width + PAD * 2,
            height: rect.height + PAD * 2,
            boxShadow: '0 0 0 9999px rgb(28 24 18 / 0.62)',
          }}
        />
      ) : (
        <div aria-hidden className="pointer-events-none absolute inset-0 bg-[rgb(28_24_18/0.62)]" />
      )}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-roledescription={t.tour.label}
        className={`absolute inset-x-3 mx-auto max-w-md rounded-2xl border border-line bg-panel p-4 shadow-[0_8px_28px_rgb(20_15_5/0.35)] ${
          atTop ? 'top-[max(env(safe-area-inset-top),0.75rem)]' : 'bottom-[max(env(safe-area-inset-bottom),0.75rem)]'
        }`}
      >
        <p className="text-[13px] font-semibold text-muted">{t.tour.step(index + 1, count)}</p>
        <h2 id={titleId} className="mt-0.5 font-serif text-[21px] leading-tight font-semibold">
          {step.title}
        </h2>
        <p className="mt-1.5 text-[15px] text-fg">{step.text}</p>
        <div className="mt-3 flex items-center justify-between gap-2">
          {last ? <span /> : <Button variant="ghost" className="-ml-2 text-muted!" onClick={onSkip}>{t.tour.skipAll}</Button>}
          <Button variant="primary" className="min-w-28" onClick={onNext} autoFocus>
            {last ? t.tour.done : t.tour.next}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
