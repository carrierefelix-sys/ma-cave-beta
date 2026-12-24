/* Service worker de Ma Cave : garde l'appli entière sur l'appareil (vins.js compris) pour qu'elle marche sans réseau.
   supports.py remplace FICHIERS par { fichier: empreinte } à chaque construction : une publication qui change un fichier
   change ce script, le navigateur le voit et télécharge seulement les fichiers changés. */
const FICHIERS = {"ma-cave.html": "6ace873c798cfacf", "vins.js": "e72dd81d1dab1ac4", "manifest.webmanifest": "7d5bc9385c9bd587", "firebase/firebase-app.js": "65292d77a2a54cee", "firebase/firebase-auth.js": "ffdd383a7e65e944", "firebase/firebase-firestore.js": "b87f4ee8a191b3b5", "icones/icone-180.png": "e7155dd5e5f8c3f3", "icones/icone-192.png": "23ae80f55e72222f", "icones/icone-512.png": "a2ec66139cffbac8", "catalogue.js": "502414855b0fa897", "odbl.js": "9a87e157998eb589", "ocr/ort.wasm.min.js": "b8a78c408c40da65", "ocr/ort-wasm-simd-threaded.mjs": "30ed0b5cd1182ede", "ocr/ort-wasm-simd-threaded.wasm": "4b884c203b0fa48d", "ocr/det.onnx": "4d97c44a20d30a81", "ocr/rec.onnx": "b20bd37c168a570f", "ocr/latin_dict.txt": "258cdee3130b215d"};
// un cache par adresse : la bêta (/ma-cave-beta/) et la version réelle (/ma-cave/) sont sur le même domaine et partagent les caches ;
// avec un seul nom, chacune effaçait les fichiers de l'autre à sa mise à jour (24/12/2026)
const CACHE = 'ma-cave ' + new URL(self.registration.scope).pathname, ANCIEN = 'ma-cave';
const cle = (f, h) => new URL(f + '?v=' + h, self.registration.scope).href;
const empreinte = async buf => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');

self.addEventListener('install', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE);
  for (const [f, h] of Object.entries(FICHIERS)) {
    if (await c.match(cle(f, h))) continue;                      // inchangé depuis la version précédente : rien à télécharger
    const vieux = await caches.match(cle(f, h));                  // déjà dans l'ancien cache commun (même empreinte) : recopié, pas retéléchargé
    if (vieux) { await c.put(cle(f, h), vieux); continue; }
    const r = await fetch(cle(f, h), { cache: 'no-store' });      // ?v= contourne le cache de l'hébergeur
    if (!r.ok) throw new Error(f + ' : ' + r.status);
    // publication en cours (fichiers envoyés un par un) : si le serveur n'a pas encore la bonne version, on garde l'ancienne et on réessaiera
    if (await empreinte(await r.clone().arrayBuffer()) !== h) throw new Error(f + ' : pas encore à jour sur le serveur');
    await c.put(cle(f, h), r);
  }
  await self.skipWaiting();
})()));

self.addEventListener('activate', e => e.waitUntil((async () => {
  const c = await caches.open(CACHE), garder = new Set(Object.entries(FICHIERS).map(([f, h]) => cle(f, h)));
  for (const req of await c.keys()) if (!garder.has(req.url)) await c.delete(req);
  const a = await caches.open(ANCIEN);   // ancien cache commun : on n'y retire que nos propres fichiers
  for (const req of await a.keys()) if (req.url.startsWith(self.registration.scope)) await a.delete(req);
  if (!(await a.keys()).length) await caches.delete(ANCIEN);
  await self.clients.claim();
})()));

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const u = new URL(e.request.url), base = new URL(self.registration.scope);
  if (u.origin !== base.origin || !u.pathname.startsWith(base.pathname)) return;   // Firebase et le reste : réseau
  let f = decodeURIComponent(u.pathname.slice(base.pathname.length));
  if (f === '' || f === 'index.html') f = 'ma-cave.html';
  if (!FICHIERS[f]) return;
  e.respondWith(caches.match(cle(f, FICHIERS[f])).then(r => r || fetch(e.request)));
});
