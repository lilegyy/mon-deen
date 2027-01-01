(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const endpoint = new URL('./demo-api/prayers', location.href).href;
  const log = [];
  let api;
  function showError(error) {
    el('demo-error').textContent = 'Démonstration indisponible : ' + error.message;
  }
  async function send(method, body) {
    const response = await api.request(endpoint, {
      method,
      ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {})
    });
    const data = await response.json();
    log.unshift(method + ' /demo-api/prayers → ' + response.status + ' (simulation)');
    el('request-log').textContent = log.slice(0, 20).join('\n');
    if (!response.ok) throw Error(data.error);
    return data;
  }
  async function readPc() {
    el('pc-result').textContent = JSON.stringify(await send('GET'), null, 2);
  }
  async function writePhone(status) {
    const row = await send('POST', { date: '2026-12-25', prayer: 'fajr', status });
    el('phone-result').textContent = JSON.stringify(row, null, 2);
  }
  async function start() {
    const response = await fetch('./demo-records.json');
    if (!response.ok) throw Error('Chargement du fichier de départ impossible.');
    api = DEEN_DEMO_API.createDemoApi({
      storage: localStorage, endpoint, initialRecords: await response.json()
    });
    el('send-owed').addEventListener('click', () => writePhone('owed').catch(showError));
    el('send-repaid').addEventListener('click', () => writePhone('repaid').catch(showError));
    el('read-pc').addEventListener('click', () => readPc().catch(showError));
    el('reset-demo').addEventListener('click', () => {
      try {
        api.reset(); log.length = 0;
        el('phone-result').textContent = 'Aucun envoi effectué.';
        el('demo-error').textContent = '';
        readPc().catch(showError);
      } catch (error) { showError(error); }
    });
    await readPc();
  }
  start().catch(showError);
})();
