// Worship Hub — cache só para uso offline; página e catálogo sempre buscam a versão nova primeiro
const CACHE = "worship-hub-v2";
const SHELL = ["./", "index.html", "manifest.json", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  // Catálogo e mídia: sempre rede (catálogo muda; mídia usa range requests)
  if (url.pathname.endsWith("catalogo.json") || /\.(mp3|wav|ogg|m4a|mp4|webm|mov)$/i.test(url.pathname)) return;
  // Página/app: rede primeiro (atualizações aparecem na hora), cache só como reserva offline
  e.respondWith(
    fetch(e.request)
      .then(resp => {
        const copia = resp.clone();
        caches.open(CACHE).then(c => c.put(e.request, copia));
        return resp;
      })
      .catch(() => caches.match(e.request))
  );
});
