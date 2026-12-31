/* Solar estimates and calendar helpers. Angles are positive degrees below the horizon. */
(function(root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DEEN_SOLAR = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  'use strict';
  const DAY = 86400000, RAD = Math.PI / 180;
  const sin = x => Math.sin(x * RAD), cos = x => Math.cos(x * RAD);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const dateKey = (date, zone) => {
    const parts = new Intl.DateTimeFormat('en-CA', {timeZone:zone, year:'numeric', month:'2-digit', day:'2-digit'}).formatToParts(date);
    const get = type => parts.find(p => p.type === type).value;
    return get('year') + '-' + get('month') + '-' + get('day');
  };
  const validDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s+'T12:00:00Z')) && new Date(s+'T12:00:00Z').toISOString().slice(0,10) === s;
  const addDays = (s, n) => new Date(Date.parse(s+'T12:00:00Z') + n*DAY).toISOString().slice(0,10);
  function solar(ms, lat, lon) {
    const jd = ms / DAY + 2440587.5, t = (jd - 2451545) / 36525;
    const L = (280.46646 + t*(36000.76983 + t*0.0003032)) % 360;
    const M = 357.52911 + t*(35999.05029 - 0.0001537*t);
    const e = 0.016708634 - t*(0.000042037 + 0.0000001267*t);
    const C = sin(M)*(1.914602-t*(0.004817+0.000014*t)) + sin(2*M)*(0.019993-0.000101*t) + sin(3*M)*0.000289;
    const omega = 125.04 - 1934.136*t;
    const lambda = L+C-0.00569-0.00478*sin(omega);
    const ob = 23 + (26 + (21.448-t*(46.815+t*(0.00059-t*0.001813)))/60)/60 + 0.00256*cos(omega);
    const dec = Math.asin(sin(ob)*sin(lambda))/RAD;
    const y = Math.tan(ob*RAD/2)**2;
    const eq = 4/RAD*(y*sin(2*L)-2*e*sin(M)+4*e*y*sin(M)*cos(2*L)-0.5*y*y*sin(4*L)-1.25*e*e*sin(2*M));
    const utcMinutes = ((ms % DAY)+DAY)%DAY/60000;
    const h = (utcMinutes + eq + 4*lon)/4 - 180;
    const alt = Math.asin(clamp(sin(lat)*sin(dec)+cos(lat)*cos(dec)*cos(h),-1,1))/RAD;
    return {dec, eq, alt};
  }
  function noonFor(key, lat, lon, zone) {
    let ms = Date.parse(key+'T12:00:00Z') - lon*240000;
    for (let i=0;i<4;i++) ms = Date.parse(key+'T12:00:00Z') - lon*240000 - solar(ms,lat,lon).eq*60000;
    const delta = Math.round((Date.parse(dateKey(new Date(ms),zone)+'T12:00:00Z') - Date.parse(key+'T12:00:00Z'))/DAY);
    return ms-delta*DAY;
  }
  function crossing(noon, lat, lon, altitude, direction) {
    let previous = noon, prevAlt = solar(previous,lat,lon).alt-altitude;
    for (let i=1;i<=64;i++) {
      const current = noon + direction*i*15*60000;
      const value = solar(current,lat,lon).alt-altitude;
      if (value <= 0 && prevAlt > 0) {
        let above=previous, below=current;
        for(let j=0;j<24;j++) {
          const mid=(above+below)/2;
          if(solar(mid,lat,lon).alt>altitude) above=mid; else below=mid;
        }
        return Math.round((above+below)/2);
      }
      previous=current; prevAlt=value;
    }
    return null;
  }
  const presets = {
    hanafi:{fajr:15, fast:18, isha:18, nightEnd:15, shadow:2, noon:1, sunset:0, preferred:0.5},
    maliki:{fajr:18, fast:18, isha:15, nightEnd:18, shadow:1, noon:1, sunset:0, preferred:1/3},
    shafii:{fajr:18, fast:18, isha:15, nightEnd:18, shadow:1, noon:1, sunset:0, preferred:1/3},
    hanbali:{fajr:18, fast:18, isha:15, nightEnd:18, shadow:1, noon:1, sunset:0, preferred:0.5}
  };
  function dayTimes(key, settings) {
    const {lat,lon,zone} = settings, p=settings.params;
    const noon=noonFor(key,lat,lon,zone);
    const event=(alt,dir)=>crossing(noon,lat,lon,alt,dir);
    const dec=solar(noon,lat,lon).dec;
    const asrAlt=Math.atan(1/(p.shadow+Math.tan(Math.abs(lat-dec)*RAD)))/RAD;
    const result = {
      noon, fajr:event(-p.fajr,-1), fast:event(-p.fast,-1), sunrise:event(-0.833,-1),
      dhuhr:noon+p.noon*60000, asr:event(asrAlt,1), sunset:event(-0.833,1),
      isha:event(-p.isha,1), nightEnd:event(-p.nightEnd,-1), estimated:[]
    };
    // Limit twilight to an angle-based fraction of the night at high latitudes.
    // Applying the same rule to every angle preserves the order of the markers.
    const raw=(date,alt,dir)=>crossing(noonFor(date,lat,lon,zone),lat,lon,alt,dir);
    const previousSunset=result.sunrise==null?null:raw(addDays(key,-1),-0.833,1);
    const nextSunrise=result.sunset==null?null:raw(addDays(key,1),-0.833,-1);
    for (const field of ['fajr','fast','nightEnd','isha']) {
      const evening=field==='isha';
      const edge=evening ? result.sunset : result.sunrise;
      const other=evening ? nextSunrise : previousSunset;
      if(edge == null || other == null) continue;
      const duration=evening ? other-edge : edge-other;
      if(duration<=0 || duration>DAY) continue;
      const limit=Math.round(edge+(evening?1:-1)*duration*p[field]/60);
      if(result[field]==null || (evening?result[field]>limit:result[field]<limit)) {
        result[field]=limit;
        result.estimated.push(field);
      }
    }
    result.maghrib=result.sunset == null ? null : result.sunset+p.sunset*60000;
    return result;
  }
  function schedule(key, settings) {
    const t=dayTimes(key,settings), next=dayTimes(addDays(key,1),settings);
    const endFajr=next.nightEnd;
    const night=t.sunset != null && endFajr != null && endFajr>t.sunset ? endFajr-t.sunset : null;
    const third=night == null ? null : Math.round(t.sunset+night*2/3);
    const midnight=night == null ? null : Math.round(t.sunset+night/2);
    const preferredIsha=night == null ? null : Math.round(t.sunset+night*settings.params.preferred);
    const lateAsr=t.noon==null?null:crossing(t.noon,settings.lat,settings.lon,5,1);
    const doubleShadow=settings.school==='hanbali'
      ? dayTimes(key,{...settings,params:{...settings.params,shadow:2}}).asr : null;
    const prayers=[
      {id:'fajr',name:'Fajr',start:t.fajr,end:t.sunrise,preferred:t.sunrise,info:'Fin au lever du soleil.'},
      {id:'dhuhr',name:'Dhuhr',start:t.dhuhr,end:t.asr,preferred:t.asr,info:'Après le passage du soleil au méridien.'},
      {id:'asr',name:'Asr',start:t.asr,end:t.sunset,preferred:settings.school==='hanbali'?doubleShadow:lateAsr,info:'La baisse de lumière est un repère approximatif. Éviter de retarder jusqu’au coucher.'},
      {id:'maghrib',name:'Maghrib',start:t.maghrib,end:t.isha,preferred:null,info:'Privilégier le début du temps.'},
      {id:'isha',name:'Isha',start:t.isha,end:endFajr,preferred:preferredIsha,info:'La fin du temps préférable varie selon les avis.'}
    ];
    if(settings.school==='maliki') {
      prayers[1].preferred=prayers[1].end;
      prayers[1].end=t.sunset;
      prayers[1].info='Après le début de Asr, temps de nécessité selon les conditions de l’école.';
      prayers[2].info='Le temps de nécessité se termine au coucher. La limite préférable dépend du jaunissement du soleil.';
      prayers[3].preferred=t.maghrib==null?null:t.maghrib+15*60000;
      prayers[3].end=endFajr;
      prayers[3].info='Le temps préférable est bref. Les 15 minutes sont un repère indicatif. Le temps de nécessité va jusqu’à l’aube.';
      prayers[4].info='Le temps de nécessité va jusqu’à l’aube. Ne pas le viser sans excuse valable.';
    }
    return {...t,nextFajr:endFajr,third,midnight,prayers};
  }
  const hijriFormats={};
  function hijri(key, offset=0, calendar='umalqura') {
    const date=new Date(Date.parse(key+'T12:00:00Z')+offset*DAY);
    const options={timeZone:'UTC',day:'numeric',month:'numeric',year:'numeric'};
    const base=calendar==='umalqura'?'umalqura':'civil';
    if(!hijriFormats[base]) {
      let formatter=new Intl.DateTimeFormat('en-u-ca-islamic-'+base,options);
      if(!['islamic-umalqura','islamic-civil'].includes(formatter.resolvedOptions().calendar)) formatter=new Intl.DateTimeFormat('en-u-ca-islamic-civil',options);
      hijriFormats[base]=formatter;
    }
    const formatter=hijriFormats[base];
    const parts=formatter.formatToParts(date);
    const get=type=>Number(parts.find(p=>p.type===type)?.value);
    return {day:get('day'),month:get('month'),year:get('year')};
  }
  function fastTags(key, offset=0, calendar='umalqura') {
    const h=hijri(key,offset,calendar), weekday=new Date(key+'T12:00:00Z').getUTCDay();
    if((h.month===10 && h.day===1)||(h.month===12 && h.day>=10 && h.day<=13)) return ['Jeûne interdit'];
    if(h.month===9) return ['Ramadan'];
    const tags=[];
    if(h.month===12 && h.day===9) tags.push('Arafat');
    if(h.month===1 && h.day===10) tags.push('Achoura');
    if(h.month===1 && h.day===9) tags.push('Tassou‘a');
    if([13,14,15].includes(h.day)) tags.push('Jours blancs');
    if(weekday===1) tags.push('Lundi');
    if(weekday===4) tags.push('Jeudi');
    return tags;
  }
  return {DAY,dateKey,validDate,addDays,dayTimes,schedule,presets,hijri,fastTags};
});
