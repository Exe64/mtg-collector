import { useEffect, useMemo, useState } from 'react';
import { api } from '../../api/client';
import { panel } from './ui';

const plural = (n, word) => `${word}${n > 1 ? 's' : ''}`;
// Libellé de ligne, nom au singulier/pluriel, accord de « aucun ».
const CRITERIA = [
  ['gameChangers', 'Game Changers', (n) => plural(n, 'Game Changer'), 'Aucun'],
  ['fastMana', 'Fast mana permanent (Game Changers)', (n) => `${plural(n, 'Game Changer')} de fast mana permanent`, 'Aucun'],
  ['twoCardCombos', 'Combos à deux cartes', (n) => `${plural(n, 'combo')} à deux cartes`, 'Aucun'],
  ['extraTurns', 'Tours supplémentaires (cartes et boucles)', (n) => `${plural(n, 'source')} de tours supplémentaires`, 'Aucune'],
  ['massLandDenial', 'Destruction massive de terrains', (n) => `${plural(n, 'carte')} de destruction massive de terrains`, 'Aucune'],
];
const BY_KEY = Object.fromEntries(CRITERIA.map((c) => [c[0], c]));

const day = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const combo = (cards) => cards.join(' + ');

function reasonText({ criterion, count, limit, bracket }) {
  const [, , noun, none] = BY_KEY[criterion];
  return `${count} ${noun(count)} : ${limit === 0 ? `${none.toLowerCase()} en bracket ${bracket}` : `${limit} au plus en bracket ${bracket}`}`;
}

/** Bracket Commander estimé (Commander Brackets de Wizards) : raisons, cartes en cause, checklist par bracket. */
export default function Bracket({ deckId, cards }) {
  // Recharge quand la liste comptée change ; les terrains de base n'y entrent pas.
  const signature = useMemo(() => cards
    .filter((c) => (c.zone === 'commander' || c.zone === 'main') && !c.basic)
    .map((c) => `${c.zone}:${c.name}:${c.qty}`).sort().join('|'), [cards]);
  const [state, setState] = useState(null); // { deckId, data | error, loading }

  useEffect(() => {
    let cancelled = false;
    // Autre deck : on repart de zéro ; même deck, liste modifiée : l'ancien résultat reste, marqué en recalcul.
    setState((s) => (s?.deckId === deckId ? { ...s, loading: true } : null));
    api(`/decks/${deckId}/bracket`)
      .then((data) => { if (!cancelled) setState({ deckId, data }); })
      .catch((e) => { if (!cancelled) setState({ deckId, error: e.message }); });
    return () => { cancelled = true; };
  }, [deckId, signature]);

  if (!state) {
    return <section className={`${panel} mb-4`} aria-label="Bracket"><p className="text-sm text-slate-500">Calcul du bracket…</p></section>;
  }
  if (state.error) {
    return <section className={`${panel} mb-4`} aria-label="Bracket"><p className="text-sm text-rose-400">Bracket indisponible : {state.error}</p></section>;
  }

  const b = state.data;
  const current = b.brackets[b.bracket - 1];
  // Brackets dont une limite porte sur un critère non vérifié (Spellbook injoignable) : « dans les limites » non établi.
  const unchecked = (x) => Object.entries(x.limits).some(([c, limit]) => limit !== null && b.counts[c] === null);
  return (
    <section className={`${panel} mb-4`} aria-label="Bracket" aria-busy={state.loading || undefined}>
      <div className="flex items-start gap-3">
        <span className="shrink-0 flex items-center justify-center w-11 h-11 rounded-lg border border-white/10 bg-slate-700 text-xl font-semibold text-slate-50" aria-hidden="true">
          {b.bracket}
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-slate-50">
            {b.partial ? 'Au moins bracket' : 'Bracket'} {b.bracket} · {current.name}{' '}
            <span className="font-normal text-slate-400">({b.partial ? 'estimation partielle' : 'estimé'})</span>
            {state.loading && <span className="ml-2 text-xs font-normal text-slate-500">Recalcul…</span>}
          </h2>
          <p className="text-xs text-slate-500">
            Commander Brackets de Wizards (bêta) · limites du {day(b.rules.date)}, prochaine revue le {day(b.rules.nextReview)}
          </p>
        </div>
      </div>

      <p className="mt-3 text-sm text-slate-300">
        {current.turns
          ? `Wizards compte environ ${current.turns} tours de mise en place avant de perdre en bracket ${b.bracket}.`
          : 'En bracket 5, Wizards ne fixe aucune durée : les parties peuvent finir très vite.'}
      </p>
      {b.reasons.length > 0 && (
        <ul className="mt-2 list-disc pl-5 text-sm text-slate-300">
          {b.reasons.map((r) => <li key={r.criterion}>{reasonText(r)}</li>)}
        </ul>
      )}
      {b.bracket === 2 && (
        <p className="mt-2 text-xs text-slate-400">
          Le bracket 1 (Exhibition) a les mêmes limites : il se choisit sur l'intention (deck à thème, très détendu), pas sur les cartes.
        </p>
      )}
      {b.partial && (
        <p role="status" className="mt-3 rounded-lg border border-gold-500/30 bg-gold-500/5 p-3 text-sm text-gold-200">
          Commander Spellbook ne répond pas : combos, tours supplémentaires et destruction de terrains ne sont pas vérifiés.
          Le bracket affiché est un minimum.
        </p>
      )}

      <dl className="mt-3 space-y-1 text-sm">
        {CRITERIA.map(([key, label, , none]) => {
          const list = b.cards[key];
          return (
            <div key={key} className="flex flex-wrap gap-x-2">
              <dt className="font-semibold text-slate-300">{label} ({list ? list.length : '?'})</dt>
              <dd className="text-slate-400">
                {!list && 'Non vérifié.'}
                {list && !list.length && `${none}.`}
                {list && list.length > 0 && (key === 'twoCardCombos' ? list.map(combo).join(' ; ') : list.join(', '))}
              </dd>
            </div>
          );
        })}
      </dl>
      {b.arguableCombos.length > 0 && (
        <p className="mt-2 text-xs text-slate-400">
          Combos à deux cartes discutables, non comptés (il leur faut une condition de plus) : {b.arguableCombos.map(combo).join(' ; ')}.
        </p>
      )}

      <details className="mt-4">
        <summary className="cursor-pointer text-sm text-slate-400 hover:text-slate-200">Checklist par bracket</summary>
        <div className="mt-2 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-sm tabular-nums">
            <thead>
              <tr className="border-b border-white/[0.06]">
                <th scope="col" className="py-1.5 pr-3 text-left font-semibold text-slate-300">Critère</th>
                {b.brackets.map((x) => (
                  <th key={x.number} scope="col" className={`px-2 py-1.5 text-center font-semibold ${x.number === b.bracket ? 'text-gold-300 border-b-2 border-gold-400' : 'text-slate-300'}`}>
                    B{x.number}
                    <span className="block text-[10px] font-medium uppercase tracking-[0.12em] text-slate-500">{x.name}</span>
                    {x.number === b.bracket && <span className="sr-only">(bracket estimé)</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CRITERIA.map(([key, label]) => (
                <tr key={key} className="border-b border-white/[0.06]">
                  <th scope="row" className="py-1.5 pr-3 text-left font-normal text-slate-300">{label}</th>
                  {b.brackets.map((x) => {
                    const count = b.counts[key];
                    const limit = x.limits[key];
                    const over = count !== null && limit !== null && count > limit;
                    return (
                      <td key={x.number} className="px-2 py-1.5 text-center">
                        <span className={over ? 'text-rose-400' : 'text-slate-200'}>{count ?? '?'}</span>
                        <span className="text-slate-500"> / {limit ?? 'libre'}</span>
                        {over && <span className="block text-[10px] font-medium uppercase tracking-[0.12em] text-rose-400">dépasse</span>}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr className="border-b border-white/[0.06]">
                <th scope="row" className="py-1.5 pr-3 text-left font-semibold text-slate-300">Dans les limites</th>
                {b.brackets.map((x) => {
                  const [label, tone] = !x.fits ? ['Non', 'text-rose-400'] : unchecked(x) ? ['Non vérifié', 'text-slate-400'] : ['Oui', 'text-gain-400'];
                  return <td key={x.number} className={`px-2 py-1.5 text-center font-semibold ${tone}`}>{label}</td>;
                })}
              </tr>
              <tr>
                <th scope="row" className="py-1.5 pr-3 text-left font-normal text-slate-300">Mise en place (Wizards)</th>
                {b.brackets.map((x) => (
                  <td key={x.number} className="px-2 py-1.5 text-center text-slate-400">{x.turns ? `~${x.turns} tours` : 'rapide'}</td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-500">
          Wizards décrit des attentes, pas des règles : un deck dans les limites peut jouer plus fort, à discuter avec la table.
          Tours supplémentaires : une carte au plus jusqu'au bracket 3, le repère donné pour « pas d'enchaînement » ; une boucle de tours la dépasse à elle seule. Sources : Game Changers
          d'après Scryfall, fast mana d'après la liste de Wizards, combos, tours supplémentaires et destruction de terrains d'après Commander Spellbook.
        </p>
      </details>
    </section>
  );
}
