// SPDX-License-Identifier: AGPL-3.0-only
import type { ReactNode } from 'react';
import { FEEDBACK_TO, feedbackMailto } from '../../app/release';
import { t } from '../../i18n';
import { markNewsSeen, newsPending, useOnboarding, type TourName } from '../../store/onboarding';
import { BottomSheet } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { ChatIcon, MapIcon, PencilIcon, PinIcon, UploadIcon } from '../../ui/icons';

/**
 * "What's new", once per release (`LATEST_NEWS`) on a device that knew an earlier one: what
 * changed, a thank you for the feedback and an invitation to send the owner some projects. It
 * waits for the tour of the screen, so the two never cover each other, and closing it in any way
 * marks it seen.
 */
export function WhatsNew({ tab, ready }: { tab: TourName; ready: boolean }) {
  const state = useOnboarding();
  const open = ready && newsPending(state) && state.seen.includes(tab);
  const n = t.news;
  const mail = /^\S+@\S+\.\S+$/.test(FEEDBACK_TO) ? feedbackMailto(FEEDBACK_TO, n.mailSubject, '') : '';
  return (
    <BottomSheet
      open={open}
      title={n.title}
      onClose={markNewsSeen}
      footer={
        <Button variant="primary" block className="mb-3" onClick={markNewsSeen}>
          {n.close}
        </Button>
      }
    >
      <div data-testid="whats-new" className="flex flex-col gap-4">
        <p className="font-serif text-[17px] italic">{n.thanks}</p>
        <Item icon={<MapIcon />} title={n.map.title} text={n.map.text} />
        <Item icon={<PinIcon />} title={n.where.title} text={n.where.text} />
        <Item icon={<PencilIcon />} title={n.editor.title} text={n.editor.text} />
        <section className="card flex flex-col gap-2 p-3">
          <Item icon={<UploadIcon />} title={n.share.title} text={n.share.text} />
          {mail && (
            <a
              href={mail}
              className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-line bg-panel px-3.5 text-[16px] font-semibold text-fg active:bg-panel-2 [&>svg]:size-5"
            >
              <ChatIcon />
              {n.write}
            </a>
          )}
          <p className="text-right font-serif italic">{n.signature}</p>
        </section>
      </div>
    </BottomSheet>
  );
}

function Item({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return (
    <div className="flex gap-3">
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent [&>svg]:size-5" aria-hidden>
        {icon}
      </span>
      <div className="min-w-0">
        <h3 className="font-semibold">{title}</h3>
        <p className="text-[15px] leading-snug">{text}</p>
      </div>
    </div>
  );
}
