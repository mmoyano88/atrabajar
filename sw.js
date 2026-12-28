/**
 * SERVICE WORKER — Agenda Multimedia (atrabajar)
 * ------------------------------------------------------------
 * REGLA DE ORO: cada vez que se suba a GitHub CUALQUIER archivo de la
 * app (index.html, styles.css, app.js, manifest.json, iconos o este
 * mismo archivo), hay que SUBIR EL NÚMERO de VERSION (v2, v3, v4...).
 * Eso obliga a cada dispositivo a descargar todo de nuevo y la app se
 * recarga sola una vez. Si se olvida, los móviles siguen con lo viejo.
 *
 * Un cambio solo en Code.gs NO sube VERSION (pero sí exige publicar
 * "Nueva versión" en Apps Script).
 *
 * Si se añade un archivo nuevo: ponerlo en index.html y en APP_SHELL.
 *
 * NOTA: esta app comparte dominio (mmoyano88.github.io) con Cuentas, y
 * el almacén de caché es común a todo el dominio. Por eso aquí solo se
 * borran las cachés propias (prefijo "atrabajar-" y la antigua
 * "agenda-multimedia-v1"), nunca las de otras apps.
 */
const VERSION = 'atrabajar-v40';
const CACHE_PREFIX = 'atrabajar-';
const LEGACY_CACHES = ['agenda-multimedia-v1'];

const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './tiempo.js',
  './manifest.json',
  './icon.svg',
  './google-sans-flex.woff2',
  './icono2-192.png',
  './icono2-512.png',
  './icono2-512-maskable.png',
  './atajo3-evento.png',
  './atajo3-tarea.png',
  './atajo3-nota.png',
  './atajo3-tiempo.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) =>
      // cache:'reload' evita que el navegador sirva copias viejas de su
      // caché HTTP (GitHub Pages las guarda unos minutos).
      Promise.all(APP_SHELL.map((url) =>
        fetch(new Request(url, { cache: 'reload' })).then((res) => {
          if (!res.ok) throw new Error('No se pudo descargar ' + url);
          return cache.put(url, res);
        })
      ))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== VERSION && (k.startsWith(CACHE_PREFIX) || LEGACY_CACHES.includes(k)))
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);

  // Solo GET de este mismo dominio. Nunca cachear Apps Script ni APIs externas.
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;

  event.respondWith(
    caches.open(VERSION).then((cache) =>
      cache.match(req, { ignoreSearch: true }).then((cached) => {
        const network = fetch(req)
          .then((res) => {
            if (res && res.status === 200 && res.type === 'basic') {
              cache.put(req, res.clone());
            }
            return res;
          })
          .catch(() => cached || (req.mode === 'navigate' ? cache.match('./index.html') : undefined));
        return cached || network;
      })
    )
  );
});
