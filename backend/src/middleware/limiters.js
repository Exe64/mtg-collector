import { rateLimit } from 'express-rate-limit';

const opts = (windowMs, max) => ({
  windowMs,
  max,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Trop de requêtes, réessayez plus tard' },
});

// Garde-fou global anti-flood sur toute l'API (par IP). GLOBAL_RATE_LIMIT ne sert qu'aux parcours
// de bout en bout, qui enchaînent en une minute plus de chargements de page qu'un utilisateur.
export const globalLimiter = rateLimit(opts(60 * 1000, Number(process.env.GLOBAL_RATE_LIMIT) || 300));

// Proxy Scryfall (recherche + autocomplétion) : protège la clé/IP Scryfall.
export const searchLimiter = rateLimit(opts(60 * 1000, 90));

// Imports CSV : rares et coûteux (résolution Scryfall en masse). Les aperçus (dryRun)
// ne comptent pas : on en fait un par lot avant chaque import. À monter après multer,
// le champ `dryRun` n'étant lisible qu'une fois le formulaire décodé.
export const isDryRun = (req) => ['true', '1'].includes(req.body?.dryRun);
export const importLimiter = rateLimit({ ...opts(15 * 60 * 1000, 10), skip: isDryRun });

// Exports (génération PDF surtout) : coûteux en CPU.
export const exportLimiter = rateLimit(opts(60 * 1000, 20));

// Vérification manuelle des mises à jour : quota GitHub non authentifié = 60 req/h par IP.
export const updateCheckLimiter = rateLimit(opts(60 * 60 * 1000, 10));
