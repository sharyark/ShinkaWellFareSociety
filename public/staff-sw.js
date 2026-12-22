// Never store staff responses, locations or map tiles in the service worker.
self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate' || !/^\/staff\/?$/.test(new URL(event.request.url).pathname)) return;
  event.respondWith(
    fetch(event.request).catch(
      () =>
        new Response(
          `<!doctype html>
<html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Shinka Staff</title><main style="margin:15vh auto;padding:24px;max-width:420px;font:18px system-ui;color:#064e3b">
<h1>You are offline</h1><p>Location updates and work changes need an internet connection.</p>
<a href="/staff">Reconnect to Shinka Staff</a></main></html>`,
          { headers: { 'Content-Type': 'text/html; charset=utf-8' } },
        ),
    ),
  );
});
