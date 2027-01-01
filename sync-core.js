// Réconciliation locale des pratiques. Le transport est fourni séparément.
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DEEN_SYNC_CORE = api;
})(globalThis, function() {
  'use strict';
  const copy = value => value == null ? null : JSON.parse(JSON.stringify(value));
  const normalize = value => {
    if(Array.isArray(value)) return value.map(normalize);
    if(value && typeof value==='object') return Object.fromEntries(
      Object.keys(value).sort().map(key=>[key,normalize(value[key])])
    );
    return value ?? null;
  };
  const equal = (a,b) => JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
  const empty = () => ({
    version:1, device:globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),
    next:1, pending:{}, conflicts:{}, sent:{}, cursor:null, bootstrapped:false
  });
  function snapshot(state) {
    const values = {};
    for (const [id,value] of Object.entries(state.records)) values['prayer:'+id] = value;
    for (const [id,value] of Object.entries(state.fasts)) values['fast:'+id] = value;
    values['settings:preferences'] = { settings:copy(state.settings), reminders:state.reminders };
    return values;
  }
  function track(before, after, meta) {
    const a=snapshot(before), b=snapshot(after);
    for(const key of new Set([...Object.keys(a),...Object.keys(b)])) {
      if(equal(a[key],b[key])) continue;
      const previous=meta.pending[key];
      meta.pending[key]={key,sequence:meta.next++,value:copy(b[key]),
        base:previous?previous.base:meta.bootstrapped?copy(a[key]):null,baseSequence:previous?.baseSequence || 0};
    }
  }
  function apply(state,key,value) {
    const split=key.indexOf(':'), kind=key.slice(0,split), id=key.slice(split+1);
    if(split<0) throw Error('Identifiant de modification invalide.');
    if(kind==='prayer') {
      if(value===null) delete state.records[id]; else state.records[id]=copy(value);
    } else if(kind==='fast') {
      if(value===null) delete state.fasts[id]; else state.fasts[id]=copy(value);
    } else if(key==='settings:preferences' && value && value.settings) {
      state.settings=copy(value.settings);state.reminders=value.reminders===true;
    } else throw Error('Type de modification inconnu.');
  }
  function acknowledge(meta, accepted) {
    for(const item of accepted || []) {
      const pending=meta.pending[item.key], attempt=meta.sent[item.key]?.[item.sequence];
      if(!attempt) continue;
      if(pending && pending.sequence===item.sequence) {
        delete meta.pending[item.key];delete meta.conflicts[item.key];
      } else if(pending && pending.sequence>item.sequence && item.sequence>(pending.baseSequence || 0)) {
        pending.base=copy(attempt.value);
        pending.baseSequence=item.sequence;
        if(equal(meta.conflicts[item.key]?.remote,attempt.value)) delete meta.conflicts[item.key];
      }
      for(const sequence of Object.keys(meta.sent[item.key] || {}))
        if(Number(sequence)<=item.sequence) delete meta.sent[item.key][sequence];
      if(!Object.keys(meta.sent[item.key] || {}).length) delete meta.sent[item.key];
    }
  }
  function begin(meta,changes) {
    for(const change of changes) {
      if(!meta.pending[change.key] || meta.pending[change.key].sequence!==change.sequence) continue;
      const attempts=meta.sent[change.key] ||= {};
      attempts[change.sequence]={value:copy(change.value)};
    }
  }
  function bootstrap(state,meta,defaultState) {
    if(meta.bootstrapped) return;
    for(const [key,value] of Object.entries(snapshot(state))) {
      // Un appareil neuf laisse les préférences distantes s’appliquer.
      if(key==='settings:preferences' && defaultState && equal(value,snapshot(defaultState)[key])) continue;
      if(!meta.pending[key]) meta.pending[key]={key,sequence:meta.next++,value:copy(value),base:null,baseSequence:0};
    }
    meta.bootstrapped=true;
  }
  function receive(state, meta, changes) {
    for(const change of changes) {
      // Une réponse perdue peut avoir laissé une écriture déjà appliquée.
      // Retrouver son contenu permet de reprendre les modifications suivantes.
      const attempts=meta.sent[change.key] || {};
      const matching=Object.entries(attempts)
        .filter(([,attempt])=>equal(attempt.value,change.value))
        .map(([sequence])=>Number(sequence)).sort((a,b)=>b-a)[0];
      if(matching) acknowledge(meta,[{key:change.key,sequence:matching}]);
      const pending=meta.pending[change.key];
      if(pending) {
        if(!equal(pending.value,change.value) && !equal(pending.base,change.value)) {
          meta.conflicts[change.key]={key:change.key,remote:copy(change.value)};
        } else delete meta.conflicts[change.key];
      } else apply(state,change.key,change.value);
    }
  }
  function resolve(state,meta,key,choice) {
    const conflict=meta.conflicts[key];
    if(!conflict || !['local','remote'].includes(choice)) throw Error('Conflit inconnu.');
    delete meta.sent[key];
    if(choice==='remote') {apply(state,key,conflict.remote);delete meta.pending[key];}
    else if(meta.pending[key]) {
      meta.pending[key].base=copy(conflict.remote);
      meta.pending[key].sequence=meta.next++;
      meta.pending[key].baseSequence=meta.pending[key].sequence;
    }
    delete meta.conflicts[key];
  }
  return {empty,copy,equal,snapshot,track,apply,bootstrap,begin,acknowledge,receive,resolve};
});
