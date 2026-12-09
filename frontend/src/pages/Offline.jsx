import { useState, useEffect, useMemo } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAuth } from '../stores/auth';
import { canStore, readCopy, refreshCopy, clearCopy, syncCopy, searchCopy } from '../offline';
import { CONDITION_LABEL } from '../constants';

const FINISH = { nonfoil: 'Normale', foil: 'Foil', etched: 'Etched' };
const panel = 'bg-slate-800/50 border border-white/[0.06] rounded-xl p-4';
const eur = (n) => `${Number(n).toFixed(2)} €`;
const printing = (v) => [v.set?.toUpperCase(), v.number].filter(Boolean).join(' ');

function when(iso) {
  return new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
}

function Wanted({ w }) {
  return (
    <>
      {w.quantity} voulu(s){w.set && ` · ${printing(w)}`}
      {w.eur != null && ` · ${eur(w.eur)}`}
      {w.target != null && ` · cible ${eur(w.target)}`}
      {w.target != null && w.eur != null && w.eur <= w.target && <span className="text-gold-200"> · cible atteinte</span>}
    </>
  );
}

/**
 * Consultation de la copie locale (collection et wishlist), en lecture seule.
 * `standalone` : l'application a démarré sans réseau, cet écran est le seul affiché.
 */
export default function Offline({ standalone = false }) {
  const user = useAuth((s) => s.user);
  const bootstrap = useAuth((s) => s.bootstrap);
  const [copy, setCopy] = useState(undefined); // undefined : lecture en cours ; null : pas de copie
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    // En ligne : la copie du jour, téléchargée au besoin ; réseau perdu en route : celle de l'appareil.
    (user ? syncCopy(user.id).catch(readCopy) : readCopy()).then(setCopy);
  }, [user]);

  const results = useMemo(() => (copy ? searchCopy(copy, query) : []), [copy, query]);

  async function update() {
    setBusy(true);
    setError(null);
    try {
      setCopy(await refreshCopy());
    } catch {
      setError('Mise à jour impossible : serveur injoignable.');
    } finally {
      setBusy(false);
    }
  }

  async function erase() {
    await clearCopy();
    setCopy(null);
    if (standalone) bootstrap(); // plus de copie : retour à l'écran de connexion
  }

  const body = (
    <div className="space-y-4">
      <h1 className="page-title">Hors ligne</h1>

      {standalone && (
        <div role="status" className={`${panel} flex flex-wrap items-center gap-3 text-sm text-slate-300`}>
          <span className="mr-auto">Serveur injoignable : consultation de la copie de cet appareil, en lecture seule.</span>
          <button type="button" onClick={bootstrap} className="btn-outline">Réessayer</button>
        </div>
      )}

      {copy === undefined ? (
        <p className="text-slate-500">Chargement…</p>
      ) : copy === null ? (
        <p className={`${panel} text-sm text-slate-400`}>
          {canStore()
            ? 'Aucune copie sur cet appareil.'
            : 'La copie hors ligne demande une adresse en https : ce navigateur ne peut rien conserver ici.'}
          {canStore() && user && (
            <button type="button" onClick={update} disabled={busy} className="btn-outline ml-3 disabled:opacity-50">Télécharger la copie</button>
          )}
        </p>
      ) : (
        <>
          <section className={`${panel} text-sm text-slate-400`}>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <p className="mr-auto">
                Copie du <span className="text-slate-100">{when(copy.at)}</span>
                {' · '}{copy.collection.length} ligne(s) de collection, {copy.wishlist.length} en wishlist
              </p>
              {!standalone && (
                <button type="button" onClick={update} disabled={busy} className="btn-outline flex items-center gap-1.5 disabled:opacity-50">
                  <RefreshCw size={14} className={busy ? 'animate-spin' : ''} /> Mettre à jour
                </button>
              )}
              <button type="button" onClick={erase} className="rounded-md px-3 py-2 text-sm text-rose-400 hover:text-rose-300">Effacer la copie</button>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              Mise à jour une fois par jour à l&apos;ouverture de l&apos;application. Elle reste lisible sur cet appareil
              sans réseau ni mot de passe, et s&apos;efface à la déconnexion.
            </p>
            {error && <p role="alert" className="mt-2 text-xs text-rose-400">{error}</p>}
          </section>

          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Nom de carte, en français ou en anglais"
            aria-label="Rechercher dans la copie"
            autoFocus={standalone}
            className="w-full rounded-lg bg-slate-800 border border-edge px-3 py-2.5 text-sm text-slate-100"
          />

          {query.trim().length >= 2 ? (
            <section aria-label="Résultats">
              <p role="status" className="text-xs text-slate-500 mb-2">
                {results.length === 0 ? 'Aucune carte de ce nom dans la copie : ni possédée, ni en wishlist.' : `${results.length} carte(s)${results.length === 50 ? ' (les 50 premières)' : ''}`}
              </p>
              <ul className="space-y-2">
                {results.map((c) => (
                  <li key={c.name} className={panel}>
                    <div className="flex flex-wrap items-baseline gap-x-2">
                      <span className="font-display text-lg font-semibold text-slate-50">{c.name}</span>
                      {c.nameFr && c.nameFr !== c.name && <span className="text-sm text-slate-400">{c.nameFr}</span>}
                      <span className={`ml-auto text-sm font-semibold ${c.owned ? 'text-emerald-400' : 'text-slate-500'}`}>
                        {c.owned ? `${c.owned} exemplaire(s)` : 'Non possédée'}
                      </span>
                    </div>
                    {c.versions.length > 0 && (
                      <ul className="mt-1.5 divide-y divide-slate-800 text-sm text-slate-300">
                        {c.versions.map((v, i) => (
                          <li key={i} className="flex flex-wrap gap-x-2 py-1">
                            <span className="tabular-nums text-slate-100">{v.quantity} ×</span>
                            <span>{printing(v)}</span>
                            <span className="text-slate-400">{FINISH[v.finish] || v.finish} · {v.language?.toUpperCase()} · {CONDITION_LABEL[v.condition] || v.condition}</span>
                            {v.location && <span className="ml-auto text-gold-200">{v.location}</span>}
                          </li>
                        ))}
                      </ul>
                    )}
                    {c.wanted.map((w, i) => (
                      <p key={i} className="mt-1.5 text-sm text-slate-300">En wishlist : <Wanted w={w} /></p>
                    ))}
                  </li>
                ))}
              </ul>
            </section>
          ) : copy.wishlist.length > 0 && (
            <section className={panel}>
              <h2 className="text-sm font-semibold text-slate-300 mb-2">Wishlist</h2>
              <ul className="divide-y divide-slate-800 text-sm">
                {copy.wishlist.map(([name, , set, number, quantity, target, price], i) => (
                  <li key={i} className="flex flex-wrap gap-x-2 py-1.5">
                    <span className="text-slate-100">{name}</span>
                    <span className="ml-auto text-slate-400"><Wanted w={{ set, number, quantity, target, eur: price }} /></span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );

  if (!standalone) return body;
  return (
    <div className="min-h-screen bg-slate-900 text-slate-100">
      <main className="mx-auto max-w-3xl px-4 py-6">{body}</main>
    </div>
  );
}
