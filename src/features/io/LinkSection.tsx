// SPDX-License-Identifier: AGPL-3.0-only
import { useEffect, useState } from 'react';
import { t } from '../../i18n';
import type { Project } from '../../model/types';
import { Button } from '../../ui/Button';
import { CopyIcon, ShareIcon } from '../../ui/icons';
import { betaUrl, canShareBeta, encodeBeta } from './betaLink';
import { copyText, shareLink } from './share';

/**
 * The beta as a link (`betaLink.ts`). Like the files of the sheet, the link is built before the
 * tap, so that the share sheet opens inside it. `project` is null until pending edits are stored.
 */
export function LinkSection({ project }: { project: Project | null }) {
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [notice, setNotice] = useState<'copied' | 'copyError' | 'shareError' | null>(null);
  const empty = !!project && !canShareBeta(project);

  useEffect(() => {
    setUrl(null);
    setFailed(false);
    setNotice(null);
    if (!project || !canShareBeta(project)) return;
    let cancelled = false;
    encodeBeta(project).then(
      (payload) => !cancelled && setUrl(betaUrl(payload)),
      (err: unknown) => {
        console.error('Beta link failed', err);
        if (!cancelled) setFailed(true);
      },
    );
    return () => {
      cancelled = true;
    };
  }, [project]);

  const canShare = typeof navigator.share === 'function';
  const share = () => {
    if (!project || !url) return;
    const route = [project.meta.name, project.meta.grade].filter(Boolean).join(' ');
    shareLink(url, t.shared.message(route), project.meta.name).catch((err: unknown) => {
      console.error('Share failed', err);
      setNotice('shareError');
    });
  };
  const copy = () => {
    if (!url) return;
    void copyText(url).then((ok) => setNotice(ok ? 'copied' : 'copyError'));
  };

  return (
    <section className="flex flex-col gap-2 rounded-xl border border-line bg-paper p-3" aria-label={t.shared.action}>
      <h3 className="text-lg font-semibold">{t.shared.action}</h3>
      <p className="text-sm text-muted">{t.shared.hint}</p>
      {project?.background.mode === 'photo' && <p className="text-sm font-semibold">{t.shared.photoHint}</p>}
      {empty ? (
        <p className="text-base font-semibold">{t.shared.empty}</p>
      ) : failed ? (
        <p role="alert" className="text-base font-semibold text-danger">
          {t.errors.generic}
        </p>
      ) : (
        <div className={`grid gap-2 ${canShare ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {canShare && (
            <Button variant="primary" disabled={!url} onClick={share}>
              <ShareIcon />
              {t.io.share}
            </Button>
          )}
          <Button variant={canShare ? 'secondary' : 'primary'} disabled={!url} onClick={copy} data-testid="copy-link">
            <CopyIcon />
            {t.shared.copy}
          </Button>
        </div>
      )}
      {notice && (
        <p role={notice === 'copied' ? 'status' : 'alert'} className={`text-base font-semibold ${notice === 'copied' ? 'text-accent' : 'text-danger'}`}>
          {notice === 'copied' ? t.shared.copied : notice === 'copyError' ? t.shared.copyError : t.errors.generic}
        </p>
      )}
    </section>
  );
}
