import {writeFileSync} from 'node:fs';
import {join} from 'node:path';

// Retire previous shell workers without touching member documents or IndexedDB.
export function writeOfflineWorker(root) {
  writeFileSync(join(root,'offline.js'),`
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil((async () => {
  await self.clients.claim();
  await self.registration.unregister();
})()));
`);
}
