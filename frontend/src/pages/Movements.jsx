import { useState, useEffect } from 'react';
import { Activity, TrendingDown, TrendingUp } from 'lucide-react';
import { api } from '../api/client';
import { useCardModal } from '../stores/cardModal';

const DAYS = [7, 30, 90];
const THRESHOLDS = [10, 20, 50];
const SORTS = [['impact', 'Impact total'], ['unit', 'Prix unitaire']];

// Montant signé : « +12,30 € », « −4,00 € ».
const signed = (v) => `${Number(v) > 0 ? '+' : Number(v) < 0 ? '−' : ''}${Math.abs(Number(v)).toFixed(2).replace('.', ',')} €`;

function MoveItem({ m, onOpen }) {
  // Sens lu sur la variation en euros : le pourcentage, arrondi, vaut 0 pour une petite baisse.
  const up = Number(m.diff_eur) >= 0;
  const qty = Number(m.quantity) || 1;
  return (
    <li className="flex items-center gap-2 py-1.5 text-sm">
      {m.image_uri_small && <img loading="lazy" src={m.image_uri_small} alt="" className="w-7 rounded-sm" />}
      <button type="button" onClick={() => onOpen(m.scryfall_id)} className="flex-1 min-w-0 text-left hover:text-indigo-300">
        <span className="block truncate">{m.name} <span className="text-xs text-slate-500 uppercase">{m.set_code}</span></span>
        <span className="block text-xs text-slate-400">
          {m.past_eur} € → {m.current_eur} €{qty > 1 && <> · {qty} exemplaires</>}
        </span>
      </button>
      <span className={`text-right font-semibold whitespace-nowrap ${up ? 'text-gain-400' : 'text-rose-400'}`}>
        {signed(m.impact_eur ?? m.diff_eur)}
        <span className="block text-xs font-normal">
          {up ? '▲' : '▼'} {Math.abs(Number(m.pct))}%{qty > 1 && <> · {signed(m.diff_eur)} l&apos;unité</>}
        </span>
      </span>
    </li>
  );
}

function Column({ title, items, empty, onOpen }) {
  return (
    <section className="bg-slate-800/50 border border-white/[0.06] rounded-xl p-4">
      <h2 className="text-sm font-semibold text-slate-300 mb-2">
        {title} <span className="text-xs text-slate-500">({items.length})</span>
      </h2>
      {items.length === 0 ? (
        <p className="text-xs text-slate-500">{empty}</p>
      ) : (
        <ul className="divide-y divide-slate-800 max-h-[72vh] overflow-auto pr-1">
          {items.map((m) => <MoveItem key={m.scryfall_id} m={m} onOpen={onOpen} />)}
        </ul>
      )}
    </section>
  );
}

export default function Movements() {
  const openCard = useCardModal((s) => s.open);
  const [days, setDays] = useState(30);
  const [threshold, setThreshold] = useState(20);
  const [sort, setSort] = useState('impact');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    api(`/collection/price-movers?days=${days}&threshold=${threshold}&limit=200&sort=${sort}`)
      .then((d) => { if (!cancelled) setData(d); })
      .catch(() => { if (!cancelled) setData(null); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [days, threshold, sort]);
  const effect = data?.marketEffect;

  return (
    <div>
      <header className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Mouvements de prix</h1>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-slate-400">Période</span>
            <div className="seg">
            {DAYS.map((d) => (
              <button key={d} type="button" onClick={() => setDays(d)}
                aria-pressed={days === d} className={`seg-btn ${days === d ? 'seg-btn-on' : ''}`}>{d} j</button>
            ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-400">Tri</span>
            <div className="seg">
            {SORTS.map(([key, label]) => (
              <button key={key} type="button" onClick={() => setSort(key)}
                aria-pressed={sort === key} className={`seg-btn ${sort === key ? 'seg-btn-on' : ''}`}>{label}</button>
            ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-400">Seuil</span>
            <div className="seg">
            {THRESHOLDS.map((t) => (
              <button key={t} type="button" onClick={() => setThreshold(t)}
                aria-pressed={threshold === t} className={`seg-btn ${threshold === t ? 'seg-btn-on' : ''}`}>{t}%</button>
            ))}
            </div>
          </div>
        </div>
      </header>

      <p className="text-sm text-slate-400 mb-4">
        Variations des cartes possédées sur la période choisie (basé sur l'historique de prix, qui s'enrichit chaque jour).
        Jusqu'à 200 cartes par colonne. L&apos;impact d&apos;une carte est sa variation multipliée par le nombre d&apos;exemplaires
        de la finition suivie (non-foil en priorité).
      </p>

      {!loading && effect && effect.cards > 0 && (
        <p className="mb-4 rounded-xl border border-white/[0.06] bg-slate-800/50 px-4 py-3 text-sm">
          <span className="text-slate-400">Effet marché sur {days} jours : </span>
          <span className={`font-semibold ${effect.eur >= 0 ? 'text-gain-400' : 'text-rose-400'}`}>{signed(effect.eur)}</span>
          <span className="text-xs text-slate-400">
            {' '}· hausses {signed(effect.gains)} · baisses {signed(effect.losses)} · {effect.cards} carte{effect.cards > 1 ? 's' : ''} dont le prix a bougé
          </span>
        </p>
      )}

      {loading ? (
        <div className="text-center text-slate-500 py-12">Chargement…</div>
      ) : !data ? (
        <div className="text-center text-slate-500 py-12">Pas encore de données.</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Column title={<><TrendingUp size={14} className="inline -mt-0.5" /> Hausses</>} items={data.gainers || []} empty="Aucune hausse sur la période." onOpen={openCard} />
          <Column title={<><TrendingDown size={14} className="inline -mt-0.5" /> Baisses</>} items={data.losers || []} empty="Aucune baisse sur la période." onOpen={openCard} />
          <Column title={<><Activity size={14} className="inline -mt-0.5" /> Variations ≥ {threshold}%</>} items={data.spikes || []}
            empty="Aucune variation au seuil (ou historique insuffisant)." onOpen={openCard} />
        </div>
      )}
    </div>
  );
}
