import { useState } from 'react';
import { Plus, Repeat, Shuffle } from 'lucide-react';
import HoverCard from '../ui/HoverCard';
import Modal from '../ui/Modal';
import { isLand, mulliganBottom, shuffledLibrary } from './logic';
import { CloseButton } from './ui';

const HAND = 7;
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

/**
 * Main de départ : 7 cartes tirées du principal mélangé, terrains comptés ; nouvelle main, pioche
 * d'une carte, mulligan de Londres (7 cartes repiochées, puis autant à remettre dessous que de mulligans comptés).
 */
export default function SampleHand({ cards, format, onClose }) {
  const [library, setLibrary] = useState(() => shuffledLibrary(cards));
  const [drawn, setDrawn] = useState(HAND);
  const [mulligans, setMulligans] = useState(0);
  const [owed, setOwed] = useState(0); // cartes encore à remettre sous la bibliothèque
  const hand = library.slice(0, drawn);
  const left = library.length - hand.length;
  const free = mulligans > 0 && mulliganBottom(1, format) === 0;

  function deal(count) {
    const fresh = shuffledLibrary(cards);
    setLibrary(fresh);
    setDrawn(HAND);
    setMulligans(count);
    setOwed(Math.min(HAND, fresh.length, mulliganBottom(count, format)));
  }

  // La carte choisie passe sous la bibliothèque : elle ne sera pas repiochée avant les autres.
  function bottom(i) {
    setLibrary((l) => [...l.slice(0, i), ...l.slice(i + 1), l[i]]);
    setDrawn((n) => n - 1);
    setOwed((n) => n - 1);
  }

  return (
    <Modal onClose={onClose} label="Main de départ" className="rounded-2xl w-[calc(100%-2rem)] max-w-[100rem] max-h-[94vh] overflow-auto p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2 mb-3">
        <h2 className="font-display text-2xl font-semibold text-slate-50">Main de départ</h2>
        <CloseButton onClose={onClose} />
      </div>
      {/* Actions au-dessus des cartes : sur téléphone la main dépasse l'écran */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <p role="status" className="mr-auto text-xs text-slate-400">
          {plural(hand.length, 'carte')} en main, dont {plural(hand.filter(isLand).length, 'terrain')} · {left} en bibliothèque (zone Principal)
          {mulligans > 0 && (
            <span className={`block ${owed ? 'text-gold-300' : ''}`}>
              Mulligan {mulligans}{free && ' (le premier est gratuit)'} :{' '}
              {owed ? `choisis encore ${plural(owed, 'carte')} à remettre sous la bibliothèque.` : `main de ${plural(hand.length, 'carte')}.`}
            </span>
          )}
        </p>
        <button type="button" onClick={() => setDrawn((n) => n + 1)} disabled={!left || owed > 0} className="btn-outline flex items-center gap-1.5 disabled:opacity-50">
          <Plus size={14} /> Piocher
        </button>
        <button type="button" onClick={() => deal(mulligans + 1)} disabled={mulliganBottom(mulligans + 1, format) >= Math.min(HAND, library.length)} className="btn-outline flex items-center gap-1.5 disabled:opacity-50">
          <Repeat size={14} /> Mulligan
        </button>
        <button type="button" onClick={() => deal(0)} className="flex items-center gap-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-slate-900 px-4 py-2 text-sm">
          <Shuffle size={14} /> Nouvelle main
        </button>
      </div>
      <ul aria-label="Cartes en main" className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
        {hand.map((c, i) => {
          const face = c.image_uri || c.image_uri_small ? (
            <img src={c.image_uri || c.image_uri_small} alt={c.name} className="w-full aspect-[5/7] rounded-lg bg-slate-700 object-cover" />
          ) : (
            <span className="flex aspect-[5/7] items-center justify-center rounded-lg border border-white/10 bg-slate-700 p-2 text-center text-xs">{c.name}</span>
          );
          return (
            <li key={i}>
              <HoverCard image={c.image_uri}>
                {owed > 0 ? (
                  <button type="button" onClick={() => bottom(i)} aria-label={`Remettre ${c.name} sous la bibliothèque`} className="block w-full rounded-lg ring-2 ring-gold-500/60 hover:ring-gold-300">
                    {face}
                  </button>
                ) : face}
              </HoverCard>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
}
