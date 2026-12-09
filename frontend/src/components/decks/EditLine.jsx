import { useEffect, useState } from 'react';
import { Image, Trash2 } from 'lucide-react';
import { api } from '../../api/client';
import Modal from '../ui/Modal';
import { eur } from '../commanders/parts';
import { ZONES } from './logic';
import { CloseButton, field, modalClass } from './ui';

/** Ligne du deck : quantité, zone, impression ; retrait. */
export default function EditLine({
  deckId, line, isCover, onClose, onSaved,
}) {
  const [qty, setQty] = useState(line.qty);
  const [zone, setZone] = useState(line.zone);
  const [printing, setPrinting] = useState(line.scryfall_id);
  const [printings, setPrintings] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    api(`/decks/${deckId}/cards/${line.id}/printings`).then((r) => setPrintings(r.printings)).catch(() => setPrintings([]));
  }, [deckId, line.id]);

  async function save(e) {
    e.preventDefault();
    try {
      const body = { quantity: Number(qty), zone };
      if (printing !== line.scryfall_id) body.scryfall_id = printing;
      await api(`/decks/${deckId}/cards/${line.id}`, { method: 'PATCH', body });
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  // Image de fond du deck : cette impression, ou retour au choix par défaut.
  async function setCover() {
    try {
      await api(`/decks/${deckId}`, { method: 'PATCH', body: { cover_scryfall_id: isCover ? null : line.scryfall_id } });
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  async function remove() {
    try {
      await api(`/decks/${deckId}/cards/${line.id}`, { method: 'DELETE' });
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Modal onClose={onClose} label={`Modifier ${line.name}`} className={modalClass}>
      <form onSubmit={save} className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <h2 className="font-display text-xl font-semibold text-slate-50 min-w-0 truncate">{line.name}</h2>
          <CloseButton onClose={onClose} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <label className="block text-xs text-slate-400">
            Quantité
            <input type="number" min={1} max={250} value={qty} onChange={(e) => setQty(e.target.value)} required className={`${field} mt-1`} />
          </label>
          <label className="block text-xs text-slate-400">
            Zone
            <select value={zone} onChange={(e) => setZone(e.target.value)} className={`${field} mt-1`}>
              {ZONES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </label>
        </div>
        {/* min-w-0 : un fieldset vaut min-content par défaut et empêcherait la troncature */}
        <fieldset className="min-w-0">
          <legend className="text-xs text-slate-400 mb-1">Impression</legend>
          {!printings ? <p className="text-sm text-slate-500">Chargement…</p> : (
            <ul className="max-h-64 overflow-auto rounded-lg border border-white/[0.06] divide-y divide-white/[0.06]">
              {printings.map((p) => (
                <li key={p.scryfall_id}>
                  <label className={`flex items-center gap-3 px-2 py-1.5 text-sm cursor-pointer ${printing === p.scryfall_id ? 'bg-gold-500/10' : 'hover:bg-white/5'}`}>
                    <input type="radio" name="printing" value={p.scryfall_id} checked={printing === p.scryfall_id} onChange={() => setPrinting(p.scryfall_id)} />
                    <span className="flex-1 min-w-0 truncate">
                      {p.set_name} <span className="uppercase text-slate-500 text-xs">{p.set_code} #{p.collector_number}</span>
                    </span>
                    {p.owned > 0 && <span className="text-xs text-emerald-400 shrink-0">{p.owned} possédée{p.owned > 1 ? 's' : ''}</span>}
                    <span className="w-16 text-right text-xs text-slate-300 shrink-0">{eur(p.eur)}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
        </fieldset>
        <button type="button" onClick={setCover} className="btn-outline flex items-center gap-1.5">
          <Image size={14} /> {isCover ? 'Revenir à l\'image par défaut' : 'Image du deck'}
        </button>
        {error && <p role="alert" className="text-sm text-rose-400">{error}</p>}
        <div className="flex items-center gap-2 pt-1">
          <button type="button" onClick={remove} className="mr-auto flex items-center gap-1.5 rounded-md px-3 py-2 text-sm text-rose-300 hover:bg-rose-500/10">
            <Trash2 size={14} /> Retirer du deck
          </button>
          <button type="button" onClick={onClose} className="rounded-md px-4 py-2 text-sm text-slate-300 hover:text-slate-50">Annuler</button>
          <button type="submit" className="rounded-md bg-indigo-600 hover:bg-indigo-500 text-slate-900 px-4 py-2 text-sm">Enregistrer</button>
        </div>
      </form>
    </Modal>
  );
}
