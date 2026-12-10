#!/usr/bin/env bash
#
# check-stack.sh — Vérifie une instance démarrée par le chemin que prend un navigateur :
# nginx (frontend + /api), et tout proxy placé devant lui si l'URL passe par ce proxy.
# Lecture seule, sauf la création du premier compte quand elle est demandée (CI).
#
# Usage : ./deploy/check-stack.sh [URL]          (défaut : http://localhost)
#   ./deploy/check-stack.sh https://mtg.example.com   # après un déploiement, à travers Traefik
#
# Variables :
#   MTG_CHECK_EMAIL / MTG_CHECK_PASSWORD   compte utilisé pour les vérifications connectées
#                                          (session, envoi d'un CSV de 2 Mo en aperçu) ; sans
#                                          elles ces vérifications sont sautées. Le compte ne
#                                          doit pas avoir la double authentification.
#   MTG_CHECK_REGISTER=1                   instance vierge : crée ce compte (administrateur).
#                                          Réservé à la CI, jamais sur une vraie installation.
#
# shellcheck disable=SC2016,SC2034  # check() évalue ses conditions plus tard : apostrophes voulues, variables lues par eval
set -euo pipefail

BASE="${1:-http://localhost}"; BASE="${BASE%/}"
EMAIL="${MTG_CHECK_EMAIL:-}"
PASSWORD="${MTG_CHECK_PASSWORD:-}"
command -v curl >/dev/null || { echo "[check] curl requis" >&2; exit 1; }

WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
FAILS=0
ok() { echo "  ✅ $1"; }
ko() { echo "  ❌ $1"; FAILS=$((FAILS + 1)); }
check() { if eval "$2"; then ok "$1"; else ko "$1"; fi; }

# get <chemin> : corps dans $WORK/body, en-têtes (minuscules) dans $WORK/head, code HTTP sur la sortie.
get() {
  curl -sS -m 30 -o "$WORK/body" -D "$WORK/head.raw" -w '%{http_code}' "$@" || true
  tr '[:upper:]' '[:lower:]' < "$WORK/head.raw" | tr -d '\r' > "$WORK/head"
}
header() { sed -n "s/^$1: *//p" "$WORK/head" | head -n1; }
json() { sed -n "s/.*\"$1\":\"\\{0,1\\}\\([^\",}]*\\).*/\\1/p" "$WORK/body" | head -n1; }

echo "[check] $BASE"

echo "API à travers le proxy"
code="$(get "$BASE/api/health")"
check "/api/health répond 200 (reçu $code)" '[ "$code" = 200 ]'
check "base et Redis joignables" 'grep -q "\"db\":\"up\"" "$WORK/body" && grep -q "\"redis\":\"up\"" "$WORK/body"'
echo "     version : $(json version)"
code="$(get "$BASE/api/collection")"
check "une route protégée répond 401 en JSON, pas la page d'accueil (reçu $code)" '[ "$code" = 401 ] && grep -q "\"error\"" "$WORK/body"'

echo "Frontend"
code="$(get "$BASE/")"
check "/ répond 200 (reçu $code)" '[ "$code" = 200 ]'
check "page de l'application servie" 'grep -q "id=\"root\"" "$WORK/body"'
check "index jamais mis en cache (cache-control: no-cache)" '[ "$(header cache-control)" = no-cache ]'
check "en-tête content-security-policy" 'header content-security-policy | grep -q "default-src"'
check "en-tête x-content-type-options: nosniff" '[ "$(header x-content-type-options)" = nosniff ]'
check "en-tête x-frame-options" '[ -n "$(header x-frame-options)" ]'
asset="$(grep -o '/assets/[^"]*\.js' "$WORK/body" | head -n1 || true)"
if [ -n "$asset" ]; then
  code="$(get "$BASE$asset")"
  check "script de l'application servi (reçu $code)" '[ "$code" = 200 ]'
  check "fichiers versionnés mis en cache pour de bon (immutable)" 'header cache-control | grep -q immutable'
else
  ko "aucun script /assets/ référencé par la page"
fi
code="$(get "$BASE/collection")"
check "adresse interne de l'application servie par la page (reçu $code)" '[ "$code" = 200 ] && grep -q "id=\"root\"" "$WORK/body"'

echo "Session"
if [ -z "$EMAIL" ] || [ -z "$PASSWORD" ]; then
  echo "  ⏭  MTG_CHECK_EMAIL / MTG_CHECK_PASSWORD absents : connexion et envoi de fichier non vérifiés"
else
  # Identifiants et jeton passent par des fichiers de $WORK (mode 700), jamais par la ligne de
  # commande de curl, lisible des autres utilisateurs de la machine.
  esc() { printf '%s' "$1" | sed 's/[\\"]/\\&/g'; }
  printf '{"email":"%s","password":"%s"}' "$(esc "$EMAIL")" "$(esc "$PASSWORD")" > "$WORK/creds"
  if [ "${MTG_CHECK_REGISTER:-}" = 1 ]; then
    get "$BASE/api/auth/setup-status" >/dev/null
    if grep -q '"needsSetup":true' "$WORK/body"; then
      code="$(get -X POST -H 'Content-Type: application/json' --data-binary @"$WORK/creds" "$BASE/api/auth/register")"
      check "premier compte créé (reçu $code)" '[ "$code" = 201 ]'
    fi
  fi
  code="$(get -X POST -H 'Content-Type: application/json' --data-binary @"$WORK/creds" -c "$WORK/cookies" "$BASE/api/auth/login")"
  check "connexion (reçu $code)" '[ "$code" = 200 ]'
  token="$(json accessToken)"
  check "jeton d'accès reçu" '[ -n "$token" ]'
  printf 'Authorization: Bearer %s\n' "$token" > "$WORK/auth"
  cookie="$(header set-cookie)"
  check "cookie de session HttpOnly, SameSite=Strict, limité à /api/auth" \
    'grep -q "httponly" <<< "$cookie" && grep -q "samesite=strict" <<< "$cookie" && grep -q "path=/api/auth" <<< "$cookie"'
  case "$BASE" in https://*) check "cookie de session marqué Secure en HTTPS" 'grep -q "secure" <<< "$cookie"' ;; esac
  code="$(get -X POST -b "$WORK/cookies" "$BASE/api/auth/refresh")"
  check "session prolongée par le cookie (reçu $code)" '[ "$code" = 200 ]'

  echo "Envoi de fichier"
  # Une ligne, plus une colonne de remplissage : la taille seule est en jeu. Aperçu : rien n'est importé.
  mkcsv() { { printf 'Count,Name,Edition,Padding\n1,Check Stack,chk,'; head -c "$2" /dev/zero | tr '\0' x; printf '\n'; } > "$1"; }
  mkcsv "$WORK/2mo.csv" $((2 * 1024 * 1024))
  mkcsv "$WORK/6mo.csv" $((6 * 1024 * 1024))
  code="$(get -X POST -H @"$WORK/auth" -F "file=@$WORK/2mo.csv;type=text/csv" --form-string dryRun=1 "$BASE/api/import/csv")"
  check "aperçu d'un CSV de 2 Mo accepté (reçu $code)" '[ "$code" = 200 ] && grep -q "\"dryRun\":true" "$WORK/body"'
  code="$(get -X POST -H @"$WORK/auth" -F "file=@$WORK/6mo.csv;type=text/csv" --form-string dryRun=1 "$BASE/api/import/csv")"
  check "CSV de 6 Mo refusé (reçu $code)" '[ "$code" = 413 ]'
fi

if [ "$FAILS" -gt 0 ]; then
  echo "[check] ❌ $FAILS vérification(s) en échec"
  exit 1
fi
echo "[check] ✅ tout est bon"
