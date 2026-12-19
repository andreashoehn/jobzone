/* JobZone push client — window.JZPush {enable, disable, status} */
(function () {
  const getKey = async () => (await fetch('/api/push-key', { cache: 'no-store' }).then(r => r.json())).publicKey;
  const u8 = s => { const b = atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
  const api = body => fetch('/api/push-subscribe', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(r => r.json());
  window.JZPush = {
    async enable(city) {
      if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return { ok: false, error: 'unsupported' };
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') return { ok: false, error: 'permission ' + perm };
      const r = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      const key = await getKey();
      let sub = await r.pushManager.getSubscription();
      const savedKey = localStorage.getItem('jz:vapid');
      if (sub && (!savedKey || savedKey !== key)) { try { await api({ action: 'unsubscribe', subscription: sub.toJSON() }); } catch (_) {} await sub.unsubscribe(); sub = null; }
      if (!sub) sub = await r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: u8(key) });
      try { localStorage.setItem('jz:vapid', key); } catch (_) {}
      return api({ action: 'subscribe', subscription: sub.toJSON(), city: city || '' });
    },
    async disable() {
      const r = await navigator.serviceWorker.getRegistration('/sw.js');
      if (!r) return { ok: true };
      const sub = await r.pushManager.getSubscription();
      if (sub) { await api({ action: 'unsubscribe', subscription: sub.toJSON() }); await sub.unsubscribe(); }
      return { ok: true };
    },
    async status() {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) return 'unsupported';
      const r = await navigator.serviceWorker.getRegistration('/sw.js');
      const sub = r && await r.pushManager.getSubscription();
      return sub ? 'on' : (typeof Notification !== 'undefined' && Notification.permission === 'granted' ? 'off' : 'idle');
    }
  };
})();
