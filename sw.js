// Holt das verschlüsselte Paket, entpackt es in den Speicher des iPhones und liefert die App von dort aus, auch ohne Netz.
// Neue Fassungen lädt er im Hintergrund komplett fertig. Gewechselt wird erst beim nächsten Start, damit nie zwei Fassungen gemischt laufen.
const ORT = self.registration.scope, adresse = p => new URL(p, ORT).href;
const merk = async (k, v) => { const c = await caches.open('merk'); if (v === undefined) return (await c.match(adresse('merk/' + k)))?.text(); if (v === null) return c.delete(adresse('merk/' + k)); await c.put(adresse('merk/' + k), new Response(v)); };
const bytes = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

async function hole(k, stand) {
  const r = await fetch(adresse('paket.bin?' + stand), { cache: 'no-store' }); if (!r.ok) throw new Error('netz'); const roh = new Uint8Array(await r.arrayBuffer());
  let klar; try { klar = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: roh.subarray(0, 12) }, await crypto.subtle.importKey('raw', bytes(k), 'AES-GCM', false, ['decrypt']), roh.subarray(12)); } catch { throw new Error('falsch'); }
  const dateien = await new Response(new Blob([klar]).stream().pipeThrough(new DecompressionStream('gzip'))).json(), c = await caches.open('app-' + stand);
  await Promise.all(dateien.map(([p, typ, b]) => c.put(adresse(p), new Response(bytes(b), { headers: { 'content-type': typ } }))));
}
const neuester = async () => { const r = await fetch(adresse('stand.json'), { cache: 'no-store' }); if (!r.ok) throw new Error('netz'); return (await r.json()).stand; };
async function pruefe() {
  const k = await merk('schluessel'), stand = await neuester(); if (stand === await merk('aktiv') || stand === await merk('naechster')) return;
  await hole(k, stand); await merk('naechster', stand);
}
async function antworte(e, pfad) {
  if (e.request.mode === 'navigate') {
    const n = await merk('naechster'); if (n) { await merk('aktiv', n); await merk('naechster', null); }
    const a = await merk('aktiv'); if (a) { for (const c of await caches.keys()) if (c.startsWith('app-') && c !== 'app-' + a) await caches.delete(c); e.waitUntil(pruefe().catch(() => {})); }
  }
  const a = await merk('aktiv'), r = a && await (await caches.open('app-' + a)).match(adresse(pfad || 'index.html')); return r || fetch(e.request);
}
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('message', e => e.waitUntil((async () => {
  let a = 'ok'; try { const stand = await neuester(); await hole(e.data, stand); await merk('schluessel', e.data); await merk('aktiv', stand); await merk('naechster', null); } catch (f) { a = f.message === 'falsch' ? 'falsch' : 'netz'; }
  e.ports[0].postMessage(a);
})()));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method === 'GET' && u.href.startsWith(ORT)) e.respondWith(antworte(e, u.pathname.slice(new URL(ORT).pathname.length))); });
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => l[0] ? l[0].focus() : self.clients.openWindow(ORT))); });
