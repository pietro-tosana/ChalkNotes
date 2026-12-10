import { t } from '../../../i18n/it';
import { useUi } from '../../../store/uiStore';
import { Button } from '../../../ui/Button';
import { FitIcon, ImageIcon } from '../../../ui/icons';

/** Bottom thumb zone. The limb and marker tools join it in the next step of M2. */
export function EditorToolbar({ onBackground }: { onBackground: () => void }) {
  const requestFit = useUi((s) => s.requestFit);
  return (
    <nav className="pb-safe flex gap-2 border-t border-line bg-panel px-3 pt-2" aria-label="Strumenti">
      <Button className="flex-1" onClick={onBackground}>
        <ImageIcon />
        {t.editor.background}
      </Button>
      <Button className="flex-1" onClick={requestFit}>
        <FitIcon />
        {t.editor.fit}
      </Button>
    </nav>
  );
}
