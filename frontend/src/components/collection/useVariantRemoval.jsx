import { useState } from 'react';
import { X } from 'lucide-react';
import Modal from '../ui/Modal';
import { api } from '../../api/client';
import { CONDITION_LABEL, LANGUAGES } from '../../constants';

const LANG_LABEL = Object.fromEntries(LANGUAGES.map((l) => [l.value, l.label]));
const FINISH_LABEL = { foil: 'Foil', etched: 'Gravée' };
const total = (list) => list.reduce((s, v) => s + v.quantity, 0);

/**
 * Retire un exemplaire sur une variante réellement possédée (#63) : le −/+ rapide
 * ne connaît qu'un total par finition, alors qu'une entrée est identifiée par
 * finition, état, langue et emplacement.
 *
 * `removeOne(card, match, ctx)` lit les variantes de l'impression, garde celles que
 * `match` retient, puis : une seule → retrait direct ; plusieurs → liste de choix.
 * `onSynced(card, ctx, remaining)` reçoit le total restant de ces variantes d'après
 * le serveur (y compris 0 quand le compteur affiché était périmé).
 * `picker` est à rendre une fois dans la page.
 */
export function useVariantRemoval(onSynced) {
  const [pick, setPick] = useState(null); // { card, list, ctx }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  async function take(card, list, v, ctx) {
    const r = await api('/collection/adjust', {
      method: 'POST',
      body: { scryfall_id: card.scryfall_id, delta: -1, finish: v.finish, condition: v.condition, language: v.language, location: v.location },
    });
    onSynced(card, ctx, total(list) + r.applied);
  }

  async function removeOne(card, match, ctx) {
    const { variants } = await api(`/collection/variants/${card.scryfall_id}`);
    const list = variants.filter(match);
    if (list.length > 1) { setError(null); setPick({ card, list, ctx }); return; }
    if (list.length === 1) await take(card, list, list[0], ctx);
    else onSynced(card, ctx, 0);
  }

  async function choose(v) {
    setBusy(true);
    setError(null);
    try {
      await take(pick.card, pick.list, v, pick.ctx);
      setPick(null);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const close = () => setPick(null);
  const picker = pick && (
    <Modal onClose={close} label={`Retirer un exemplaire de ${pick.card.name}`} className="rounded-2xl w-[calc(100%-2rem)] max-w-md max-h-[90vh] overflow-auto p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold truncate">Retirer un exemplaire de {pick.card.name}</h2>
        <button type="button" onClick={close} aria-label="Fermer" className="w-11 h-11 -mt-2 -mr-2 shrink-0 flex items-center justify-center rounded-md text-slate-400 hover:text-white"><X size={20} /></button>
      </div>
      <p className="text-xs text-slate-400 mb-3">Cette carte existe en plusieurs variantes. Choisis celle qui perd un exemplaire.</p>
      {error && <div className="text-xs text-rose-400 mb-2">{error}</div>}
      <ul className="space-y-1.5">
        {pick.list.map((v) => (
          <li key={`${v.finish}|${v.condition}|${v.language}|${v.location}`}>
            <button type="button" disabled={busy} onClick={() => choose(v)}
              className="w-full min-h-11 flex items-center justify-between gap-3 rounded-md bg-slate-900 hover:bg-slate-700 disabled:opacity-50 border border-edge px-3 py-2 text-left">
              <span className="min-w-0">
                <span className="block text-sm truncate">{v.location || 'Sans emplacement'}</span>
                <span className="block text-xs text-slate-400">
                  {[CONDITION_LABEL[v.condition] || v.condition, LANG_LABEL[v.language] || v.language, FINISH_LABEL[v.finish]].filter(Boolean).join(' · ')}
                </span>
              </span>
              <span className="text-sm text-slate-300 shrink-0">×{v.quantity}</span>
            </button>
          </li>
        ))}
      </ul>
    </Modal>
  );

  return { removeOne, picker };
}
