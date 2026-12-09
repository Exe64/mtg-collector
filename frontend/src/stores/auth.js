import { create } from 'zustand';
import { api, setAccessToken } from '../api/client';
import { readCopy, clearCopy, syncCopy } from '../offline';

// Session ouverte : la copie hors ligne est mise à jour en arrière-plan si elle a plus de 24 h.
function enter(set, user) {
  set({ user, status: 'authed' });
  syncCopy(user.id).catch(() => {});
}

export const useAuth = create((set) => ({
  user: null,
  status: 'loading', // 'loading' | 'authed' | 'guest' | 'offline'

  // Au démarrage : tente un refresh via le cookie httpOnly, puis charge /me.
  async bootstrap() {
    // Session refusée par le serveur (absente, expirée, compte supprimé), à distinguer d'un serveur injoignable.
    let refused = false;
    try {
      const r = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' });
      refused = r.status === 401 || r.status === 403;
      if (!r.ok) throw new Error('no session');
      const { accessToken } = await r.json();
      setAccessToken(accessToken);
      const { user } = await api('/auth/me');
      enter(set, user);
    } catch {
      setAccessToken(null);
      // Pas de réponse utilisable (pas de réseau, serveur en panne) : la copie de l'appareil
      // reste consultable. Une session refusée l'efface, comme une déconnexion.
      if (refused) await clearCopy();
      else if (await readCopy()) return set({ user: null, status: 'offline' });
      return set({ user: null, status: 'guest' });
    }
  },

  // Renvoie { mfaRequired: true } si le compte a un second facteur et qu'aucun
  // code n'a été fourni ; l'appelant réaffiche alors le formulaire avec le champ code.
  async login(email, password, code) {
    const data = await api('/auth/login', { method: 'POST', body: { email, password, code } });
    if (data.mfaRequired) return { mfaRequired: true };
    setAccessToken(data.accessToken);
    enter(set, data.user);
    return {};
  },

  async register(email, password, display_name) {
    const { user, accessToken } = await api('/auth/register', {
      method: 'POST',
      body: { email, password, display_name },
    });
    setAccessToken(accessToken);
    enter(set, user);
  },

  async logout() {
    try { await api('/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
    await clearCopy();
    setAccessToken(null);
    set({ user: null, status: 'guest' });
  },
}));
