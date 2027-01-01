const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const {IDBFactory}=require('fake-indexeddb');

function device() {
  const dom=new JSDOM('',{url:'https://example.test/mon-deen/',runScripts:'outside-only'});
  const w=dom.window;
  w.indexedDB=new IDBFactory();
  for(const name of ['practice-core.js','sync-core.js','practice-store.js','sync.js'])
    w.eval(fs.readFileSync(path.join(__dirname,'../dist',name),'utf8'));
  return {dom,w,store:w.DEEN_PRACTICE_STORE};
}

async function main() {
  const a=device(), b=device(), rows=new Map(), events=[];
  let failPush=false, beforePush=null, loseReply=false;
  const transport={
    async pull({cursor}) {
      return {changes:events.slice(Number(cursor||0)),cursor:String(events.length)};
    },
    async push({changes}) {
      if(failPush) throw Error('Connexion fictive interrompue');
      const hook=beforePush;beforePush=null;
      if(hook) await hook();
      const accepted=[],conflicts=[];
      for(const change of changes) {
        const remote=rows.get(change.key) ?? null;
        const equal=a.w.DEEN_SYNC_CORE.equal;
        if(equal(remote,change.value)) {accepted.push(change);continue;}
        if(!equal(remote,change.base)) {conflicts.push({key:change.key,value:remote});continue;}
        rows.set(change.key,change.value);
        events.push({key:change.key,value:change.value});
        accepted.push(change);
      }
      if(loseReply) {loseReply=false;throw Error('Réponse fictive perdue');}
      return {accepted,conflicts};
    }
  };
  const engineA=a.w.DEEN_SYNC.createSync(a.store,transport,{environment:a.w});
  const engineB=b.w.DEEN_SYNC.createSync(b.store,transport,{environment:b.w});
  let c,engineC;
  const key='2026-12-25/fajr', pendingKey='prayer:'+key;
  try {
    await a.store.update(s=>{s.records[key]='owed';s.settings.school='maliki';});
    engineA.start();await engineA.flush();
    engineB.start();await engineB.flush();
    assert.equal((await b.store.read()).records[key],'owed');
    assert.equal((await b.store.read()).settings.school,'maliki');
    assert.equal(Object.keys((await b.store.syncState()).conflicts).length,0);
    await a.store.update(s=>{s.records[key]='repaid';});
    const old=(await a.store.syncState()).pending[pendingKey].sequence;
    await a.store.update(s=>{s.records[key]='done';});
    await a.store.syncAck([{key:pendingKey,sequence:old}]);
    assert((await a.store.syncState()).pending[pendingKey]);
    failPush=true;await engineA.flush();
    assert((await a.store.syncState()).pending[pendingKey]);
    failPush=false;await engineA.flush();await engineB.flush();
    assert.equal((await b.store.read()).records[key],'done');
    // Deux modifications concurrentes restent disponibles pour décision.
    await a.store.update(s=>{s.records[key]='repaid';});
    await b.store.update(s=>{s.records[key]='exempt';});
    await engineA.flush();await engineB.flush();
    assert.equal((await b.store.read()).records[key],'exempt');
    assert.equal((await b.store.syncState()).conflicts[pendingKey].remote,'repaid');
    await b.store.syncResolve(pendingKey,'remote');
    assert.equal((await b.store.read()).records[key],'repaid');
    assert.equal((await b.store.syncState()).pending[pendingKey],undefined);
    // Une résolution locale repart de la valeur distante observée.
    await b.store.update(s=>{s.records[key]='owed';});
    await a.store.update(s=>{s.records[key]='done';});
    await engineA.flush();await engineB.flush();
    await b.store.syncResolve(pendingKey,'local');
    assert.equal((await b.store.syncState()).pending[pendingKey].base,'done');
    await engineB.flush();await engineA.flush();
    assert.equal((await a.store.read()).records[key],'owed');
    // Une modification pendant un envoi conserve la nouvelle version.
    let enter,release;
    const entered=new Promise(resolve=>{enter=resolve;});
    const gate=new Promise(resolve=>{release=resolve;});
    beforePush=async()=>{enter();await gate;};
    await a.store.update(s=>{s.records[key]='done';});
    const flight=engineA.flush();await entered;
    await a.store.update(s=>{s.records[key]='repaid';});
    release();await flight;await engineA.flush();await engineB.flush();
    assert.equal((await b.store.read()).records[key],'repaid');
    assert.equal((await a.store.syncState()).conflicts[pendingKey],undefined);
    // Le serveur a enregistré la valeur mais la réponse n’est jamais arrivée.
    await a.store.update(s=>{s.records[key]='done';});
    loseReply=true;await engineA.flush();
    await a.store.update(s=>{s.records[key]='owed';});
    await engineA.flush();await engineB.flush();
    assert.equal((await b.store.read()).records[key],'owed');
    assert.equal((await a.store.syncState()).conflicts[pendingKey],undefined);
    // Hors ligne, aucune lecture distante n’est tentée.
    Object.defineProperty(a.w.navigator,'onLine',{configurable:true,value:false});
    const cursor=(await a.store.syncState()).cursor;
    await engineA.flush();
    assert.equal((await a.store.syncState()).cursor,cursor);
    Object.defineProperty(a.w.navigator,'onLine',{configurable:true,value:true});
    // Une réponse invalide ne doit pas avancer le curseur.
    await assert.rejects(a.store.syncReceive([{key:'prayer:date-invalide/fajr',value:'done'}],'999'));
    assert.equal((await a.store.syncState()).cursor,cursor);
    // Un premier chargement volumineux avance par lots.
    c=device();
    await c.store.update(s=>{for(const day of ['21','22','23']) s.fasts['2026-11-'+day]='done';});
    engineC=c.w.DEEN_SYNC.createSync(c.store,transport,{environment:c.w,batchSize:1});
    engineC.start();await engineC.flush();
    assert.equal(Object.keys((await c.store.syncState()).pending).length,2);
    await engineC.flush();await engineC.flush();
    assert.equal(Object.keys((await c.store.syncState()).pending).length,0);
    console.log('OK : échanges simulés, reprise après réponse perdue, modification en cours, lots et conflits.');
  } finally {
    engineA.stop();engineB.stop();engineC?.stop();a.dom.window.close();b.dom.window.close();c?.dom.window.close();
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
