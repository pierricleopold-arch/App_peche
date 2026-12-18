/* Service worker du carnet de pêche : fait marcher l'appli sans internet.
   - Fichiers de l'appli : réseau d'abord (pour recevoir les mises à jour), copie locale si pas de réseau.
   - Bibliothèques (CDN) et modèle de reconnaissance : copie locale d'abord.
   - Fonds de carte : chaque tuile vue est gardée (dans la limite de MAX_TUILES) pour être revue hors ligne.
   - Météo : jamais mise en cache (l'appli la redemande au retour du réseau). */
const VERSION_CACHE = 'carnet-v2';
const APP = 'app-' + VERSION_CACHE, LIBS = 'libs-' + VERSION_CACHE, TUILES = 'tuiles-' + VERSION_CACHE;
const MAX_TUILES = 6000;
const CARTE = 'carte-v2';   // carte marine maison : jamais effacée lors des mises à jour
const FICHIERS_APP = ['./', 'index.html', 'maree.js', 'manifest.json', 'icon-512.png', 'apple-touch-icon.png'];
const LIBS_URLS = [
  'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css',
  'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js',
  'https://cdn.jsdelivr.net/npm/exifr@7.1.3/dist/full.umd.js',
];

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    await (await caches.open(APP)).addAll(FICHIERS_APP);
    const c = await caches.open(LIBS);
    await Promise.all(LIBS_URLS.map(u => c.add(u).catch(() => {}))); // une bibliothèque injoignable ne bloque pas l'installation
    self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CARTE && !k.endsWith(VERSION_CACHE)) await caches.delete(k);
    await self.clients.claim();
  })());
});

const estTuile = u => /tile\.openstreetmap\.org|arcgisonline\.com|services\.data\.shom\.fr|openseamap\.org/.test(u.hostname);
const estLib = u => /cdn\.jsdelivr\.net|tfhub\.dev|kaggle\.com|storage\.googleapis\.com|kaggleusercontent\.com/.test(u.hostname);
const estMeteo = u => /open-meteo\.com/.test(u.hostname);

async function reseauDabord(req) {
  const c = await caches.open(APP);
  try {
    const r = await fetch(req, {cache: 'no-store'});
    if (r.ok) c.put(req, r.clone());
    return r;
  } catch (e) {
    return (await c.match(req, {ignoreSearch: true})) || (await c.match('index.html')) || Response.error();
  }
}
async function cacheDabord(req, nom) {
  const c = await caches.open(nom);
  const ok = await c.match(req);
  if (ok) return ok;
  try {
    const r = await fetch(req);
    if (r.ok || r.type === 'opaque') {
      await c.put(req, r.clone());
      if (nom === TUILES && Math.random() < 0.02) nettoyer(c);
    }
    return r;
  } catch (e) { return Response.error(); }
}
async function nettoyer(c) { // garde les tuiles les plus récentes
  const k = await c.keys();
  for (let i = 0; i < k.length - MAX_TUILES; i++) await c.delete(k[i]);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (estMeteo(u)) return;                                  // météo : réseau seulement
  if (u.origin === self.location.origin && u.pathname.includes('/carte/') && u.pathname.endsWith('.png')) return e.respondWith(cacheDabord(req, CARTE));
  if (u.origin === self.location.origin) return e.respondWith(reseauDabord(req));
  if (estTuile(u)) return e.respondWith(cacheDabord(req, TUILES));
  if (estLib(u)) return e.respondWith(cacheDabord(req, LIBS));
});
