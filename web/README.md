# BCN Transit web

Versión web de BCN Transit, publicada en https://bcntransit.github.io/web/. Vite + React + TypeScript,
MapLibre GL JS y TanStack Query. La portada (raíz del repo) no cambia.

## Desarrollo

```bash
cd web
cp .env.example .env.local   # y rellena VITE_API_KEY
npm install
npm run dev                  # http://localhost:5173/web/
npm run lint
npm test                     # tests de la lógica pura (Vitest)
npm run build                # deja la web en web/dist
```

Sin backend local: en `.env.local`, `API_PROXY_TARGET=<URL del backend de producción>` y
`VITE_API_BASE_URL=http://localhost:5173`. Vite reenvía `/api` al backend (su CORS no admite
localhost) y la web lo pide al mismo origen. Cuenta para el límite de peticiones por IP.

- El backend (`BCN-Transit-Bot`) solo acepta CORS desde `http://localhost:5173` si corre con `ENV`
  distinto de `production`, y la clave web es su `BCN_TRANSIT_WEB_API_KEY`.
- Rutas por hash (`/web/#/lineas`): GitHub Pages no reescribe rutas.
- Textos: todos en `src/i18n/es.ts`.
- Lógica pura (cuenta atrás, sentidos de línea, filtros) en `src/lib/`, con tests al lado, como en la app.
- Tiempo real: las llegadas se piden cada 20 s solo con la pestaña a la vista; tras un 429 se espera lo
  que diga `Retry-After` (`src/api/queries.ts`).
- Mapa: la red de metro, FGC, Rodalies y tram entera, con los trazados de `/{red}/lines` (polilíneas
  de Google) y las estaciones de `/{red}/network/stations`. Bus no: son demasiadas líneas. La estación
  abierta y la línea resaltada van en la URL (`/web/#/?estacion=metro-104&linea=metro-94`).
- Trenes: solo los de la línea resaltada, y estimados. La clave web no puede leer posiciones de
  vehículos, así que cada 30 s se pide `/{red}/{stations|stops}/{id}/routes/{línea}` en todas sus
  estaciones (6 a la vez; hasta 44 en la RG1, ~90 peticiones/min) y cada tren se sitúa entre la
  estación anterior y la próxima según lo que le falta (`src/lib/trains.ts`). Todas las líneas a la
  vez no: ~490 estaciones superarían el límite de 600/min. Se apaga con `config.liveTrains`.
- Buscador: en la barra superior del mapa (`/` lo enfoca). Lo que está en el mapa se abre en él; las
  paradas de bus y Bicing, con una chincheta y su panel; las líneas de bus, en su página.
- Cliente de API: `src/api/client.ts` (tipos en `src/api/types.ts`). Solo `GET` y solo los routers de
  lectura que acepta la clave web. Un `transport_type` desconocido se ignora (`src/api/transport.ts`).
- TypeScript está fijado en 6.0: typescript-eslint aún no admite la 7.

## Publicación

`.github/workflows/pages.yml` se lanza en cada push a `main` y a mano (Actions → Deploy GitHub Pages
→ Run workflow). Compila `web/`, y `.github/scripts/assemble-site.sh` monta el sitio con una lista
cerrada: `index.html`, `privacy-policy.html`, `app-ads.txt`, `icon.png` y `assets/` en la raíz, la web
en `/web/` y un `.nojekyll`. El script falla si falta `privacy-policy.html` o `app-ads.txt`, o si una
página de la portada enlaza un fichero local que no se ha copiado.

Reproducir el montaje en local:

```bash
(cd web && npm ci && npm run build) && bash .github/scripts/assemble-site.sh /tmp/site
python -m http.server 8080 --directory /tmp/site   # http://localhost:8080/ y /web/
```

### Secretos del repo

Settings → Secrets and variables → Actions → New repository secret:

- `VITE_API_BASE_URL`: URL del backend, sin `/api` ni barra final.
- `VITE_API_KEY`: la clave web del backend.

Sin ellos el workflow avisa, publica la portada igual y la web no llega al backend.

### Pasar Pages de "deploy from branch" a GitHub Actions (una sola vez)

1. Crear los dos secretos de arriba.
2. Settings → Pages → Build and deployment → Source: **GitHub Actions**. La última publicación
   sigue en línea hasta el siguiente despliegue.
3. Llevar el workflow a `main` (merge de `feat/web`). El push lanza el despliegue; se puede repetir
   desde Actions → Deploy GitHub Pages → Run workflow.
4. Comprobar las URLs (abajo).

Vuelta atrás: Source → Deploy from a branch → `main` / `(root)`.

### Comprobación tras desplegar

```bash
for path in / /privacy-policy.html /app-ads.txt /icon.png /assets/bcn_transit.png /web/; do
  printf '%-26s %s\n' "$path" "$(curl -s -o /dev/null -w '%{http_code}' "https://bcntransit.github.io$path")"
done
# Todas 200. AdMob necesita esta línea exacta:
curl -s https://bcntransit.github.io/app-ads.txt
# Lo que no se publica tiene que dar 404:
for path in /README.md /skills-lock.json /screenshots-editor/ /web/package.json; do
  printf '%-26s %s\n' "$path" "$(curl -s -o /dev/null -w '%{http_code}' "https://bcntransit.github.io$path")"
done
```
