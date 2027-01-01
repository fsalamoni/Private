// Só avisos: mostra "sua vez" e convites com o jogo fechado. Não guarda páginas nem intercepta a rede.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  e.waitUntil((async () => {
    let d = {};
    try { d = e.data.json().data || {}; } catch { /* aviso sem conteúdo */ }
    const abas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (abas.some((a) => a.focused)) return; // com o jogo na frente, a própria página avisa
    await self.registration.showNotification(d.titulo || 'Maré de Saque', {
      body: d.corpo || 'Há novidade na sua mesa.', tag: d.tag, renotify: Boolean(d.tag), lang: 'pt-BR',
      icon: '/icone.svg', vibrate: [120, 60, 120], data: { url: d.url },
    });
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    // Só abre páginas do próprio jogo.
    const url = new URL(e.notification.data?.url || '/', self.location.origin);
    const destino = url.origin === self.location.origin ? url.href : self.location.origin;
    const [aba] = await self.clients.matchAll({ type: 'window' });
    if (!aba) { await self.clients.openWindow(destino); return; }
    await aba.focus();
    await aba.navigate(destino);
  })());
});
