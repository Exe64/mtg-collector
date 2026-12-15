import { useCallback, useEffect, useState } from 'react';
import { GitCompare, RotateCcw, Save } from 'lucide-react';
import { api } from '../../api/client';
import Modal from '../ui/Modal';
import { useConfirm } from '../ui/useConfirm';
import { eur } from '../commanders/parts';
import { CloseButton, field, modalClass } from './ui';

const day = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(2)} €`;

function DiffList({ title, cards, tone }) {
  return (
    <div>
      <h4 className={`text-xs font-semibold ${tone}`}>{title} ({cards.reduce((s, c) => s + c.quantity, 0)})</h4>
      {cards.length ? (
        <ul className="mt-1 space-y-0.5 text-xs text-slate-300">
          {cards.map((c) => (
            <li key={c.name} className="flex justify-between gap-2">
              <span>{c.quantity} {c.name}</span>
              <span className="shrink-0 text-slate-500">{c.eur ? eur(c.eur) : '—'}</span>
            </li>
          ))}
        </ul>
      ) : <p className="mt-1 text-xs text-slate-500">Aucune.</p>}
    </div>
  );
}

/** Versions du deck : enregistrer l'état actuel, comparer une version à cet état, la restaurer. */
export default function Versions({ deckId, onClose, onRestored }) {
  const [versions, setVersions] = useState(null);
  const [label, setLabel] = useState('');
  const [diff, setDiff] = useState(null); // comparaison affichée
  const [error, setError] = useState(null);
  const [confirm, confirmDialog] = useConfirm();

  const load = useCallback(
    () => api(`/decks/${deckId}/versions`).then((r) => setVersions(r.versions)).catch((e) => setError(e.message)),
    [deckId],
  );
  useEffect(() => { load(); }, [load]);

  async function run(action) {
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err.message);
    }
  }

  const save = (e) => {
    e.preventDefault();
    return run(async () => {
      await api(`/decks/${deckId}/versions`, { method: 'POST', body: { label: label.trim() } });
      setLabel('');
      await load();
    });
  };
  const compare = (v) => (diff?.version.id === v.id
    ? setDiff(null)
    : run(async () => setDiff(await api(`/decks/${deckId}/versions/${v.id}`))));
  const restore = async (v) => {
    if (!await confirm(`Restaurer « ${v.label} » ?`, { body: "L'état actuel du deck sera gardé comme version.", action: 'Restaurer' })) return null;
    return run(async () => {
      await api(`/decks/${deckId}/versions/${v.id}/restore`, { method: 'POST' });
      onRestored();
    });
  };

  return (
    <Modal onClose={onClose} label="Versions du deck" className={modalClass}>
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-display text-2xl font-semibold text-slate-50">Versions</h2>
        <CloseButton onClose={onClose} />
      </div>
      <p className="mt-1 text-xs text-slate-400">
        Une version garde la liste des cartes telle qu'elle est maintenant. Les 20 plus récentes sont conservées.
      </p>
      <form onSubmit={save} className="mt-3 flex gap-2">
        <input
          value={label} onChange={(e) => setLabel(e.target.value)} required maxLength={100}
          aria-label="Libellé de la version" placeholder="Avant le changement de terrains…" className={field}
        />
        <button type="submit" disabled={!label.trim()} className="shrink-0 flex items-center gap-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-slate-900 disabled:opacity-50 px-4 py-2 text-sm">
          <Save size={14} /> Enregistrer
        </button>
      </form>
      {error && <p role="alert" className="mt-2 text-sm text-rose-400">{error}</p>}

      {versions === null ? (
        !error && <p className="py-6 text-center text-sm text-slate-500">Chargement des versions…</p>
      ) : !versions.length ? (
        <p className="py-6 text-center text-sm text-slate-500">Aucune version enregistrée.</p>
      ) : (
        <ul aria-label="Versions enregistrées" className="mt-3 divide-y divide-white/[0.06]">
          {versions.map((v) => (
            <li key={v.id} className="py-2">
              <div className="flex flex-wrap items-center gap-2">
                <div className="mr-auto min-w-0">
                  <p className="text-sm text-slate-100 break-words">{v.label}</p>
                  <p className="text-xs text-slate-500">{day(v.created_at)} · {v.count} carte(s)</p>
                </div>
                <button type="button" onClick={() => compare(v)} aria-expanded={diff?.version.id === v.id} className="flex items-center gap-1.5 rounded-md px-3 py-2 text-sm text-slate-300 hover:text-slate-50">
                  <GitCompare size={14} /> Comparer
                </button>
                <button type="button" onClick={() => restore(v)} className="btn-outline flex items-center gap-1.5">
                  <RotateCcw size={14} /> Restaurer
                </button>
              </div>
              {diff?.version.id === v.id && (
                <div role="status" className="mt-2 rounded-lg bg-slate-900/50 p-3">
                  {!diff.added.length && !diff.removed.length ? (
                    <p className="text-xs text-slate-400">Mêmes cartes qu'aujourd'hui au commandant et au principal.</p>
                  ) : (
                    <div className="grid gap-3 sm:grid-cols-2">
                      <DiffList title="Ajoutées depuis" cards={diff.added} tone="text-gain-400" />
                      <DiffList title="Retirées depuis" cards={diff.removed} tone="text-rose-400" />
                    </div>
                  )}
                  <p className="mt-2 text-xs text-slate-400">
                    Écart de coût depuis cette version : <span className="font-semibold text-slate-200">{signed(diff.costDiff)}</span>{' '}
                    (commandant et principal, impressions choisies, prix du jour).
                  </p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {confirmDialog}
    </Modal>
  );
}
