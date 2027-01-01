(function(root) {
  'use strict';
  const solar=root.DEEN_SOLAR;
  const syncCore=root.DEEN_SYNC_CORE;
  const schools=['hanafi','maliki','shafii','hanbali'];
  const prayers=['fajr','dhuhr','asr','maghrib','isha'];
  const zone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const defaults=()=>({version:1, settings:{school:'hanafi',lat:48.8566,lon:2.3522,zone:'Europe/Paris',params:{...solar.presets.hanafi},hijriOffset:0,hijriCalendar:'umalqura'},since:null,records:{},fasts:{},reminders:false,lastReminder:null});
  const validKey=k=>typeof k==='string' && solar.validDate(k);
  const validZone=z=>{try {new Intl.DateTimeFormat('fr',{timeZone:z}).format();return typeof z==='string' && !!z;}catch{return false;}};
  function settingsValid(s) {
    if(!s || !schools.includes(s.school) || !Number.isFinite(s.lat) || Math.abs(s.lat)>90 || !Number.isFinite(s.lon) || Math.abs(s.lon)>180 || !validZone(s.zone) || !s.params) return false;
    const p=s.params;
    return (s.hijriCalendar===undefined || ['umalqura','civil'].includes(s.hijriCalendar))
      && ['fajr','fast','isha','nightEnd'].every(k=>Number.isFinite(p[k]) && p[k]>=1 && p[k]<=30)
      && [1,2].includes(p.shadow) && Number.isFinite(p.noon) && p.noon>=0 && p.noon<=30
      && Number.isFinite(p.sunset) && p.sunset>=0 && p.sunset<=30
      && [1/3,0.5,2/3].includes(p.preferred) && Number.isInteger(s.hijriOffset) && Math.abs(s.hijriOffset)<=2;
  }
  function validateBackup(raw) {
    if(!raw || raw.version!==1 || !settingsValid(raw.settings) || !raw.records || !raw.fasts || (raw.since!==null && !validKey(raw.since))) throw Error('Sauvegarde des pratiques invalide.');
    const result={version:1,settings:JSON.parse(JSON.stringify(raw.settings)),since:raw.since,records:{},fasts:{},reminders:raw.reminders===true,lastReminder:validKey(raw.lastReminder)?raw.lastReminder:null};
    // Keep an existing manual correction relative to the old civil calendar.
    if(!result.settings.hijriCalendar) result.settings.hijriCalendar=result.settings.hijriOffset===0?'umalqura':'civil';
    for(const [key,value] of Object.entries(raw.records)) {
      const [date,prayer,...rest]=key.split('/');
      if(!validKey(date) || !prayers.includes(prayer) || rest.length || !['owed','done','repaid','exempt'].includes(value)) throw Error('Une prière de la sauvegarde est invalide.');
      result.records[key]=value;
    }
    for(const [date,value] of Object.entries(raw.fasts)) {
      if(!validKey(date) || !['done','notDone','planned'].includes(value)) throw Error('Un jour de jeûne est invalide.');
      result.fasts[date]=value;
    }
    return result;
  }
  let connection;
  function open() {
    if(!connection) connection=new Promise((resolve,reject)=>{
      if(!root.indexedDB) {reject(Error('Le stockage durable est indisponible dans ce navigateur.'));return;}
      const req=root.indexedDB.open('mon-deen-practice',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('journal');
      req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();connection=null;};resolve(req.result);};
      req.onerror=()=>{connection=null;reject(req.error);};
      req.onblocked=()=>{connection=null;reject(Error('Ferme les autres fenêtres de Mon Deen puis réessaie.'));};
    });
    return connection;
  }
  async function transaction(change, options={}) {
    const db=await open();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('journal',change?'readwrite':'readonly');
      const store=tx.objectStore('journal'), req=store.get('state');
      let result, meta, failure, changed=false, remoteChanged=false;
      req.onsuccess=()=>{
        try {
          result=req.result ? validateBackup(req.result) : defaults();
          meta=req.result?.sync || syncCore.empty();
          if(meta.version!==1 || !meta.pending || !meta.conflicts || !Number.isSafeInteger(meta.next))
            throw Error('File de synchronisation invalide.');
          if(!meta.sent) meta.sent={};
          if(change) {
            const before=syncCore.copy(result), sequence=meta.next;
            change(result,meta);
            result=validateBackup(result);
            if(options.track!==false) syncCore.track(before,result,meta);
            changed=meta.next!==sequence;
            remoteChanged=options.track===false && !syncCore.equal(syncCore.snapshot(before),syncCore.snapshot(result));
            store.put({...result,sync:meta},'state');
          }
        } catch(e) {failure=e;tx.abort();}
      };
      tx.oncomplete=()=>{
        if(changed && root.dispatchEvent && root.Event) root.dispatchEvent(new root.Event('deen-local-change'));
        if(remoteChanged && root.dispatchEvent && root.Event) root.dispatchEvent(new root.Event('deen-remote-change'));
        resolve(options.withSync ? {state:result,sync:meta} : result);
      };
      tx.onerror=tx.onabort=()=>reject(failure || tx.error || Error('Enregistrement impossible.'));
    });
  }
  function roll(state, now=Date.now()) {
    const today=solar.dateKey(new Date(now),state.settings.zone);
    if(!state.since) state.since=today;
    // Older days have ended. Yesterday’s Isha may still be in its time.
    for(let d=state.since; d<today; d=solar.addDays(d,1)) {
      const yesterday=d===solar.addDays(today,-1);
      const times=yesterday ? solar.schedule(d,state.settings).prayers : null;
      for(const id of prayers) {
        const key=d+'/'+id;
        const end=times?.find(p=>p.id===id)?.end;
        if(!(key in state.records) && (!yesterday || (end!=null && end<=now))) state.records[key]='owed';
      }
    }
    const times=solar.schedule(today,state.settings).prayers;
    for(const p of times) if(p.end!=null && p.end<=now && !(today+'/'+p.id in state.records)) state.records[today+'/'+p.id]='owed';
  }
  async function merge(raw) {
    const incoming=validateBackup(raw);
    return transaction(s=>{
      // Existing entries take precedence, including outstanding debts and repayments.
      s.records={...incoming.records,...s.records};
      s.fasts={...incoming.fasts,...s.fasts};
      if(!s.since) {s.since=incoming.since;s.settings=incoming.settings;}
    });
  }
  const syncState=()=>transaction(null,{withSync:true}).then(x=>x.sync);
  const syncAck=accepted=>transaction((s,m)=>syncCore.acknowledge(m,accepted),{track:false});
  const syncReceive=(changes,cursor,forceConflict=false)=>transaction((s,m)=>{
    if(!Array.isArray(changes)) throw Error('Modifications distantes invalides.');
    // Validate even conflicting values before retaining them.
    for(const change of changes) {
      if(!change || typeof change.key!=='string') throw Error('Modification invalide.');
      const [kind,...parts]=change.key.split(':'), id=parts.join(':');
      if(!((kind==='prayer' && validKey(id.split('/')[0]) && prayers.includes(id.split('/')[1]) && id.split('/').length===2)
        || (kind==='fast' && validKey(id)) || change.key==='settings:preferences'))
        throw Error('Identifiant de modification invalide.');
      const candidate=syncCore.copy(s);
      syncCore.apply(candidate,change.key,change.value);
      validateBackup(candidate);
    }
    if(forceConflict) {
      for(const change of changes) if(m.pending[change.key] &&
          (change.sequence===undefined || m.pending[change.key].sequence===change.sequence))
        m.conflicts[change.key]={key:change.key,remote:syncCore.copy(change.value)};
    } else syncCore.receive(s,m,changes);
    if(cursor!==undefined) {
      if(cursor!==null && typeof cursor!=='string') throw Error('Curseur invalide.');
      m.cursor=cursor;
    }
  },{track:false}).then(state=>{
    if(root.dispatchEvent && root.Event) root.dispatchEvent(new root.Event('deen-sync-review-change'));
    return state;
  });
  const syncResolve=(key,choice,expected)=>transaction((s,m)=>{
    if(expected && (m.pending[key]?.sequence!==expected.sequence || !syncCore.equal(m.conflicts[key]?.remote,expected.remote)))
      throw Error('Les versions ont changé.');
    syncCore.resolve(s,m,key,choice);
  },{track:false});
  const syncBootstrap=()=>transaction((s,m)=>syncCore.bootstrap(s,m,defaults()),{track:false});
  const syncBegin=changes=>transaction((s,m)=>syncCore.begin(m,changes),{track:false});
  root.DEEN_PRACTICE_STORE={defaults,settingsValid,validateBackup,read:()=>transaction(),update:transaction,roll,merge,schools,prayers,
    syncState,syncAck,syncReceive,syncResolve,syncBootstrap,syncBegin};
})(globalThis);
