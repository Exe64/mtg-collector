#!/usr/bin/env bash
#
# verify-backup.sh — Test de restauration : restaure le dernier dump dans un
# PostgreSQL JETABLE (conteneur temporaire), s'arrête à la première erreur SQL et
# compare le nombre de lignes des tables critiques à la production (lecture seule).
# Ne modifie PAS la base de production.
#
# Usage : ./deploy/verify-backup.sh  [chemin/vers/un_dump.sql.gz(.gpg)]
#   (sans argument → prend le dump le plus récent de MTG_BACKUP_DIR)
#   Avec un dump en argument, le résultat n'est pas enregistré : l'Administration garde celui du
#   dernier test planifié. Pour un dump ancien, relever MTG_VERIFY_TOLERANCE (100 : pas de comparaison).
#   À planifier chaque semaine (crontab de l'hôte), ex. le dimanche à 3h :
#   0 3 * * 0 /opt/mtg-collector/deploy/verify-backup.sh >> /var/log/mtg-backup.log 2>&1
#
# Le résultat est écrit dans MTG_BACKUP_DIR/restore-test.json, que l'Administration affiche.
# Code de sortie : 0 si la sauvegarde est restaurable et cohérente, 1 sinon.
#
# Réutilise les variables de backup-db.sh (MTG_BACKUP_DIR, MTG_BACKUP_PASSPHRASE_FILE…), plus :
#   MTG_VERIFY_TOLERANCE        (défaut 20) part de lignes, en %, qui peut manquer par rapport à la
#                               production : la sauvegarde date de la nuit, la production a bougé depuis
#   MTG_VERIFY_PROD_CONTAINER   conteneur PostgreSQL de référence (défaut : service postgres du compose)
#
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="${MTG_APP_DIR:-$(cd "$SCRIPT_DIR/.." && pwd)}"
ENV_FILE="$APP_DIR/.env"

env_get() {
  [ -f "$ENV_FILE" ] || return 0
  local v
  v="$(grep -E "^${1}=" "$ENV_FILE" | tail -n1 | cut -d= -f2-)"
  v="${v%\"}"; v="${v#\"}"; v="${v%\'}"; v="${v#\'}"
  printf '%s' "$v"
}

BACKUP_DIR="${MTG_BACKUP_DIR:-$(env_get MTG_BACKUP_DIR)}"; BACKUP_DIR="${BACKUP_DIR:-${APP_DIR}-backups}"
PASS_FILE="${MTG_BACKUP_PASSPHRASE_FILE:-$(env_get MTG_BACKUP_PASSPHRASE_FILE)}"
PASS="${MTG_BACKUP_PASSPHRASE:-$(env_get MTG_BACKUP_PASSPHRASE)}"
DB_USER="${DB_USER:-$(env_get DB_USER)}"; DB_USER="${DB_USER:-magic_user}"
TOLERANCE="${MTG_VERIFY_TOLERANCE:-20}"
# Tables qui ne se reconstruisent pas depuis Scryfall.
TABLES=(users collection_entries collection_snapshots wishlist decks)

NAME="mtg-verify-$$"
EXPLICIT="${1:-}"
ERR="$(mktemp)"
file=""
OK=0
MESSAGE="test interrompu avant la fin"
TABLES_JSON=""

# Texte sans guillemet ni barre oblique inverse, sur une ligne : il part tel quel dans le JSON.
plain() { sed 's/["\\]//g' | tr '\n' ' ' | sed 's/ *$//'; }

# Écrit le résultat pour l'Administration, que le test réussisse ou non.
write_result() {
  [ -z "$EXPLICIT" ] || return 0   # contrôle manuel d'un dump choisi : ce n'est pas le test du dernier dump
  [ -d "$BACKUP_DIR" ] || return 0
  local ok=false dump
  [ "$OK" = 1 ] && ok=true
  dump="$(basename "${file:-}" | plain)"
  printf '{"at":"%s","ok":%s,"dump":"%s","message":"%s","tables":{%s}}\n' \
    "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$ok" "$dump" "$(printf '%s' "$MESSAGE" | plain)" "$TABLES_JSON" \
    > "$BACKUP_DIR/restore-test.json.tmp" || return 1
  # Lisible par le backend (autre utilisateur, dossier monté en lecture seule) : que des compteurs, aucun secret.
  chmod 644 "$BACKUP_DIR/restore-test.json.tmp" && mv "$BACKUP_DIR/restore-test.json.tmp" "$BACKUP_DIR/restore-test.json"
}
finish() {
  # -v : l'image déclare un volume de données ; sans lui, chaque test laisse une copie restaurée de la base
  docker rm -fv "$NAME" >/dev/null 2>&1 || true
  rm -f "$ERR"
  write_result || echo "[verify] résultat non écrit dans $BACKUP_DIR" >&2
  if [ "$OK" = 1 ]; then echo "[verify] ✅ $MESSAGE"; else echo "[verify] ❌ $MESSAGE" >&2; fi
}
trap finish EXIT
fail() { MESSAGE="$1"; exit 1; }

command -v docker >/dev/null || fail "docker requis"

# Dump à vérifier : argument explicite, sinon le plus récent
file="${EXPLICIT:-$(find "$BACKUP_DIR" -maxdepth 1 -name 'magic_collection_*.sql.gz*' -printf '%T@ %p\n' 2>/dev/null | sort -rn | head -n1 | cut -d' ' -f2- || true)}"
[ -n "$file" ] && [ -s "$file" ] || fail "aucune sauvegarde trouvée dans $BACKUP_DIR"
echo "[verify] dump : $file"

# Production : conteneur PostgreSQL du compose, pour la même image et pour les compteurs de référence.
PROD="${MTG_VERIFY_PROD_CONTAINER:-$(cd "$APP_DIR" && docker compose ps -q postgres 2>/dev/null | head -n1 || true)}"
IMAGE="postgres:16-alpine"
if [ -n "$PROD" ]; then
  prod_image="$(docker inspect -f '{{.Config.Image}}' "$PROD" 2>/dev/null | tr -d '[:space:]' || true)"
  if [ -n "$prod_image" ]; then IMAGE="$prod_image"; fi
fi

echo "[verify] démarrage d'un PostgreSQL temporaire ($IMAGE)…"
docker run --rm -d --name "$NAME" -e POSTGRES_PASSWORD=verify -e POSTGRES_DB=verify "$IMAGE" >/dev/null \
  || fail "impossible de démarrer le PostgreSQL temporaire ($IMAGE)"
# En TCP : le serveur provisoire de l'initialisation n'écoute que sur le socket, on attend le vrai.
ready=0
for _ in $(seq 1 60); do
  if docker exec "$NAME" pg_isready -h 127.0.0.1 -U postgres -d verify >/dev/null 2>&1; then ready=1; break; fi
  sleep 1
done
[ "$ready" = 1 ] || fail "le PostgreSQL temporaire n'a pas démarré"
# rôle attendu par les ALTER ... OWNER du dump
docker exec "$NAME" psql -U postgres -d verify -c "CREATE ROLE \"$DB_USER\" NOLOGIN" >/dev/null 2>&1 || true

decrypt() {
  if [[ "$file" == *.gpg ]]; then
    # LC_ALL=C : messages de gpg stables, lus plus bas pour nommer la cause d'un échec
    if [ -n "$PASS_FILE" ]; then LC_ALL=C gpg --batch --passphrase-file "$PASS_FILE" -d "$file"
    else LC_ALL=C gpg --batch --passphrase "$PASS" -d "$file"; fi
  else cat "$file"; fi
}

echo "[verify] restauration dans la base jetable (arrêt à la première erreur)…"
if ! decrypt 2>>"$ERR" | gunzip 2>>"$ERR" | docker exec -i "$NAME" psql -U postgres -d verify -v ON_ERROR_STOP=1 -q >/dev/null 2>>"$ERR"; then
  cat "$ERR" >&2
  # Première erreur SQL ; à défaut l'échec de déchiffrement, puis le dernier message de gpg ou de gzip.
  cause="$(grep -m1 'ERROR' "$ERR" || grep -m1 -E 'gpg: .*failed' "$ERR" || grep -E 'gpg:|gzip:' "$ERR" | tail -n1 || true)"
  fail "restauration en erreur : ${cause:-voir le journal}"
fi

count() { docker exec "$1" psql -U "$2" -d "$3" -tAc "SELECT count(*) FROM $4" 2>/dev/null | tr -d '[:space:]'; }

problems=()
compared=0
echo "[verify] ---- Lignes restaurées / en production ----"
for t in "${TABLES[@]}"; do
  restored="$(count "$NAME" postgres verify "$t" || true)"
  [[ "$restored" =~ ^[0-9]+$ ]] || fail "table $t absente de la sauvegarde"
  prod=""
  if [ -n "$PROD" ]; then prod="$(count "$PROD" "$DB_USER" magic_collection "$t" || true)"; fi
  if [[ "$prod" =~ ^[0-9]+$ ]]; then
    compared=1
    # Plancher arrondi à l'inférieur (une ligne ajoutée depuis la nuit à une petite table n'est pas
    # un échec), mais jamais 0 : une table non vide en production ne peut pas être vide ici.
    floor=$(( prod * (100 - TOLERANCE) / 100 ))
    if [ "$prod" -gt 0 ] && [ "$floor" -lt 1 ] && [ "$TOLERANCE" -lt 100 ]; then floor=1; fi
    if [ "$restored" -lt "$floor" ]; then problems+=("$t : $restored ligne(s) restaurée(s) pour $prod en production"); fi
  else
    prod="null"
  fi
  printf '[verify] %-22s %8s / %s\n' "$t" "$restored" "$prod"
  TABLES_JSON+="${TABLES_JSON:+,}\"$t\":{\"restored\":$restored,\"production\":$prod}"
  if [ "$t" = users ] && [ "$restored" -lt 1 ]; then problems+=("aucun compte dans la sauvegarde"); fi
done

if [ "${#problems[@]}" -gt 0 ]; then
  fail "sauvegarde incomplète — $(IFS=';'; echo "${problems[*]}")"
fi

OK=1
if [ "$compared" = 1 ]; then
  MESSAGE="restauration complète, compteurs cohérents avec la production"
else
  MESSAGE="restauration complète ; production injoignable, compteurs non comparés"
fi
