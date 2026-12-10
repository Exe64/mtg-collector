import { Router } from 'express';
import multer from 'multer';
import { parse } from 'csv-parse/sync';

import { requireAuth } from '../middleware/auth.js';
import { importLimiter, isDryRun } from '../middleware/limiters.js';
import { importCsv, dryRunImport } from '../services/importer.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024 } });
const MAX_IMPORT_ROWS = 20000; // plafond dur : évite des dizaines de milliers de lookups Scryfall séquentiels

// Fichier au-delà du plafond : 413 lisible plutôt qu'une « Erreur interne ».
// Le même plafond (plus l'enveloppe du formulaire) est posé dans frontend/nginx.conf.
const uploadCsv = (req, res, next) => upload.single('file')(req, res, (err) => {
  if (err?.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'Fichier trop volumineux (5 Mo maximum)' });
  return next(err);
});

// POST /api/import/csv  (multipart : champ "file", + "mode" merge|replace)
router.post('/csv', requireAuth, uploadCsv, importLimiter, async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: 'Fichier CSV manquant (champ "file")' });
    const mode = req.body.mode === 'replace' ? 'replace' : 'merge';
    const location = String(req.body.location || '').slice(0, 100);

    let rows;
    try {
      rows = parse(req.file.buffer.toString('utf8'), {
        columns: true,
        skip_empty_lines: true,
        trim: true,
        bom: true,
        relax_column_count: true,
      });
    } catch (e) {
      return res.status(400).json({ error: `CSV illisible : ${e.message}` });
    }

    if (rows.length > MAX_IMPORT_ROWS) {
      return res.status(400).json({ error: `Trop de lignes (${rows.length}). Maximum ${MAX_IMPORT_ROWS} par import.` });
    }

    if (isDryRun(req)) {
      return res.json({ dryRun: true, ...(await dryRunImport(rows)) });
    }

    const report = await importCsv(req.user.id, rows, mode, location);
    res.json(report);
  } catch (err) {
    next(err);
  }
});

export default router;
