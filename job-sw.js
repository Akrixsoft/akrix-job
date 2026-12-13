/* Akrix Job — служебный файл для установки на компьютер (T-109, 13.12.2026). Ничего не кэширует: приложение всегда онлайн. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => {});
