'use strict';

const scope = new URL(self.registration.scope);
const script = new URL('flutter_service_worker.js', scope);
const owned = scope.origin === self.location.origin &&
  script.pathname === self.location.pathname &&
  new URL('./', self.location.href).href === scope.href;

if (owned) {
  self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()));
  self.addEventListener('activate', (event) => event.waitUntil(self.registration.unregister()));
}
