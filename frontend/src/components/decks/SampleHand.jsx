import { useState } from 'react';
import { Plus, Shuffle } from 'lucide-react';
import HoverCard from '../ui/HoverCard';
import Modal from '../ui/Modal';
import { shuffledLibrary } from './logic';
import { CloseButton } from './ui';

const HAND = 7;
const plural = (n, word) => `${n} ${word}${n > 1 ? 's' : ''}`;

/** Main de départ : 7 cartes tirées du principal mélangé ; nouvelle main ou pioche d'une carte. */
export default function SampleHand({ cards, onClose }) {
  const [library, setLibrary] = useState(() => shuffledLibrary(cards));
  const [drawn, setDrawn] = useState(HAND);
  const hand = library.slice(0, drawn);
  const left = library.length - hand.length;

  return (
    <Modal onClose={onClose} label="Main de départ" className="rounded-2xl w-[calc(100%-2rem)] max-w-4xl max-h-[90vh] overflow-auto p-4">
      <div className="flex items-start justify-between gap-2 mb-3">
        <h2 className="font-display text-2xl font-semibold text-slate-50">Main de départ</h2>
        <CloseButton onClose={onClose} />
      </div>
      {/* Actions au-dessus des cartes : sur téléphone la main dépasse l'écran */}
      <div className="flex flex-wrap items-center gap-2 mb-3">
        <p role="status" className="mr-auto text-xs text-slate-400">
          {plural(hand.length, 'carte')} en main · {left} en bibliothèque (zone Principal)
        </p>
        <button type="button" onClick={() => setDrawn((n) => n + 1)} disabled={!left} className="btn-outline flex items-center gap-1.5 disabled:opacity-50">
          <Plus size={14} /> Piocher
        </button>
        <button type="button" onClick={() => { setLibrary(shuffledLibrary(cards)); setDrawn(HAND); }} className="flex items-center gap-1.5 rounded-md bg-indigo-600 hover:bg-indigo-500 text-slate-900 px-4 py-2 text-sm">
          <Shuffle size={14} /> Nouvelle main
        </button>
      </div>
      <ul aria-label="Cartes en main" className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
        {hand.map((c, i) => (
          <li key={i}>
            <HoverCard image={c.image_uri}>
              {c.image_uri || c.image_uri_small ? (
                <img src={c.image_uri || c.image_uri_small} alt={c.name} className="w-full aspect-[5/7] rounded-lg bg-slate-700 object-cover" />
              ) : (
                <span className="flex aspect-[5/7] items-center justify-center rounded-lg border border-white/10 bg-slate-700 p-2 text-center text-xs">{c.name}</span>
              )}
            </HoverCard>
          </li>
        ))}
      </ul>
    </Modal>
  );
}
