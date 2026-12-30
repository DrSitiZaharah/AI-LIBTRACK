/* AI-LIBTRACK — service worker: membolehkan aplikasi dibuka tanpa internet.
   Fail aplikasi: rangkaian dahulu (versi terkini), salinan simpanan jika luar talian.
   Pustaka CDN berversi & fon: simpanan dahulu. Permintaan Supabase (data, AI, e-mel) tidak pernah disimpan. */
const CACHE = 'ailibtrack-v20261231e';
const APP = [
  './', 'index.html', 'css/app.css',
  'js/config.js', 'js/util.js', 'js/db.js', 'js/awan.js', 'js/seed.js', 'js/auth.js', 'js/agents.js', 'js/ai.js',
  'js/reports.js', 'js/pages1.js', 'js/pages2.js', 'js/pages3.js', 'js/ekosistem.js', 'js/ekosistem-ai.js', 'js/penyelidikan.js', 'js/app.js',
];
const CDN = [
  'https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js',
  'https://unpkg.com/lucide@0.344.0/dist/umd/lucide.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js',
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js',
];
const HOS_CDN = /^https:\/\/(cdnjs\.cloudflare\.com|unpkg\.com|cdn\.jsdelivr\.net|fonts\.googleapis\.com|fonts\.gstatic\.com)\//;

self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await c.addAll(APP);
    await Promise.all(CDN.map(u => fetch(u, { mode: 'no-cors' }).then(r => c.put(u, r)).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE && k.startsWith('ailibtrack-')) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (/supabase\.co$/.test(url.hostname)) return; // data langsung — jangan simpan

  if (HOS_CDN.test(req.url)) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      const ada = await c.match(req, { ignoreVary: true });
      if (ada) return ada;
      const r = await fetch(req);
      if (r.ok || r.type === 'opaque') c.put(req, r.clone());
      return r;
    })());
    return;
  }

  if (url.origin === self.location.origin) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE);
      try {
        const r = await fetch(req);
        if (r.ok) c.put(url.origin + url.pathname, r.clone()).catch(() => {});
        return r;
      } catch (err) {
        const ada = await c.match(req, { ignoreSearch: true }) || (req.mode === 'navigate' ? await c.match('index.html') : null);
        if (ada) return ada;
        throw err;
      }
    })());
  }
});
