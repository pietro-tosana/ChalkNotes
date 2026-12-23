// SPDX-License-Identifier: AGPL-3.0-only
import { useState } from 'react';
import { addSampleProjects } from '../../db/samples';
import { t } from '../../i18n';
import { resetTours } from '../../store/onboarding';
import { useLibraryUi } from '../../store/libraryStore';
import { Button } from '../../ui/Button';
import { NotebookIcon, ReplayIcon } from '../../ui/icons';
import { SectionTitle } from '../../ui/ScreenHeader';

/**
 * Profile › Help: the first-visit tutorials once more (this screen's starts right away), and the
 * example projects back in the library (new copies, for whoever deleted them or never had them).
 */
export function HelpSection() {
  const setNotice = useLibraryUi((s) => s.setNotice);
  const [busy, setBusy] = useState(false);

  const addExamples = async () => {
    setBusy(true);
    try {
      await addSampleProjects();
      setNotice({ kind: 'ok', text: t.help.samplesDone });
    } catch (err) {
      console.error('Example projects not added', err);
      setNotice({ kind: 'error', text: t.errors.generic });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section data-tour="profile-help">
      <SectionTitle>{t.help.title}</SectionTitle>
      <div className="flex flex-col gap-2">
        <Button block onClick={resetTours}>
          <ReplayIcon />
          {t.help.tours}
        </Button>
        <Button block disabled={busy} onClick={() => void addExamples()}>
          <NotebookIcon />
          {t.help.samples}
        </Button>
      </div>
    </section>
  );
}
