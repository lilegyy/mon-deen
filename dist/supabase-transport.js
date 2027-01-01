// Adaptateur de données à examiner avant intégration.
// Le client et l’identifiant sont fournis par l’application. Aucun client n’est créé ici.
(function(root, factory) {
  const api=factory();
  if(typeof module==='object' && module.exports) module.exports=api;
  else root.DEEN_SUPABASE_TRANSPORT=api;
})(globalThis,function() {
  'use strict';
  const equal=(a,b)=>{
    const normalize=v=>v && typeof v==='object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,normalize(v[k])])) : v;
    return JSON.stringify(normalize(a ?? null))===JSON.stringify(normalize(b ?? null));
  };
  function settingsToRow(value) {
    const s=value.settings,p=s.params;
    return {
      school:s.school,latitude:s.lat,longitude:s.lon,time_zone:s.zone,
      fajr_angle:p.fajr,fasting_angle:p.fast,isha_angle:p.isha,isha_end_angle:p.nightEnd,
      asr_shadow:p.shadow,dhuhr_offset:p.noon,maghrib_offset:p.sunset,
      isha_preferred_fraction:p.preferred,hijri_calendar:s.hijriCalendar || 'umalqura',
      hijri_offset:s.hijriOffset,reminders_enabled:value.reminders===true
    };
  }
  function rowToSettings(r) {
    return {settings:{
      school:r.school,lat:Number(r.latitude),lon:Number(r.longitude),zone:r.time_zone,
      params:{fajr:Number(r.fajr_angle),fast:Number(r.fasting_angle),isha:Number(r.isha_angle),
        nightEnd:Number(r.isha_end_angle),shadow:Number(r.asr_shadow),noon:Number(r.dhuhr_offset),
        sunset:Number(r.maghrib_offset),preferred:Number(r.isha_preferred_fraction)},
      hijriCalendar:r.hijri_calendar,hijriOffset:Number(r.hijri_offset)
    },reminders:r.reminders_enabled===true};
  }
  function descriptor(key) {
    if(key==='settings:preferences') return {
      table:'user_settings', filters:{}, order:['user_id'],
      encode:settingsToRow, decode:rowToSettings
    };
    const [kind,id]=key.split(':');
    if(kind==='fast' && /^\d{4}-\d{2}-\d{2}$/.test(id)) return {
      table:'fasting_records',filters:{fast_date:id},order:['fast_date'],
      encode:status=>({status}),decode:r=>r.status
    };
    if(kind==='prayer') {
      const [date,prayer,...rest]=(id || '').split('/');
      if(!rest.length && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
          ['fajr','dhuhr','asr','maghrib','isha'].includes(prayer)) return {
        table:'prayer_records',filters:{prayer_date:date,prayer_name:prayer},
        order:['prayer_date','prayer_name'],encode:status=>({status}),decode:r=>r.status
      };
    }
    throw Error('Modification inconnue.');
  }
  function rowKey(table,row) {
    if(table==='prayer_records') return 'prayer:'+row.prayer_date+'/'+row.prayer_name;
    if(table==='fasting_records') return 'fast:'+row.fast_date;
    return 'settings:preferences';
  }
  function createSupabaseTransport(client,{userId}) {
    if(!client || typeof userId!=='string' || !userId) throw Error('Client ou profil manquant.');
    const db=client.schema('mon_deen');
    let rows=null;
    const unwrap=result=>{if(result.error) throw Error(result.error.message || 'Échange impossible.');return result.data;};
    async function pull() {
      const next=new Map(), changes=[];
      for(const table of ['prayer_records','fasting_records','user_settings']) {
        const order=table==='prayer_records'?['prayer_date','prayer_name']:
          table==='fasting_records'?['fast_date']:['user_id'];
        for(let offset=0;;offset+=500) {
          let query=db.from(table).select('*').eq('user_id',userId);
          for(const column of order) query=query.order(column);
          const page=unwrap(await query.range(offset,offset+499)) || [];
          for(const row of page) {
            const key=rowKey(table,row), d=descriptor(key);
            const value=row.deleted_at?null:d.decode(row);
            next.set(key,{row,value});
            changes.push({key,value});
          }
          if(page.length<500) break;
        }
      }
      rows=next;
      // Cette version relit les lignes. Les suppressions sont représentées par deleted_at.
      return {changes,cursor:null};
    }
    async function push({changes}) {
      if(!rows) throw Error('Une lecture doit précéder les écritures.');
      const accepted=[],conflicts=[];
      for(const change of changes) {
        const d=descriptor(change.key), existing=rows.get(change.key);
        const remote=existing?.value ?? null;
        if(equal(remote,change.value)) {
          accepted.push({key:change.key,sequence:change.sequence});continue;
        }
        if(!equal(remote,change.base)) {
          conflicts.push({key:change.key,value:remote});continue;
        }
        if(change.value===null && d.table==='user_settings') throw Error('Les préférences ne peuvent pas être supprimées.');
        const payload=change.value===null
          ? {deleted_at:new Date().toISOString()}
          : {...d.encode(change.value),...(d.table==='user_settings'?{}:{deleted_at:null})};
        let query;
        if(existing) {
          query=db.from(d.table).update(payload).eq('user_id',userId);
          for(const [column,value] of Object.entries(d.filters)) query=query.eq(column,value);
          query=query.eq('revision',existing.row.revision).select();
        } else {
          query=db.from(d.table).insert({user_id:userId,...d.filters,...payload}).select();
        }
        const result=unwrap(await query);
        if(!result?.length) throw Error('Modification concurrente. Une nouvelle lecture est nécessaire.');
        const row=result[0];
        rows.set(change.key,{row,value:change.value});
        accepted.push({key:change.key,sequence:change.sequence});
      }
      return {accepted,conflicts};
    }
    return {pull,push};
  }
  return {createSupabaseTransport,settingsToRow,rowToSettings};
});
