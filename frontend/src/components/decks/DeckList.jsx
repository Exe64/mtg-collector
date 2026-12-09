import { Check, Layers, Pencil } from 'lucide-react';
import { useCardModal } from '../../stores/cardModal';
import HoverCard from '../ui/HoverCard';
import { Mana, eur } from '../commanders/parts';

function CardRow({ c, onEdit }) {
  const openCard = useCardModal((s) => s.open);
  const lacking = c.missing > 0;
  const others = c.used_in.length > 0 && c.owned > 0;
  return (
    <li className="break-inside-avoid flex items-center gap-1 rounded hover:bg-white/5">
      <HoverCard image={c.image_uri} className="flex-1 min-w-0">
      <button type="button" onClick={() => openCard(c.scryfall_id)} className="w-full min-w-0 flex items-center gap-2 px-1 py-0.5 text-left text-sm">
        <span className="w-4 shrink-0 flex justify-center">
          {c.owned > 0 && !lacking && <Check size={14} className="text-emerald-400" aria-label="Possédée" />}
        </span>
        <span className={`flex-1 min-w-0 truncate ${lacking ? 'text-slate-400' : 'text-slate-100'}`}>
          {c.qty > 1 && <span className="text-slate-500">{c.qty} </span>}{c.name}
          <span className="ml-1.5 text-[10px] uppercase text-slate-500">{c.set_code}{c.finish && c.finish !== 'nonfoil' && <span className="ml-1 text-gold-400">{c.finish === 'foil' ? 'foil' : 'etched'}</span>}</span>
        </span>
        {others && (
          <span title={`Aussi dans : ${c.used_in.map((d) => d.name).join(', ')}`} className="shrink-0 text-gold-400">
            <Layers size={13} aria-label={`Aussi dans ${c.used_in.length} autre(s) deck(s)`} />
          </span>
        )}
        <Mana cost={c.mana_cost} className="shrink-0 text-xs" />
        {/* Colonne de largeur fixe : le CCM reste aligné, qu'il y ait un prix ou non */}
        <span className="w-16 shrink-0 text-right">
          {c.basic ? (
            <span className="text-[10px] uppercase tracking-[0.12em] text-slate-500">base</span>
          ) : lacking ? (
            <span className="text-xs text-emerald-400" title={`Il en manque ${c.missing} (impression la moins chère)`}>
              {c.owned > 0 && <span className="text-slate-500">{c.missing}× </span>}{eur(c.cheapest_eur)}
            </span>
          ) : c.eur !== null && (
            <span className="text-xs text-slate-500" title="Prix de l'impression choisie (possédée)">{eur(c.eur)}</span>
          )}
        </span>
      </button>
      </HoverCard>
      <button type="button" onClick={() => onEdit(c)} aria-label={`Modifier ${c.name}`} className="w-9 h-9 sm:w-7 sm:h-7 shrink-0 flex items-center justify-center rounded text-slate-500 hover:text-slate-100">
        <Pencil size={13} />
      </button>
    </li>
  );
}

/** Groupe de lignes du deck (type de carte ou zone), avec son total. */
export default function Group({ label, cards, onEdit }) {
  return (
    <div className="mb-4">{/* les grands groupes (créatures) continuent sur la colonne suivante */}
      <h3 className="break-after-avoid text-[11px] font-medium uppercase tracking-[0.12em] text-slate-400 border-b border-white/[0.06] pb-1 mb-1">
        {label} <span className="text-slate-500">({cards.reduce((s, c) => s + c.qty, 0)})</span>
      </h3>
      <ul>{cards.map((c) => <CardRow key={c.id} c={c} onEdit={onEdit} />)}</ul>
    </div>
  );
}
