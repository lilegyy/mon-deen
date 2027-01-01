// Moteur de synchronisation des pratiques. Aucun transport n’est activé par défaut.
(function(root) {
  'use strict';
  function createSync(store, transport, options={}) {
    if(!transport || typeof transport.pull!=='function' || typeof transport.push!=='function')
      throw Error('Transport de synchronisation manquant.');
    const env=options.environment || root;
    const delay=options.debounceMs ?? 1000, interval=options.pollMs ?? 30000;
    const batchSize=options.batchSize ?? 100;
    if(!Number.isSafeInteger(batchSize) || batchSize<1) throw Error('Taille de lot invalide.');
    const report=options.onStatus || (()=>{});
    let active=false, timer=null, running=null, requested=false, epoch=0, failures=0;
    const online=()=>!env.navigator || env.navigator.onLine!==false;
    function schedule(ms) {
      if(!active) return;
      clearTimeout(timer);
      timer=setTimeout(()=>{flush();},ms);
    }
    async function cycle(token) {
      const current=()=>active && token===epoch;
      if(!online()) {report('offline');return;}
      await store.syncBootstrap();
      if(!current()) return;
      let meta=await store.syncState();
      const remote=await transport.pull({device:meta.device,cursor:meta.cursor});
      if(!current()) return;
      if(!Array.isArray(remote.changes)) throw Error('Réponse de lecture invalide.');
      const latest=new Map(remote.changes.map(change=>[change.key,change]));
      await store.syncReceive([...latest.values()],remote.cursor);
      meta=await store.syncState();
      const available=Object.values(meta.pending).filter(item=>!meta.conflicts[item.key])
        .sort((a,b)=>a.sequence-b.sequence);
      const changes=available.slice(0,batchSize);
      if(changes.length) {
        // Persister les valeurs envoyées avant le transport permet une reprise
        // après une réponse perdue ou une modification pendant l’envoi.
        await store.syncBegin(changes);
        if(!current()) return;
        const staged=await store.syncState();
        const sending=changes.filter(item=>staged.sent[item.key]?.[item.sequence]);
        if(!sending.length) {requested=true;return;}
        const reply=await transport.push({device:meta.device,changes:sending});
        if(!current()) return;
        if(!Array.isArray(reply.accepted) || !Array.isArray(reply.conflicts))
          throw Error('Réponse d’écriture invalide.');
        const batch=new Map(sending.map(item=>[item.key,item]));
        const accepted=reply.accepted.filter(item=>batch.get(item.key)?.sequence===item.sequence);
        const conflicts=reply.conflicts.filter(item=>batch.has(item.key))
          .map(item=>({...item,sequence:batch.get(item.key).sequence}));
        if(conflicts.length) await store.syncReceive(conflicts,undefined,true);
        await store.syncAck(accepted);
      }
      if(current()) {
        failures=0;
        meta=await store.syncState();
        const remaining=Object.values(meta.pending).some(item=>!meta.conflicts[item.key]);
        if(remaining && available.length>batchSize) requested=true;
        report(Object.keys(meta.conflicts).length?'conflict':remaining?'pending':'idle');
      }
    }
    function flush() {
      if(!active) return Promise.resolve();
      if(running) {requested=true;return running;}
      clearTimeout(timer);
      const token=epoch;
      running=cycle(token).catch(error=>{
        if(active && token===epoch) {failures++;report('error',error);}
      }).finally(()=>{
        running=null;
        if(!active) return;
        const wait=requested?delay:failures?Math.min(60000,2000*2**Math.min(failures-1,5)):interval;
        requested=false;schedule(wait);
      });
      return running;
    }
    const local=()=>{if(running) requested=true;else schedule(delay);};
    const reconnect=()=>{if(running) requested=true;else schedule(0);};
    function start() {
      if(active) return;
      active=true;epoch++;
      env.addEventListener?.('deen-local-change',local);
      env.addEventListener?.('online',reconnect);
      schedule(0);
    }
    function stop() {
      active=false;epoch++;clearTimeout(timer);
      env.removeEventListener?.('deen-local-change',local);
      env.removeEventListener?.('online',reconnect);
    }
    return {start,stop,flush};
  }
  root.DEEN_SYNC={createSync};
})(globalThis);
