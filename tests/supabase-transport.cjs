const assert=require('node:assert/strict');
const {createSupabaseTransport}=require('../dist/supabase-transport.js');
const core=require('../dist/practice-core.js');
const sync=require('../dist/sync-core.js');

// Client de démonstration en mémoire, sans réseau.
function fakeClient() {
  const tables={prayer_records:[],fasting_records:[],user_settings:[]};
  function from(table) {
    let mode='read',payload,filters=[],start=0,end=499,orders=[];
    const q={
      select(){return q;},
      eq(column,value){filters.push([column,value]);return q;},
      order(column){orders.push(column);return q;},
      range(a,b){start=a;end=b;return q;},
      insert(value){mode='insert';payload=value;return q;},
      update(value){mode='update';payload=value;return q;},
      then(resolve,reject){
        try {
          const rows=tables[table], matches=rows.filter(r=>filters.every(([k,v])=>r[k]===v));
          let data;
          if(mode==='insert') {
            const row={...payload,revision:1,deleted_at:null};rows.push(row);data=[row];
          } else if(mode==='update') {
            data=matches.map(r=>Object.assign(r,payload,{revision:r.revision+1}));
          } else {
            data=matches.slice().sort((a,b)=>{
              for(const k of orders) {const c=String(a[k]).localeCompare(String(b[k]));if(c)return c;}
              return 0;
            }).slice(start,end+1);
          }
          return Promise.resolve({data:structuredClone(data),error:null}).then(resolve,reject);
        } catch(e) {return Promise.reject(e).then(resolve,reject);}
      }
    };
    return q;
  }
  return {tables,schema(){return {from};}};
}
async function main() {
  const client=fakeClient(), userId='11111111-1111-4111-8111-111111111111';
  const phone=createSupabaseTransport(client,{userId}), pc=createSupabaseTransport(client,{userId});
  const key='prayer:2026-12-25/fajr';
  await phone.pull();
  let result=await phone.push({changes:[{key,sequence:1,base:null,value:'owed'}]});
  assert.equal(result.accepted.length,1);
  let read=await pc.pull();
  assert.equal(read.changes.find(x=>x.key===key).value,'owed');
  await pc.push({changes:[{key,sequence:2,base:'owed',value:'repaid'}]});
  read=await phone.pull();
  assert.equal(read.changes.find(x=>x.key===key).value,'repaid');
  result=await phone.push({changes:[{key,sequence:3,base:'owed',value:'done'}]});
  assert.equal(result.conflicts[0].value,'repaid');
  await phone.push({changes:[{key,sequence:4,base:'repaid',value:null}]});
  assert.equal((await pc.pull()).changes.find(x=>x.key===key).value,null);
  const settings={school:'hanafi',lat:48.8566,lon:2.3522,zone:'Europe/Paris',
    params:{...core.presets.hanafi},hijriOffset:0,hijriCalendar:'umalqura'};
  const value={settings,reminders:false};
  await phone.push({changes:[{key:'settings:preferences',sequence:5,base:null,value}]});
  const prefs=(await pc.pull()).changes.find(x=>x.key==='settings:preferences').value;
  assert(sync.equal(prefs,value));
  console.log('OK : adaptateur Supabase simulé, aller-retour, conflit, suppression et réglages.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
