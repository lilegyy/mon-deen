// API simulée pour la démonstration. Aucune requête d’écriture distante.
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DEEN_DEMO_API = api;
})(globalThis, function() {
  const key = 'mon-deen-demo-sync-v1';
  const prayers = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const statuses = ['done', 'owed', 'repaid', 'exempt'];
  const json = (body, status = 200) => new Response(JSON.stringify(body), {
    status, headers: { 'Content-Type': 'application/json' }
  });
  function createDemoApi({ storage, endpoint, initialRecords }) {
    const read = () => {
      const saved = storage.getItem(key);
      return saved ? JSON.parse(saved) : initialRecords.map(row => ({ ...row }));
    };
    async function request(input, options) {
      const req = new Request(input, options);
      if (new URL(req.url).href !== endpoint) return json({ error: 'Route inconnue' }, 404);
      if (req.method === 'GET') return json(read());
      if (req.method !== 'POST') return json({ error: 'Méthode inconnue' }, 405);
      let row;
      try { row = await req.json(); } catch { return json({ error: 'JSON invalide' }, 400); }
      if (!row || !/^\d{4}-\d{2}-\d{2}$/.test(row.date) ||
          !prayers.includes(row.prayer) || !statuses.includes(row.status)) {
        return json({ error: 'Prière fictive invalide' }, 400);
      }
      const rows = read();
      const index = rows.findIndex(item => item.date === row.date && item.prayer === row.prayer);
      const next = {
        date: row.date, prayer: row.prayer, status: row.status,
        revision: index < 0 ? 1 : rows[index].revision + 1
      };
      if (index < 0) rows.push(next); else rows[index] = next;
      storage.setItem(key, JSON.stringify(rows));
      return json(next, index < 0 ? 201 : 200);
    }
    return { request, reset() { storage.removeItem(key); } };
  }
  return { createDemoApi };
});
