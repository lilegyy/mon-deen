const assert = require('node:assert/strict');
const { createDemoApi } = require('../dist/demo-sync-api.js');
const initialRecords = require('../dist/demo-records.json');

async function main() {
  const data = new Map();
  const storage = {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key)
  };
  const endpoint = 'https://example.test/mon-deen/demo-api/prayers';
  const phone = createDemoApi({ storage, endpoint, initialRecords });
  const pc = createDemoApi({ storage, endpoint, initialRecords });
  const post = status => phone.request(endpoint, {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ date: '2026-12-25', prayer: 'fajr', status })
  });
  assert.equal((await (await pc.request(endpoint)).json())[0].status, 'owed');
  assert.equal((await post('repaid')).status, 200);
  const rows = await (await pc.request(endpoint)).json();
  assert.equal(rows[0].status, 'repaid');
  assert.equal(rows[0].revision, 2);
  assert.equal((await post('unknown')).status, 400);
  phone.reset();
  assert.equal((await (await pc.request(endpoint)).json())[0].status, 'owed');
  console.log('OK : échanges simulés, lecture, écriture et réinitialisation.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
