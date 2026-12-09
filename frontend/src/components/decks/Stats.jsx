import { useMemo } from 'react';
import { ColorPips } from '../commanders/parts';
import { deckStats } from './logic';
import { h2, panel } from './ui';

const COLOR_LABEL = { W: 'Blanc', U: 'Bleu', B: 'Noir', R: 'Rouge', G: 'Vert', C: 'Incolore' };

/** Courbe de mana, couleurs et types du deck. */
export default function Stats({ cards }) {
  const { curve, colors, types } = useMemo(() => deckStats(cards), [cards]);
  const max = Math.max(1, ...curve);
  return (
    <section className={`${panel} mb-4 grid gap-x-8 gap-y-4 md:grid-cols-2 lg:grid-cols-[2fr_1fr_1.4fr]`} aria-label="Statistiques">
      <div className="md:col-span-2 lg:col-span-1">
        <h2 className={h2}>Courbe de mana <span className="font-normal text-slate-500">(hors terrains)</span></h2>
        <div className="flex items-end gap-1.5 h-24" role="img" aria-label={`Courbe de mana : ${curve.map((n, i) => `${n} à ${i === 7 ? '7+' : i}`).join(', ')}`}>
          {curve.map((n, i) => (
            <div key={i} className="flex-1 flex flex-col items-center justify-end h-full">
              <span className="text-[10px] text-slate-400">{n || ''}</span>
              <div className="w-full rounded-t bg-gold-500/70" style={{ height: `${(70 * n) / max}%` }} />
              <span className="text-[10px] text-slate-500 mt-0.5">{i === 7 ? '7+' : i}</span>
            </div>
          ))}
        </div>
      </div>
      <div>
        <h2 className={h2}>Couleurs</h2>
        <ul className="flex flex-wrap gap-3 text-sm">
          {Object.entries(colors).filter(([, n]) => n).map(([k, n]) => (
            <li key={k} className="flex items-center gap-1"><ColorPips identity={[k]} /><span className="sr-only">{COLOR_LABEL[k]}</span> {n}</li>
          ))}
        </ul>
      </div>
      <div>
        <h2 className={h2}>Types</h2>
        <ul className="grid grid-cols-2 gap-x-4 text-sm">
          {types.map(([label, n]) => (
            <li key={label} className="flex justify-between"><span className="text-slate-400">{label}</span>{n}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
