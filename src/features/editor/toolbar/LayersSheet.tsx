import { activeBeta, getLayer, setLayer, setNumbering } from '../../../model/edit';
import type { LayerKind, NumberingMode, Project } from '../../../model/types';
import { t } from '../../../i18n';
import { beginBatch, endBatch, useDocument } from '../../../store/documentStore';
import { BottomSheet } from '../../../ui/BottomSheet';
import { Segmented } from '../../../ui/Segmented';

const KINDS: readonly LayerKind[] = ['movement', 'tactics', 'crux'];

export function LayersSheet({ open, onClose, project }: { open: boolean; onClose: () => void; project: Project }) {
  const edit = useDocument((s) => s.edit);
  const beta = activeBeta(project);
  return (
    <BottomSheet open={open} title={t.layers.title} onClose={onClose}>
      <div className="flex flex-col gap-4 pt-1">
        {KINDS.map((kind) => {
          const layer = getLayer(beta, kind);
          return (
            <section key={kind} className="flex flex-col gap-1 border-[1.5px] border-fg bg-paper p-3" aria-label={t.layer[kind]}>
              <h3 className="text-lg font-semibold">{t.layer[kind]}</h3>
              <p className="text-sm text-muted">{t.layerHint[kind]}</p>
              <div className="grid grid-cols-2 gap-2">
                <Toggle label={t.layers.visible} on={layer.visible} onChange={(visible) => edit((p) => setLayer(p, kind, { visible }))} />
                <Toggle label={t.layers.locked} on={layer.locked} onChange={(locked) => edit((p) => setLayer(p, kind, { locked }))} />
              </div>
              <label className="flex items-center gap-3">
                <span className="font-label text-[13px] font-medium tracking-[0.16em] uppercase">{t.layers.opacity}</span>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={Math.round(layer.opacity * 100)}
                  aria-label={`${t.layers.opacity} ${t.layer[kind]}`}
                  className="h-12 flex-1 accent-accent"
                  onPointerDown={beginBatch}
                  onPointerUp={endBatch}
                  onPointerCancel={endBatch}
                  onKeyDown={beginBatch}
                  onKeyUp={endBatch}
                  onBlur={endBatch}
                  onChange={(e) => edit((p) => setLayer(p, kind, { opacity: Number(e.target.value) / 100 }))}
                />
              </label>
            </section>
          );
        })}
        <section className="flex flex-col gap-2">
          <h3 className="font-label text-[13px] font-medium tracking-[0.16em] uppercase">{t.layers.numbering}</h3>
          <Segmented<NumberingMode>
            label={t.layers.numbering}
            value={beta.numbering}
            onChange={(mode) => edit((p) => setNumbering(p, mode))}
            options={[
              { value: 'auto', label: t.layers.auto },
              { value: 'manual', label: t.layers.manual },
            ]}
          />
          <p className="text-sm text-muted">{beta.numbering === 'auto' ? t.layers.autoHint : t.layers.manualHint}</p>
        </section>
      </div>
    </BottomSheet>
  );
}

function Toggle({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`min-h-11 rounded-xl border-2 px-2 text-[15px] font-semibold ${
        on ? 'border-accent bg-accent text-on-accent' : 'border-line bg-panel text-fg'
      }`}
    >
      {label}
    </button>
  );
}
