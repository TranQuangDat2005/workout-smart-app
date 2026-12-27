import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Cache only the versioned application shell. Never cache /api or authentication responses.
export function writeOfflineWorker(root) {
  const paths = [
    'index.html',
    ...readdirSync(join(root, 'assets')).map((name) => 'assets/' + name),
  ];
  const hash = createHash('sha256');
  for (const name of paths) hash.update(readFileSync(join(root, name)));
  const cache = 'workoutsmart-shell-' + hash.digest('hex').slice(0, 20);
  writeFileSync(
    join(root, 'offline.js'),
    `
const cacheName=${JSON.stringify(cache)};
const paths=${JSON.stringify(paths.map((p) => '/' + p))};
self.addEventListener('install',event=>event.waitUntil(
  caches.open(cacheName).then(cache=>cache.addAll(paths))
));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()){
    if(key.startsWith('workoutsmart-shell-')&&key!==cacheName)await caches.delete(key);
  }
  await self.clients.claim();
})()));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==location.origin)return;
  const path=url.pathname==='/'?'/index.html':url.pathname;
  if(!paths.includes(path))return;
  event.respondWith(caches.open(cacheName).then(async cache=>(await cache.match(path))||fetch(event.request)));
});
`,
  );
}
