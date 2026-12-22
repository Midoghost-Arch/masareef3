/* مصاريفي — service worker: فتح فوري من الكاش + تحديث في الخلفية */
const CACHE = 'masareef3-2026-12-22-80';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png', './favicon-32.png'];
const ROOT_PATHS = ['/masareef3/', '/masareef3/index.html'];

self.addEventListener('install', e => {
  /* بنجهز الكاش، ولو ملف واحد فشل مش بنفشل التثبيت كله عشان النسخة الجديدة تشتغل */
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => { }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      /* بنمسح كاشات مصاريفي بس — كاشات تطبيقات تانية على نفس الدومين مش بتاعتنا */
      .then(keys => Promise.all(keys.filter(k => k.indexOf('masareef3-') === 0 && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* نتأكد إن الرد بتاع التطبيق نفسه مش صفحة خطأ قبل ما نخزنه كواجهة — من غير ما نقرا ٥٠٠ كيلو كل فتحة */
function looksLikeApp(res) {
  if (!res || !res.ok) return Promise.resolve(false);
  const ct = res.headers.get('content-type') || '';
  if (ct.indexOf('text/html') < 0) return Promise.resolve(false);
  const len = Number(res.headers.get('content-length') || 0);
  if (len > 0) return Promise.resolve(len > 50000);
  return res.clone().text().then(t => t.indexOf('masareef.v1') > -1).catch(() => false);
}

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; /* أسعار الدهب والعملات تفضل من النت مباشرة */
  if (url.pathname.indexOf('version.json') > -1) return; /* ملف النسخة لازم ييجي من النت دايمًا */
  if (url.pathname.indexOf('/hasba/') > -1) return; /* الحاسبة تطبيق تاني — متتدخلش في كاش التطبيق */

  /* صفحات: من الكاش فورًا (فتح في أقل من ثانية) والتحديث في الخلفية للفتحة الجاية */
  if (req.mode === 'navigate') {
    const isRoot = ROOT_PATHS.indexOf(url.pathname) > -1;
    e.respondWith((async () => {
      let cached = null;
      if (isRoot) {
        try { cached = (await caches.match('./index.html')) || (await caches.match('./')); } catch (err) { cached = null; }
      }
      const netPromise = fetch(req).then(async res => {
        try {
          if (isRoot && await looksLikeApp(res)) {
            const copy = res.clone();
            caches.open(CACHE).then(c => Promise.all([c.put('./index.html', copy.clone()), c.put('./', copy)])).catch(() => { });
          }
        } catch (err) { }
        return res;
      });
      if (cached) { netPromise.catch(() => { }); return cached; }
      try { return await netPromise; } catch (err) {
        const shell = (await caches.match('./')) || (await caches.match('./index.html'));
        return shell || Response.error();
      }
    })());
    return;
  }

  /* باقي ملفات الموقع: من الكاش الأول */
  e.respondWith(
    caches.match(req).then(hit => hit || fetch(req).then(res => {
      const copy = res.clone();
      caches.open(CACHE).then(c => c.put(req, copy));
      return res;
    }))
  );
});
