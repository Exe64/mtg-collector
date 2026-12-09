import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { api } from '../../api/client';
import { ZONES } from './logic';
import { field } from './ui';

/** Recherche Scryfall → ajout dans la zone choisie (impression possédée, sinon la moins chère). */
// identity: commander color identity as a string, e.g. 'UB' ('' = colorless, null = no restriction).
export default function AddCard({ deckId, onAdded, identity }) {
  const [q, setQ] = useState('');
  const [zone, setZone] = useState('main');
  const [results, setResults] = useState([]);
  const [msg, setMsg] = useState(null);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setResults([]); return undefined; }
    // Partners and backgrounds may add colors: no filter in the commander zone.
    const scry = identity !== null && zone !== 'commander' ? `${term} id<=${identity || 'c'}` : term;
    let cancelled = false;
    const t = setTimeout(() => {
      api(`/cards/search?q=${encodeURIComponent(scry)}`)
        .then((r) => { if (!cancelled) setResults(r.cards.slice(0, 8)); })
        .catch(() => { if (!cancelled) setResults([]); });
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [q, zone, identity]);

  async function add(card) {
    setMsg(null);
    try {
      await api(`/decks/${deckId}/cards`, { method: 'POST', body: { name: card.name, scryfall_id: card.scryfall_id, zone } });
      setMsg(`${card.name} ajoutée (${ZONES.find(([v]) => v === zone)[1].toLowerCase()}).`);
      setQ('');
      setResults([]);
      onAdded();
    } catch (err) {
      setMsg(err.message);
    }
  }

  return (
    <div className="relative">
      <div className="flex gap-2">
        <label className="relative flex-1">
          <span className="sr-only">Ajouter une carte</span>
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ajouter une carte…" className={`${field} pl-9`} />
        </label>
        <select aria-label="Zone d'ajout" value={zone} onChange={(e) => setZone(e.target.value)} className="rounded-lg bg-slate-800 border border-edge px-2 py-2 text-sm">
          {ZONES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
        </select>
      </div>
      {results.length > 0 && (
        <ul className="absolute z-20 inset-x-0 mt-1 rounded-lg border border-white/10 bg-slate-800 shadow-2xl shadow-black/50 overflow-hidden">
          {results.map((c) => (
            <li key={c.scryfall_id}>
              <button type="button" onClick={() => add(c)} className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm hover:bg-white/5">
                {c.image_small && <img src={c.image_small} alt="" className="w-7 rounded-sm" />}
                <span className="truncate">{c.name}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {msg && <p role="status" className="text-xs text-slate-300 mt-1.5">{msg}</p>}
    </div>
  );
}
