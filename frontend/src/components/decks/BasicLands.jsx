import {
  useCallback, useEffect, useRef, useState,
} from 'react';
import { Minus, Plus } from 'lucide-react';
import { api } from '../../api/client';
import { basicLandOps } from './logic';

const BASICS = [['W', 'Plains'], ['U', 'Island'], ['B', 'Swamp'], ['R', 'Mountain'], ['G', 'Forest']];

/**
 * Terrains de base de la zone Principal : −/+ ou nombre saisi, sans passer par la recherche.
 * Les clics s'accumulent puis partent en une seule requête par terrain.
 * @param {string|null} identity couleurs du commandant ; null sans commandant, '' s'il est incolore
 */
export default function BasicLands({
  deckId, cards, identity, onChanged,
}) {
  const [pending, setPending] = useState({}); // nom -> écart pas encore envoyé
  const [saving, setSaving] = useState(null); // écarts en cours d'envoi
  const [error, setError] = useState(null);
  let shown = BASICS;
  if (identity === '') shown = [['C', 'Wastes']];
  else if (identity !== null) shown = BASICS.filter(([c]) => identity.includes(c));

  // Écarts en attente et lignes du deck, lisibles au démontage.
  const queued = useRef({});
  const lines = useRef(cards);
  useEffect(() => { queued.current = pending; }, [pending]);
  useEffect(() => { lines.current = cards; }, [cards]);
  const send = useCallback((deltas) => Promise.all(Object.entries(deltas).flatMap(([name, delta]) => (
    basicLandOps(lines.current.filter((l) => l.zone === 'main' && l.name === name), name, delta)
      .map(([path, opts]) => api(`/decks/${deckId}/cards${path}`, opts))
  ))), [deckId]);

  useEffect(() => {
    if (saving || !Object.values(pending).some(Boolean)) return undefined;
    const t = setTimeout(async () => {
      queued.current = {};
      setPending({});
      setSaving(pending);
      setError(null);
      try {
        await send(pending);
      } catch (err) {
        setError(err.message);
      }
      await onChanged();
      setSaving(null);
    }, 400);
    return () => clearTimeout(t);
  }, [pending, saving, send, onChanged]);

  // Quitter la fiche avant la fin des 400 ms : les clics en attente partent quand même.
  // ponytail: fermer l'onglet dans ces 400 ms les perd encore ; `keepalive` sur la requête si ça gêne
  useEffect(() => () => {
    if (Object.values(queued.current).some(Boolean)) send(queued.current).catch(() => {});
  }, [send]);

  const bump = (name, delta) => setPending((p) => ({ ...p, [name]: (p[name] || 0) + delta }));
  const step = 'w-9 h-9 sm:w-7 sm:h-7 flex items-center justify-center rounded-md border border-white/10 text-slate-300 hover:text-slate-50 hover:border-gold-500/50 disabled:opacity-40';

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3">
      <span className="text-[10px] uppercase tracking-[0.12em] text-slate-400">Terrains de base</span>
      {shown.map(([color, name]) => {
        const inDeck = cards.reduce((n, l) => (l.zone === 'main' && l.name === name ? n + l.qty : n), 0);
        const count = inDeck + (saving?.[name] || 0) + (pending[name] || 0);
        return (
          <div key={name} role="group" aria-label={name} title={name} className="flex items-center gap-1">
            <i className={`ms ms-${color.toLowerCase()} ms-cost mr-0.5`} aria-hidden="true" />
            <button type="button" onClick={() => bump(name, -1)} disabled={count <= 0} aria-label={`Retirer un terrain ${name}`} className={step}>
              <Minus size={14} />
            </button>
            {/* Non contrôlé : la saisie ne part qu'à la sortie du champ (un champ vidé ne retire rien). */}
            <input
              key={count}
              defaultValue={count}
              inputMode="numeric"
              aria-label={`Nombre de ${name}`}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => { if (e.key === 'Enter') e.target.blur(); }}
              onBlur={(e) => {
                const n = /^\d+$/.test(e.target.value.trim()) ? Math.min(250, Number(e.target.value)) : count;
                e.target.value = n;
                bump(name, n - count);
              }}
              className="w-10 rounded-md bg-slate-800 border border-edge px-1 py-1 text-sm text-center"
            />
            <button type="button" onClick={() => bump(name, 1)} disabled={count >= 250} aria-label={`Ajouter un terrain ${name}`} className={step}>
              <Plus size={14} />
            </button>
          </div>
        );
      })}
      {error && <p role="alert" className="w-full text-xs text-rose-400">{error}</p>}
    </div>
  );
}
