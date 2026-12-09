import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api/client';
import Modal from '../ui/Modal';
import { ColorPips, eur } from '../commanders/parts';
import { modalClass } from './ui';

/**
 * Land pack: pick one of the user's packs (same identity first, then subsets), preview, add.
 * identity: commander identity string ('UBR'), null without a commander (every pack shown).
 */
export default function LandPack({ deckId, identity, onClose, onAdded }) {
  const [packs, setPacks] = useState(null);
  const [packId, setPackId] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    api('/land-packs').then((r) => setPacks(r.packs)).catch((e) => setError(e.message));
  }, []);

  useEffect(() => {
    if (!packId) return undefined;
    let cancelled = false;
    setPreview(null);
    setError(null);
    api(`/decks/${deckId}/land-pack?pack=${packId}`)
      .then((r) => { if (!cancelled) setPreview(r); })
      .catch((e) => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [deckId, packId]);

  const fits = (p) => identity === null || [...p.colors].every((c) => identity.includes(c));
  const same = (packs || []).filter((p) => fits(p) && (identity === null || p.colors === identity));
  const others = (packs || []).filter((p) => fits(p) && !same.includes(p));
  const total = preview?.cards.reduce((n, c) => n + c.quantity, 0) || 0;
  const toBuy = preview?.cards.filter((c) => !c.owned && c.eur !== null).reduce((s, c) => s + c.eur * c.quantity, 0) || 0;
  const createLink = `/decks/packs?new=${identity || ''}`;

  async function add() {
    setBusy(true);
    setError(null);
    try {
      await api(`/decks/${deckId}/cards/bulk`, { method: 'POST', body: { cards: preview.cards.map(({ name, quantity }) => ({ name, quantity })) } });
      onAdded();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const packButton = (p) => (
    <li key={p.id}>
      <button type="button" aria-pressed={packId === p.id} onClick={() => setPackId(p.id)} className={`w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-sm border ${packId === p.id ? 'border-gold-500/60 bg-gold-500/10' : 'border-white/[0.06] hover:bg-white/5'}`}>
        <span className="flex-1 truncate">{p.name}</span>
        <ColorPips identity={p.colors.split('')} />
        <span className="text-xs text-slate-400">{p.cards.reduce((n, c) => n + c.quantity, 0)}</span>
      </button>
    </li>
  );

  return (
    <Modal onClose={onClose} label="Pack de lands" className={modalClass}>
      <h2 className="font-display text-2xl font-semibold text-slate-50 mb-3">Pack de lands</h2>
      {!packs && !error && <p className="text-sm text-slate-500 py-4 text-center">Chargement des packs…</p>}
      {packs && !same.length && !others.length && (
        <p className="text-sm text-slate-400 py-2">Aucun de tes packs ne colle à ces couleurs.</p>
      )}
      {same.length > 0 && <ul className="space-y-1.5 mb-3">{same.map(packButton)}</ul>}
      {others.length > 0 && (
        <>
          <h3 className="text-xs uppercase tracking-[0.12em] text-slate-400 mb-1.5">Autres packs compatibles</h3>
          <ul className="space-y-1.5 mb-3">{others.map(packButton)}</ul>
        </>
      )}
      <Link to={createLink} className="inline-block text-xs text-gold-200 hover:underline mb-3">Créer un pack{identity ? ' pour ces couleurs' : ''}</Link>
      {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
      {packId && !preview && !error && <p className="text-sm text-slate-500 py-2 text-center">Préparation de l'aperçu…</p>}
      {preview && (preview.cards.length === 0 ? (
        <p className="text-sm text-slate-400 py-2">Le deck a déjà son compte de terrains.</p>
      ) : (
        <>
          <p className="text-xs text-slate-400 mb-2">
            {total} terrain(s) ajouté(s) · à acheter : {eur(toBuy)} (impression la moins chère). Ceux déjà dans le deck sont sautés.
          </p>
          <ul className="text-sm divide-y divide-white/5 mb-3">
            {preview.cards.map((c) => (
              <li key={c.name} className="flex items-center gap-2 py-1">
                <span className="w-7 text-right text-slate-400">{c.quantity}</span>
                <span className="flex-1 truncate">{c.name}</span>
                {c.owned > 0 ? <span className="text-xs text-emerald-400">possédée</span> : <span className="text-xs text-slate-400">{eur(c.eur)}</span>}
              </li>
            ))}
          </ul>
        </>
      ))}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="rounded-md px-4 py-2 text-sm text-slate-300 hover:text-slate-50">Annuler</button>
        <button type="button" onClick={add} disabled={busy || !preview?.cards.length} className="rounded-md bg-indigo-600 hover:bg-indigo-500 text-slate-900 disabled:opacity-50 px-4 py-2 text-sm">
          {busy ? 'Ajout…' : 'Ajouter au deck'}
        </button>
      </div>
    </Modal>
  );
}
