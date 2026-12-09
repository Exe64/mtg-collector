import { useState, useEffect, useCallback } from 'react';
import { api } from '../api/client';
import { useCardModal } from '../stores/cardModal';

const DIR_LABEL = { below: 'sous', above: 'au-dessus de' };

function fmtDate(iso) {
  return new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

// Webhook Discord du compte : l'adresse vaut droit d'écriture sur le salon, le serveur ne la renvoie jamais.
function Discord() {
  const [configured, setConfigured] = useState(false);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState(null);

  useEffect(() => {
    api('/alerts/discord').then((d) => setConfigured(d.configured)).catch(() => {});
  }, []);

  async function run(action, done) {
    setBusy(true);
    setStatus(null);
    try {
      await action();
      setStatus({ ok: true, text: done });
    } catch (err) {
      setStatus({ ok: false, text: err.message });
    } finally {
      setBusy(false);
    }
  }

  function save(e) {
    e.preventDefault();
    run(async () => {
      await api('/alerts/discord', { method: 'PUT', body: { url: url.trim() } });
      setConfigured(true);
      setUrl('');
    }, 'Webhook enregistré.');
  }
  const remove = () => run(async () => {
    await api('/alerts/discord', { method: 'PUT', body: { url: null } });
    setConfigured(false);
  }, 'Webhook retiré.');
  const sendTest = () => run(() => api('/alerts/discord/test', { method: 'POST' }), 'Message de test envoyé.');

  return (
    <section className="bg-slate-800/50 border border-white/[0.06] rounded-xl p-4">
      <h2 className="text-sm font-semibold text-slate-300 mb-2">Discord</h2>
      <p className="text-xs text-slate-400 mb-3">
        Les alertes déclenchées sont aussi envoyées dans un salon Discord, en un message par mise à jour des prix.
        Dans Discord : Modifier le salon, Intégrations, Webhooks, puis « Copier l&apos;URL du webhook ».
      </p>
      {configured && (
        <div className="flex flex-wrap items-center gap-2 mb-3">
          <span className="text-sm text-emerald-400 mr-auto">Webhook enregistré</span>
          <button type="button" onClick={sendTest} disabled={busy} className="btn-outline disabled:opacity-50">Envoyer un test</button>
          <button type="button" onClick={remove} disabled={busy} className="rounded-md px-3 py-2 text-sm text-rose-400 hover:text-rose-300 disabled:opacity-50">Retirer</button>
        </div>
      )}
      <form onSubmit={save} className="flex flex-wrap items-end gap-2">
        <label className="flex-1 min-w-[16rem] text-xs text-slate-400">
          {configured ? 'Remplacer par une autre adresse' : 'Adresse du webhook'}
          <input
            type="url"
            required
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="https://discord.com/api/webhooks/…"
            autoComplete="off"
            className="mt-1 w-full rounded-lg bg-slate-800 border border-edge px-3 py-2 text-sm text-slate-100"
          />
        </label>
        <button type="submit" disabled={busy} className="rounded-md bg-indigo-600 hover:bg-indigo-500 text-slate-900 px-4 py-2 text-sm disabled:opacity-50">Enregistrer</button>
      </form>
      <p role="status" className={`mt-2 text-xs min-h-4 ${status?.ok ? 'text-emerald-400' : 'text-rose-400'}`}>{status?.text}</p>
    </section>
  );
}

export default function Alerts() {
  const openCard = useCardModal((s) => s.open);
  const [alerts, setAlerts] = useState([]);
  const [notifs, setNotifs] = useState([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, n] = await Promise.all([
        api('/alerts'),
        api('/alerts/notifications'),
      ]);
      setAlerts(a.alerts || []);
      setNotifs(n.notifications || []);
      // Ouvrir la page = prendre connaissance des notifications
      if ((n.unread || 0) > 0) api('/alerts/notifications/read', { method: 'POST' }).catch(() => {});
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function remove(id) {
    await api(`/alerts/${id}`, { method: 'DELETE' });
    load();
  }

  if (loading) return <div className="text-center text-slate-500 py-12">Chargement…</div>;

  return (
    <div className="space-y-5">
      <h1 className="page-title">Alertes de prix</h1>

      <section className="bg-slate-800/50 border border-white/[0.06] rounded-xl p-4">
        <h2 className="text-sm font-semibold text-slate-300 mb-2">Notifications récentes</h2>
        {notifs.length === 0 ? (
          <p className="text-xs text-slate-500">Aucune notification. Les alertes déclenchées apparaîtront ici.</p>
        ) : (
          <ul className="divide-y divide-slate-800">
            {notifs.map((n) => (
              <li key={n.id} className="flex items-center gap-2 py-1.5 text-sm">
                <span className={`shrink-0 w-2 h-2 rounded-full ${n.read_at ? 'bg-transparent' : 'bg-indigo-400'}`} />
                {n.scryfall_id ? (
                  <button type="button" onClick={() => openCard(n.scryfall_id)} className="flex-1 text-left hover:text-indigo-300">{n.message}</button>
                ) : (
                  <span className="flex-1">{n.message}</span>
                )}
                <span className="text-xs text-slate-500 whitespace-nowrap">{fmtDate(n.created_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="bg-slate-800/50 border border-white/[0.06] rounded-xl p-4">
        <h2 className="text-sm font-semibold text-slate-300 mb-2">Alertes définies</h2>
        {alerts.length === 0 ? (
          <p className="text-xs text-slate-500">
            Aucune alerte. Ouvre une carte et clique sur « 🔔 Alerte prix » pour en créer une.
          </p>
        ) : (
          <ul className="divide-y divide-slate-800">
            {alerts.map((a) => (
              <li key={a.id} className="flex items-center gap-2 py-1.5 text-sm">
                {a.image_uri_small && <img loading="lazy" src={a.image_uri_small} alt="" className="w-7 rounded-sm" />}
                <button type="button" onClick={() => openCard(a.scryfall_id)} className="flex-1 min-w-0 text-left hover:text-indigo-300">
                  <span className="block truncate">{a.name} <span className="text-xs text-slate-500 uppercase">{a.set_code}</span></span>
                  <span className="block text-xs text-slate-400">
                    Prix {DIR_LABEL[a.direction]} {Number(a.threshold_eur).toFixed(2)} €
                    {a.current_eur != null && <span className="text-slate-500"> · actuel {Number(a.current_eur).toFixed(2)} €</span>}
                  </span>
                </button>
                {a.active ? (
                  <span className="text-xs text-emerald-400 whitespace-nowrap">active</span>
                ) : (
                  <span className="text-xs text-slate-500 whitespace-nowrap" title={a.triggered_at ? fmtDate(a.triggered_at) : ''}>déclenchée</span>
                )}
                <button type="button" onClick={() => remove(a.id)} aria-label="Supprimer" className="text-rose-400 hover:text-rose-300 px-1">✕</button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Discord />
    </div>
  );
}
