// sw.js — o caderno abre sem internet. Com internet, vale sempre a versão do site; a cópia só entra quando a rede falha ou demora.
const CACHE = "languagehub-1";
const SLOW = 4000;
const SHELL = ["/", "/widget.html", "/privacidade.html", "/manifest.webmanifest", "/css/styles.css",
  "/css/fontes/nunito.woff2", "/css/fontes/patrick-hand.woff2", "/css/fontes/patrick-hand-sc.woff2",
  "/js/theme.js", "/js/langs.js", "/js/store.js", "/js/srs.js", "/js/xp.js", "/js/search.js", "/js/ui.js", "/js/cloud.js", "/js/exam-core.js", "/js/exam.js",
  "/js/widget-script.js", "/js/widgets.js", "/js/ajustes.js", "/js/conta.js", "/js/app.js", "/js/resumo.js", "/js/widget-panel.js",
  "/data/palavras.js", "/data/content.json", "/data/es.json", "/data/de.json", "/data/exams/en.json", "/data/exams/es.json", "/data/exams/de.json",
  "/data/media/icone-180.png", "/data/media/icone-512.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("languagehub-") && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

// guarda sem o "?v=" para não acumular versões antigas
const keyOf = url => url.origin + url.pathname;
async function fromNetwork(req, url) {
  const res = await fetch(req);
  if (res.status === 200 && !res.redirected) { const c = await caches.open(CACHE); await c.put(keyOf(url), res.clone()).catch(() => {}); }
  return res;
}
async function pageOrFile(req, url) {
  const saved = async () => await caches.match(keyOf(url)) || (req.mode === "navigate" ? caches.match("/") : undefined);
  const net = fromNetwork(req, url);
  let timer;
  const slow = new Promise(r => { timer = setTimeout(async () => { const s = await saved(); if (s) r(s); }, SLOW); });
  try { return await Promise.race([net, slow]); }
  catch (e) { return await saved() || Response.error(); }
  finally { clearTimeout(timer); net.catch(() => {}); }
}
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  // conta e ranking nunca saem de cópia; vídeo e app de Android são grandes demais para guardar
  if (e.request.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/") || /\.(mp4|apk)$/.test(url.pathname) || e.request.headers.has("range")) return;
  if (url.pathname.endsWith(".mp3")) e.respondWith(caches.match(keyOf(url)).then(r => r || fromNetwork(e.request, url)));
  else e.respondWith(pageOrFile(e.request, url));
});
