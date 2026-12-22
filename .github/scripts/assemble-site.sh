#!/usr/bin/env bash
# Monta el sitio de GitHub Pages en un directorio (por defecto _site/): la portada tal cual en la
# raíz y la web compilada (web/dist) en /web/. Lista cerrada: nada más del repo se publica.
# Lo usa .github/workflows/pages.yml y sirve para reproducir el montaje en local:
#   (cd web && npm run build) && bash .github/scripts/assemble-site.sh /tmp/site
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
OUT="${1:-$ROOT/_site}"

# Ficheros de la portada. privacy-policy.html y app-ads.txt son obligatorios: Play Store y AdMob
# leen esas URLs
PORTADA_FILES=(index.html privacy-policy.html app-ads.txt icon.png)
PORTADA_DIRS=(assets)

fail() {
  echo "::error::$1" >&2
  exit 1
}

case "$(cd "$(dirname "$OUT")" 2>/dev/null && pwd)/$(basename "$OUT")" in
  "$ROOT" | "/" | "$ROOT/web" | "$ROOT/assets") fail "Refusing to use '$OUT' as output directory" ;;
esac

[ -f "$ROOT/web/dist/index.html" ] || fail "web/dist/index.html not found: build the web first (cd web && npm run build)"

rm -rf "$OUT"
mkdir -p "$OUT"

for file in "${PORTADA_FILES[@]}"; do
  [ -f "$ROOT/$file" ] || fail "Missing $file in the repo root"
  cp "$ROOT/$file" "$OUT/$file"
done
for dir in "${PORTADA_DIRS[@]}"; do
  [ -d "$ROOT/$dir" ] || fail "Missing $dir/ in the repo root"
  cp -R "$ROOT/$dir" "$OUT/$dir"
done

cp -R "$ROOT/web/dist" "$OUT/web"
touch "$OUT/.nojekyll"

# --- Comprobaciones ---------------------------------------------------------------------------

for required in index.html privacy-policy.html app-ads.txt .nojekyll web/index.html; do
  [ -f "$OUT/$required" ] || fail "Assembled site is missing $required"
done

# Todo fichero local que enlacen las páginas de la portada tiene que estar en el sitio
missing=0
for page in index.html privacy-policy.html; do
  while IFS= read -r ref; do
    path="${ref%%[?#]*}"
    [ -z "$path" ] && continue
    if [ ! -e "$OUT/$path" ]; then
      echo "::error::$page references '$ref', which is not in the assembled site" >&2
      missing=1
    fi
  done < <(grep -oE '(src|href)="[^"]*"' "$OUT/$page" | sed -E 's/^(src|href)="(.*)"$/\2/' | grep -vE '^([a-zA-Z][a-zA-Z0-9+.-]*:|//|#)' || true)
done
[ "$missing" -eq 0 ] || fail "Broken local references in the portada"

echo "Site assembled in $OUT:"
(cd "$OUT" && find . -maxdepth 2 -not -path './assets/*' -not -path './web/assets/*' | sort)
