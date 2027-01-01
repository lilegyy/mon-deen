// Démonstration locale entre deux navigateurs. Aucune donnée du carnet n’est utilisée.
(function(root) {
  'use strict';
  let peer = null, channel = null, outgoing = '', incoming = '', received = '', sent = '';
  let message = 'Aucun appareil associé.', working = false, generation = 0;
  const get = id => document.getElementById(id);
  const encode = description => btoa(JSON.stringify({
    type: description.type, sdp: description.sdp
  }));
  function decode(value) {
    if (value.length > 100000) throw Error('Code trop long.');
    const data = JSON.parse(atob(value.trim()));
    if (!['offer', 'answer'].includes(data.type) || typeof data.sdp !== 'string')
      throw Error('Code de démonstration invalide.');
    return data;
  }
  function paint() {
    if (!get('peer-status')) return;
    get('peer-status').textContent = message;
    get('peer-outgoing').value = outgoing;
    get('peer-received').textContent = received || 'Aucun message reçu.';
    get('peer-sent').textContent = sent || 'Aucun message envoyé.';
    get('peer-offer').disabled = working || !!peer;
    get('peer-accept').disabled = working;
    get('peer-copy').disabled = !outgoing;
    get('peer-send-owed').disabled = channel?.readyState !== 'open';
    get('peer-send-repaid').disabled = channel?.readyState !== 'open';
  }
  function setMessage(value) { message = value; paint(); }
  function stop() {
    generation++;
    const old = peer;
    peer = null; channel = null;
    if (old) old.close();
    outgoing = incoming = received = sent = '';
    message = 'Aucun appareil associé.'; working = false;
    if (get('peer-incoming')) get('peer-incoming').value = '';
    paint();
  }
  function attachChannel(next) {
    channel = next;
    next.onopen = () => { if (channel === next) setMessage('Appareils associés. Tu peux envoyer une prière fictive.'); };
    next.onclose = () => { if (channel === next) setMessage('Échange terminé. Réinitialise pour recommencer.'); };
    next.onerror = () => { if (channel === next) setMessage('Échange interrompu. Réinitialise pour recommencer.'); };
    next.onmessage = event => {
      try {
        const row = JSON.parse(event.data);
        if (row.type !== 'demo-prayer' || !['owed', 'repaid'].includes(row.status)) return;
        received = 'Fajr · 25 décembre 2026 · ' + (row.status === 'owed' ? 'À rattraper' : 'Rattrapée');
        paint();
      } catch { setMessage('Message fictif illisible.'); }
    };
    paint();
  }
  function makePeer() {
    const current = new RTCPeerConnection({ iceServers: [] });
    peer = current;
    current.ondatachannel = event => { if (peer === current) attachChannel(event.channel); };
    current.onconnectionstatechange = () => {
      if (peer !== current) return;
      if (['failed', 'disconnected'].includes(current.connectionState))
        setMessage('Connexion interrompue. Vérifie que les appareils sont sur le même Wi-Fi, puis réinitialise.');
    };
    return current;
  }
  function gather(current) {
    if (current.iceGatheringState === 'complete') return Promise.resolve();
    return new Promise((resolve, reject) => {
      const finish = () => {
        if (current.iceGatheringState !== 'complete') return;
        clearTimeout(timer);
        current.removeEventListener('icegatheringstatechange', finish);
        resolve();
      };
      const timer = setTimeout(() => {
        current.removeEventListener('icegatheringstatechange', finish);
        reject(Error('Préparation trop longue. Réinitialise puis réessaie.'));
      }, 15000);
      current.addEventListener('icegatheringstatechange', finish);
      finish();
    });
  }
  async function publishDescription(current, id) {
    await gather(current);
    if (id !== generation || peer !== current) return;
    outgoing = encode(current.localDescription);
    setMessage('Code prêt. Copie-le et transmets-le à l’autre appareil.');
  }
  async function offer() {
    if (peer || working) return;
    const id = generation;
    working = true; setMessage('Préparation de l’invitation…');
    try {
      const current = makePeer();
      attachChannel(current.createDataChannel('mon-deen-demo'));
      await current.setLocalDescription(await current.createOffer());
      await publishDescription(current, id);
    } catch (error) {
      if (id === generation) { stop(); setMessage(error.message); }
    } finally { if (id === generation) { working = false; paint(); } }
  }
  async function accept() {
    if (working) return;
    let description;
    try { description = decode(incoming); }
    catch { setMessage('Code invalide. Copie le code entier reçu de l’autre appareil.'); return; }
    if (description.type === 'offer' && peer) {
      setMessage('Réinitialise cet appareil avant de recevoir une invitation.'); return;
    }
    if (description.type === 'answer' && peer?.signalingState !== 'have-local-offer') {
      setMessage('Crée d’abord une invitation sur cet appareil.'); return;
    }
    const id = generation;
    working = true; setMessage('Association en cours…');
    try {
      const current = peer || makePeer();
      await current.setRemoteDescription(description);
      if (description.type === 'offer') {
        await current.setLocalDescription(await current.createAnswer());
        await publishDescription(current, id);
      } else {
        outgoing = '';
        setMessage('Réponse reçue. Association en cours…');
      }
    } catch (error) {
      if (id === generation) { stop(); setMessage('Association impossible : ' + error.message); }
    } finally { if (id === generation) { working = false; paint(); } }
  }
  function send(status) {
    if (channel?.readyState !== 'open') return;
    channel.send(JSON.stringify({ type: 'demo-prayer', status }));
    sent = 'Fajr · 25 décembre 2026 · ' + (status === 'owed' ? 'À rattraper' : 'Rattrapée');
    paint();
  }
  async function copy() {
    try { await navigator.clipboard.writeText(outgoing); setMessage('Code copié. Transmets-le à l’autre appareil.'); }
    catch {
      get('peer-outgoing')?.select();
      setMessage('Code sélectionné. Copie-le puis transmets-le à l’autre appareil.');
    }
  }
  function mount() {
    const panel = get('peer-demo');
    if (!panel) return;
    panel.innerHTML = `
      <span class="eyebrow">DÉMONSTRATION ENTRE APPAREILS</span>
      <h2>Échanger une prière fictive</h2>
      <p>Associe ton téléphone et ton PC sur le même Wi-Fi. Le test utilise une liaison directe entre navigateurs, sans Supabase.</p>
      <ol>
        <li>Sur le téléphone, crée une invitation et copie son code sur le PC.</li>
        <li>Sur le PC, colle le code et génère une réponse.</li>
        <li>Copie la réponse sur le téléphone et valide-la. Envoie ensuite un statut fictif.</li>
      </ol>
      <p class="peer-status" id="peer-status" role="status"></p>
      <div class="peer-grid">
        <div><h3>Association</h3>
          <button type="button" id="peer-offer">Créer une invitation</button>
          <label for="peer-outgoing">Code à transmettre</label>
          <textarea id="peer-outgoing" rows="3" readonly placeholder="Le code apparaîtra ici"></textarea>
          <button type="button" id="peer-copy">Copier le code</button>
        </div>
        <div><h3>Code reçu</h3>
          <label for="peer-incoming">Colle le code de l’autre appareil</label>
          <textarea id="peer-incoming" rows="3" placeholder="Invitation ou réponse"></textarea>
          <button type="button" id="peer-accept">Valider le code reçu</button>
          <button type="button" id="peer-reset">Réinitialiser</button>
        </div>
      </div>
      <div class="peer-exchange"><h3>Messages fictifs</h3>
        <button type="button" id="peer-send-owed">Envoyer « à rattraper »</button>
        <button type="button" id="peer-send-repaid">Envoyer « rattrapée »</button>
        <p><strong>Envoyé</strong> <span id="peer-sent"></span></p>
        <p><strong>Reçu</strong> <span id="peer-received"></span></p>
      </div>
      <p class="peer-note">Garde cette page ouverte sur les deux appareils. Certains réseaux peuvent empêcher la liaison directe. Ce prototype ne modifie pas ton journal.</p>`;
    get('peer-incoming').value = incoming;
    get('peer-incoming').oninput = event => { incoming = event.target.value; };
    get('peer-offer').onclick = offer;
    get('peer-accept').onclick = accept;
    get('peer-copy').onclick = copy;
    get('peer-reset').onclick = stop;
    get('peer-send-owed').onclick = () => send('owed');
    get('peer-send-repaid').onclick = () => send('repaid');
    if (!root.RTCPeerConnection) {
      setMessage('Ce navigateur ne prend pas en charge la liaison directe.');
      get('peer-offer').disabled = get('peer-accept').disabled = true;
      return;
    }
    paint();
  }
  root.DEEN_PEER_DEMO = { mount, stop };
})(globalThis);
