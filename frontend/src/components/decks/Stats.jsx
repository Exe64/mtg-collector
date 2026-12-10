import { useMemo } from 'react';
import { ColorPips } from '../commanders/parts';
import { deckStats } from './logic';
import { h2, panel } from './ui';

const COLOR_LABEL = { W: 'Blanc', U: 'Bleu', B: 'Noir', R: 'Rouge', G: 'Vert', C: 'Incolore' };

/** Courbe de mana, couleurs, types, base de mana et Game Changers du deck. */
export default function Stats({ cards, format }) {
  const {
    curve, colors, types, avgCmc, lands, landTarget, mana, gameChangers,
  } = useMemo(() => deckStats(cards, format), [cards, format]);
  const max = Math.max(1, ...curve);
  return (
    <section className={`${panel} mb-4 grid gap-x-8 gap-y-4 md:grid-cols-2 lg:grid-cols-[2fr_1fr_1.4fr]`} aria-label="Statistiques">
      <div className="md:col-span-2 lg:col-span-1">
        <h2 className={h2}>
          Courbe de mana{' '}
          <span className="font-normal text-slate-500">(hors terrains{avgCmc !== null && `, coût moyen ${avgCmc.toFixed(2)}`})</span>
        </h2>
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
      <div className="md:col-span-2 lg:col-span-3 grid gap-x-8 gap-y-4 md:grid-cols-2 border-t border-white/[0.06] pt-4">
        <div>
          <h2 className={h2}>Base de mana</h2>
          <p className="text-sm">
            <span className={lands < landTarget ? 'text-gold-300' : ''}>{lands} terrain{lands > 1 ? 's' : ''}</span>
            <span className="text-slate-400"> pour un repère de {landTarget} dans ce format.</span>
          </p>
          {mana.length > 0 && (
            <>
              <ul aria-label="Symboles et sources par couleur" className="mt-2 space-y-1 text-sm">
                {mana.map((m) => (
                  <li key={m.color} className="flex flex-wrap items-center gap-x-2">
                    <ColorPips identity={[m.color]} /><span className="sr-only">{COLOR_LABEL[m.color]}</span>
                    <span>{m.symbols} symbole{m.symbols > 1 ? 's' : ''} ({m.symbolPct} %)</span>
                    <span className={m.sourcePct + 10 < m.symbolPct ? 'text-gold-300' : 'text-slate-400'}>
                      · {m.sources} source{m.sources > 1 ? 's' : ''} ({m.sourcePct} %)
                    </span>
                  </li>
                ))}
              </ul>
              <p className="mt-1 text-xs text-slate-500">
                Part de chaque couleur dans les coûts, face à sa part dans les terrains qui la produisent. Un repère : les sources
                viennent de l'identité de couleur des terrains, les autres producteurs de mana ne sont pas comptés.
              </p>
            </>
          )}
        </div>
        {gameChangers && (
          <div>
            <h2 className={h2}>Game Changers ({gameChangers.length})</h2>
            <p className="text-sm text-slate-300">{gameChangers.length ? gameChangers.join(', ') : 'Aucun.'}</p>
            <p className="mt-1 text-xs text-slate-500">Brackets Commander : aucun en brackets 1 et 2, trois au plus en bracket 3.</p>
          </div>
        )}
      </div>
    </section>
  );
}
