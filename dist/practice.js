(function(root) {
  'use strict';
  const c=root.DEEN_SOLAR, db=root.DEEN_PRACTICE_STORE;
  const schoolNames={hanafi:'Hanafite',maliki:'Malikite',shafii:'Chaféite',hanbali:'Hanbalite'};
  const names={fajr:'Fajr',dhuhr:'Dhuhr',asr:'Asr',maghrib:'Maghrib',isha:'Isha'};
  const esc=v=>String(v??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
  const today=s=>c.dateKey(new Date(),s.settings.zone);
  const dateLabel=k=>new Intl.DateTimeFormat('fr-FR',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(k+'T12:00:00Z'));
  const monthLabel=k=>new Intl.DateTimeFormat('fr-FR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(k+'T12:00:00Z'));
  const fmt=(ms,zone)=>ms==null?'Indisponible':new Intl.DateTimeFormat('fr-FR',{hour:'2-digit',minute:'2-digit',hourCycle:'h23',timeZone:zone}).format(new Date(ms));
  const nav=route=>`<nav class="practice-tabs" aria-label="Pratique">${[['prayer','Prières'],['fasting','Jeûne'],['practiceSettings','Réglages']].map(([r,n])=>`<a href="#${r}" ${r===route?'aria-current="page"':''}>${n}</a>`).join('')}</nav>`;
  const titles={prayer:'Mes prières',fasting:'Mon jeûne',practiceSettings:'Réglages des horaires'};
  function shell(route) {
    return `<section class="page-intro practice-intro"><span class="eyebrow">MON CARNET DE PRATIQUE</span><h1>${titles[route]}</h1>${nav(route)}</section><div id="practice-root" aria-live="polite"><p>Chargement du journal…</p></div>`;
  }
  let state,route,selected,displayedTimes,yearView=false,limit=50,token=0,busy=false,queue=Promise.resolve();
  const conflictViews=new WeakMap();
  const link=(r,k)=>'#'+r+'/'+k;
  function calendar(k,kind,s,annual=false) {
    const year=k.slice(0,4), month=k.slice(0,7), first=month+'-01';
    const start=annual?year+'-01-01':first;
    const next=annual?String(Number(year)+1)+'-01-01':new Date(Date.UTC(Number(year),Number(month.slice(5))-0,1,12)).toISOString().slice(0,10);
    const prev=new Date(Date.parse(start+'T12:00:00Z')); prev.setUTCMonth(prev.getUTCMonth()-(annual?12:1));
    const previous=prev.toISOString().slice(0,10);
    const entries=[], months={};
    for(let d=start;d<next;d=c.addDays(d,1)) {
      const count=db.prayers.filter(p=>['done','repaid'].includes(s.records[d+'/'+p])).length;
      const owed=db.prayers.filter(p=>s.records[d+'/'+p]==='owed').length;
      const fast=s.fasts[d];
      const tags=kind==='fasting'?c.fastTags(d,s.settings.hijriOffset,s.settings.hijriCalendar):[];
      const level=kind==='prayer'?count:(fast==='done'?5:0);
      const entry=`<a href="${link(kind,d)}" data-p-date="${d}" class="practice-day level-${level} ${d===k?'chosen':''} ${owed&&kind==='prayer'?'has-owed':''} ${tags.includes('Jours blancs')?'white-day':''}" title="${esc(dateLabel(d))} · ${esc(kind==='prayer'?count+'/5':tags.join(' · ')||'Aucun repère particulier')}" ${d===k?'aria-current="date"':''} aria-label="${esc(dateLabel(d)+(tags.length?' · '+tags.join(' · '):''))}"><span>${Number(d.slice(8))}</span></a>`;
      entries.push(entry);
      if(annual){const m=d.slice(0,7);(months[m]??=[]).push(entry);}
    }
    const offset=annual?0:(new Date(start+'T12:00:00Z').getUTCDay()+6)%7;
    return `<section class="practice-panel" data-p-calendar><div class="practice-heading"><h2>${annual?year:monthLabel(k)}</h2><div class="practice-actions"><a class="practice-button" data-p-period="${previous}" href="${link(kind,previous)}" aria-label="Période précédente">‹</a><a class="practice-button" data-p-period="${next}" href="${link(kind,next)}" aria-label="Période suivante">›</a><button class="practice-button" data-p-action="year">${annual?'Mois':'Année'}</button></div></div>
      ${annual?`<div class="year-months">${Object.entries(months).map(([m,days])=>`<div><h3>${monthLabel(m+'-01')}</h3><div class="practice-calendar mini-calendar">${days.join('')}</div></div>`).join('')}</div>`:`<div class="practice-calendar">${['L','M','M','J','V','S','D'].map(x=>`<span class="weekday">${x}</span>`).join('')+'<span></span>'.repeat(offset)}${entries.join('')}</div>`}
      <p class="practice-muted">Vert · ${kind==='prayer'?'prières validées, de 1 à 5':'jeûne noté comme effectué'} · ${kind==='prayer'?'Point orange · rattrapage restant':'Contour doré · jours blancs'}</p></section>`;
  }
  function minuteOf(ms,k,zone) {
    if(ms==null)return null;
    const parts=new Intl.DateTimeFormat('en-GB',{timeZone:zone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(new Date(ms));
    const get=t=>Number(parts.find(p=>p.type===t).value);
    const day=c.dateKey(new Date(ms),zone);
    const delta=Math.round((Date.parse(day+'T12:00:00Z')-Date.parse(k+'T12:00:00Z'))/c.DAY);
    return delta*1440+get('hour')*60+get('minute');
  }
  function timeline(times,k,zone) {
    const now=Date.now(), minute=minuteOf(now,k,zone);
    return `<section class="practice-panel"><div class="practice-heading"><h2>Frise de la journée</h2><span class="practice-pill">Heure locale</span></div>
      <div class="time-axis"><span>00 h</span><span>06 h</span><span>12 h</span><span>18 h</span><span>24 h</span></div>
      ${times.prayers.map(p=>{
        const a=minuteOf(p.start,k,zone), b=minuteOf(p.end,k,zone);
        const left=Math.max(0,Math.min(1440,a??0)),right=Math.max(left,Math.min(1440,b??left));
        const carry=p.id==='isha'?minuteOf(times.nightEnd,k,zone):null;
        return `<div class="time-row"><span>${p.name}</span><div class="time-track">${carry!=null&&carry>0&&carry<=1440?`<i style="left:0;width:${carry/14.4}%"></i>`:''}${a!=null&&b!=null&&right>left?`<i style="left:${left/14.4}%;width:${(right-left)/14.4}%"></i>`:''}${minute>=0&&minute<1440?`<b class="time-now" style="left:${minute/14.4}%"></b>`:''}</div></div>`;
      }).join('')}
      <p class="practice-muted">Les bandes indiquent les fenêtres calculées. Isha peut se poursuivre le lendemain.</p></section>`;
  }
  function prayerView(s,k,t) {
    const zone=s.settings.zone, now=Date.now();
    const debts=Object.entries(s.records).filter(([,v])=>v==='owed').sort(([a],[b])=>a.localeCompare(b));
    const cards=t.prayers.map(p=>{
      const key=k+'/'+p.id, status=s.records[key]||'pending';
      const checked=['done','repaid'].includes(status);
      const phase=p.start==null||p.end==null?'Horaire incomplet':now<p.start?'À venir':now>=p.end?'Temps écoulé':'Temps en cours';
      const endText=p.end==null?'Indisponible':fmt(p.end,zone)+(c.dateKey(new Date(p.end),zone)>k?' · lendemain':'');
      const necessity=['maliki','hanbali'].includes(s.settings.school)&&p.preferred!=null&&p.end!=null&&p.preferred<p.end;
       return `<article class="prayer-card"><details data-prayer-detail="${p.id}"><summary><span class="prayer-name">${p.name}</span><span class="practice-pill" data-p-phase="${p.id}">${phase}</span><span class="prayer-start">${fmt(p.start,zone)}</span></summary>
       <div class="prayer-details"><dl><div><dt>Début du temps</dt><dd>${fmt(p.start,zone)}</dd></div><div><dt>Fin préférable / ordinaire</dt><dd>${p.preferred==null?'Début conseillé':fmt(p.preferred,zone)}</dd></div><div><dt>${necessity?'Fin du temps de nécessité':'Fin du temps légiféré calculé'}</dt><dd>${endText}</dd></div></dl><p>${p.info}</p><p>Termine aussi le tachahoud et la prière avant la limite applicable.</p></div></details>
       <div class="prayer-controls"><label><input type="checkbox" data-p-check="${p.id}" ${checked?'checked':''}> Accomplie</label>
       <select aria-label="Statut de ${p.name}" data-p-status="${p.id}"><option value="pending" ${status==='pending'?'selected':''} ${['owed','repaid'].includes(status)||phase==='Temps écoulé'?'disabled':''}>À suivre</option><option value="done" ${status==='done'?'selected':''}>Accomplie</option><option value="owed" ${status==='owed'?'selected':''}>À rattraper</option><option value="repaid" ${status==='repaid'?'selected':''}>Rattrapée</option><option value="exempt" ${status==='exempt'?'selected':''}>Exemptée</option></select></div></article>`;
    }).join('');
    return `${calendar(k,'prayer',s,yearView)}<div class="practice-heading"><div><span class="eyebrow">${schoolNames[s.settings.school]} · ${esc(zone)}</span><h2>${dateLabel(k)}</h2><span class="practice-muted">Position ${s.settings.lat.toFixed(2)}°, ${s.settings.lon.toFixed(2)}°</span></div><a class="practice-button" href="#practiceSettings">Modifier les réglages</a></div>
      <div class="practice-cards">${cards}</div>
      <p class="practice-muted">Ouvre une prière pour voir ses limites. Le dernier tiers de la nuit commence à <b>${fmt(t.third,zone)}</b> et le milieu à <b>${fmt(t.midnight,zone)}</b>. Ces repères vont du coucher au Fajr suivant. Les heures après minuit sont celles du lendemain.</p>
      ${k===today(s)&&now<t.nightEnd?`<p><a class="practice-button" href="${link('prayer',c.addDays(k,-1))}">Voir Isha de la veille</a></p>`:''}
      ${t.estimated.length?' <p class="practice-warning">Certains crépuscules sont estimés par fraction de nuit. Vérifie le calendrier de ta mosquée.</p>':''}
      ${timeline(t,k,zone)}
      <section class="practice-panel"><div class="practice-heading"><h2>Rattrapages</h2><span class="practice-pill">${debts.length} restant(s)</span></div>
      <p class="practice-muted">Depuis ta première ouverture du suivi, les prières non cochées dont le temps est terminé sont ajoutées ici. Vérifie les jours concernés et indique les exemptions si nécessaire. Une prière rattrapée reste marquée à sa date d’origine.</p>
      ${debts.length?debts.slice(0,limit).map(([key])=>{const [d,p]=key.split('/');return `<div class="debt-row"><a href="${link('prayer',d)}">${names[p]} · ${dateLabel(d)}</a><button class="practice-button" data-p-repay="${key}">Marquer rattrapée</button></div>`;}).join(''):'<p>Aucun rattrapage enregistré.</p>'}
      ${debts.length>limit?'<button class="practice-button" data-p-action="more">Afficher la suite</button>':''}
      <p class="practice-warning">Garde une copie hors du navigateur pour protéger ton journal si les données du site sont effacées. <a href="#progress">Exporter une sauvegarde</a></p></section>`;
  }
  function fastingView(s,k,t) {
    const z=s.settings.zone, offset=s.settings.hijriOffset, base=s.settings.hijriCalendar, tags=c.fastTags(k,offset,base), h=c.hijri(k,offset,base);
    const upcoming=[];
    for(let i=0;i<30;i++) {const d=c.addDays(today(s),i), tag=c.fastTags(d,offset,base); if(tag.length) upcoming.push([d,tag.join(' · ')]);}
    const status=s.fasts[k]||'';
    return `${calendar(k,'fasting',s,yearView)}<div class="practice-heading"><div><span class="eyebrow">${h.day}/${h.month}/${h.year} · Calendrier hégirien estimé</span><h2>${dateLabel(k)}</h2></div><a class="practice-button" href="#practiceSettings">Réglages</a></div>
      <div class="fast-times"><div><span>Arrêt prudent du repas</span><strong>${fmt(t.fast,z)}</strong><small>Repère à ${s.settings.params.fast}° avant l’aube</small></div><div><span>Rupture du jeûne</span><strong>${fmt(t.sunset,z)}</strong><small>Coucher du soleil</small></div></div>
      ${t.estimated.includes('fast')?' <p class="practice-warning">Aube estimée en fraction de nuit. Vérifie l’heure locale auprès de ta mosquée.</p>':''}
      <p class="practice-muted">Le jeûne commence à l’aube véritable. Le repère prudent peut être antérieur. Les dates hégiriennes varient selon l’observation locale.</p>
      <section class="practice-panel"><h2>Suivi du jour</h2><p>${tags.length?tags.join(' · '):'Aucun jour particulier indiqué.'}</p>
      <label>État <select data-p-fast><option value="" ${!status?'selected':''}>Non renseigné</option><option value="planned" ${status==='planned'?'selected':''}>Prévu</option><option value="done" ${status==='done'?'selected':''}>Effectué</option><option value="notDone" ${status==='notDone'?'selected':''}>Non effectué</option></select></label></section>
      <section class="practice-panel"><h2>Repères des 30 prochains jours</h2><p class="practice-muted">Les jeûnes surérogatoires sont facultatifs. Des dispenses existent. Les jours interdits sont signalés.</p>
      <button class="practice-button" data-p-action="reminders">${s.reminders?'Désactiver les notifications':'Activer les notifications quand Mon Deen est ouvert'}</button>
      ${upcoming.map(([d,tag])=>`<div class="debt-row"><a href="${link('fasting',d)}">${dateLabel(d)}</a><span>${esc(tag)}</span></div>`).join('')}
      <p class="practice-muted">Arafat concerne le jeûne recommandé hors pèlerinage. Sources <a href="https://sunnah.com/muslim:1162d">Muslim 1162</a> et <a href="https://sunnah.com/muslim:1138a">Muslim 1138</a>.</p></section>`;
  }
  function settingsView(s) {
    const p=s.settings.params, v=s.settings;
    const field=(key,label,min,max,step=1)=>`<label>${label}<input name="${key}" type="number" min="${min}" max="${max}" step="${step}" required value="${p[key]}"></label>`;
    return `<form class="practice-panel practice-form" id="practice-form"><h2>Lieu et école</h2>
      <label>École juridique<select name="school">${db.schools.map(x=>`<option value="${x}" ${v.school===x?'selected':''}>${schoolNames[x]}</option>`).join('')}</select></label>
      <p class="practice-muted">Changer d’école applique son préréglage. Tu peux ensuite modifier chaque valeur.</p>
      <div class="form-grid"><label>Latitude<input name="lat" type="number" min="-90" max="90" step="any" required value="${v.lat}"></label>
      <label>Longitude<input name="lon" type="number" min="-180" max="180" step="any" required value="${v.lon}"></label></div>
      <label>Fuseau horaire IANA<input name="zone" required value="${esc(v.zone)}" placeholder="Europe/Paris"></label>
      <button type="button" class="practice-button" data-p-action="locate">Utiliser ma position</button>
      <h2>Angles et limites</h2><div class="form-grid">
      ${field('fajr','Début de Fajr (°)',1,30,0.1)}${field('fast','Arrêt prudent du repas (°)',1,30,0.1)}
      ${field('isha','Début de Isha (°)',1,30,0.1)}${field('nightEnd','Aube pour la fin de Isha (°)',1,30,0.1)}
      <label>Asr, longueur d’ombre supplémentaire<select name="shadow"><option value="1" ${p.shadow===1?'selected':''}>1 fois</option><option value="2" ${p.shadow===2?'selected':''}>2 fois</option></select></label>
      ${field('noon','Délai après midi solaire (min)',0,30)}${field('sunset','Délai de Maghrib après coucher (min)',0,30)}
      <label>Fin préférable indicative de Isha<select name="preferred">${[[1/3,'Premier tiers'],[0.5,'Milieu'],[2/3,'Deuxième tiers']].map(([n,l])=>`<option value="${n}" ${p.preferred===n?'selected':''}>${l}</option>`).join('')}</select></label>
      <label>Calendrier hégirien<select name="hijriCalendar"><option value="umalqura" ${v.hijriCalendar!=='civil'?'selected':''}>Oumm al-Qura</option><option value="civil" ${v.hijriCalendar==='civil'?'selected':''}>Islamique civil</option></select></label>
      <label>Correction du calendrier hégirien<select name="hijriOffset">${[-2,-1,0,1,2].map(n=>`<option value="${n}" ${v.hijriOffset===n?'selected':''}>${n} jour(s)</option>`).join('')}</select></label></div>
      <p class="practice-muted">Oumm al-Qura est la référence par défaut. Ajuste la correction selon les annonces de ta communauté. Une correction de +1 avance la date hégirienne affichée d’un jour.</p>
      <p class="practice-warning">Les angles sont des approximations astronomiques. À haute latitude, le crépuscule est limité à une fraction de nuit égale à l’angle / 60 si nécessaire. Si le soleil ne se lève ou ne se couche pas, aucun horaire n’est inventé.</p>
      <button class="practice-button primary" type="submit">Enregistrer les réglages</button><p id="practice-message" role="status"></p></form>
      <section class="practice-panel"><h2>Conservation du journal</h2><p>Le suivi est enregistré dans la base durable du navigateur. Il peut être effacé si les données du site sont supprimées. Garde une copie exportée dans un endroit sûr.</p>
      <button class="practice-button" data-p-action="persist">Demander la conservation durable</button> <a class="practice-button" href="#progress">Sauvegarder / restaurer</a></section>
      <section class="practice-panel" id="sync-review-panel" hidden aria-live="polite"></section>
      <section class="practice-panel"><h2>Repères et sources</h2><p>Les préréglages sont des conventions de calcul modifiables. Les écoles décrivent des phénomènes du ciel et des limites qui peuvent varier selon les avis. Les temps de nécessité et les exceptions demandent un avis qualifié.</p>
      <p><a href="https://seekersguidance.org/answers/hanafi-fiqh/what-are-the-times-for-each-prayer-that-a-prayer-is-valid-in/">Temps hanafites</a> · <a href="https://seekersguidance.org/answers/prayer-shafii-fiqh/when-does-the-time-for-isha-end/">Isha chaféite</a> · <a href="https://seekersguidance.org/answers/maliki-fiqh/what-are-the-valid-excuses-to-delay-the-prayer-until-the-necessary-time-in-the-maliki-school/">Temps de nécessité malikites</a> · <a href="https://www.wifaqululama.co.uk/salahtimes/">Calcul du crépuscule</a></p></section>`;
  }
  function draw() {
    const el=document.querySelector('#practice-root'); if(!el||!state)return;
    if(route==='practiceSettings') {el.innerHTML=settingsView(state);showConflicts();return;}
    const opened=[...el.querySelectorAll('details[open][data-prayer-detail]')].map(x=>x.dataset.prayerDetail);
    const t=c.schedule(selected,state.settings);displayedTimes=t;
    el.innerHTML=(route==='prayer'?prayerView:fastingView)(state,selected,t);
    for(const id of opened) {const detail=el.querySelector('[data-prayer-detail="'+id+'"]');if(detail)detail.open=true;}
  }
  async function showConflicts() {
    const panel=document.querySelector('#sync-review-panel');if(!panel)return;
    try {
      const meta=await db.syncState();if(!panel.isConnected)return;
      const entries=Object.entries(meta.conflicts);
      if(!entries.length){panel.hidden=true;return;}
      conflictViews.set(panel,meta);
      const label=value=>value==null?'Absent / supprimé':typeof value==='object'?JSON.stringify(value,null,2):String(value);
      panel.innerHTML=`<h2>Modifications à départager</h2><p>Deux versions diffèrent. Choisis celle à conserver pour chaque élément.</p>`+
        entries.map(([key,conflict])=>`<div class="debt-row"><div><strong>${esc(key)}</strong><p>Sur cet appareil</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(label(meta.pending[key]?.value))}</pre><p>Version distante</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(label(conflict.remote))}</pre></div><div class="practice-actions"><button class="practice-button" data-sync-choice="local" data-sync-key="${esc(key)}">Garder ici</button><button class="practice-button" data-sync-choice="remote" data-sync-key="${esc(key)}">Garder la distante</button></div></div>`).join('');
      panel.hidden=false;
    } catch {if(panel.isConnected){panel.hidden=false;panel.textContent='Impossible de lire les modifications à départager.';}}
  }
  async function mount(r,k) {
    const id=++token; route=r;yearView=false;limit=50;
    try {
      const s=r==='prayer'?await db.update(x=>db.roll(x)):await db.read();
      if(id!==token||!document.querySelector('#practice-root'))return;
      state=s;selected=c.validDate(k||'')?k:today(s);draw();
    } catch(e) {const el=document.querySelector('#practice-root');if(el)el.innerHTML='<p class="practice-warning">Le stockage durable est indisponible. Le suivi est suspendu pour éviter de perdre tes données. Vérifie les réglages de stockage du navigateur puis recharge la page.</p>';}
  }
  function update(fn) {
    const task=queue.then(async()=>{
      busy=true;
      try {state=await db.update(x=>{if(x.since)db.roll(x);fn(x);});draw();return true;}
      catch(e){const el=document.querySelector('#practice-root');if(el)el.insertAdjacentHTML('afterbegin','<p class="practice-warning">Enregistrement impossible. Les modifications n’ont pas été confirmées.</p>');return false;}
      finally{busy=false;}
    });
    queue=task.then(()=>{},()=>{});
    return task;
  }
  function setStatus(s,p,status,date) {
    const key=date+'/'+p;
    if(status==='pending' && ['owed','repaid'].includes(s.records[key])) return;
    if(status==='pending')delete s.records[key]; else s.records[key]=status;
  }
  document.addEventListener('change',e=>{
    const el=e.target;
    if(!el.closest('#practice-root'))return;
    if(el.name==='school') {
      const form=el.form,p=c.presets[el.value];
      for(const [key,value] of Object.entries(p))form.elements[key].value=String(value);
    }
    if(el.dataset.pCheck) {
      const p=el.dataset.pCheck,checked=el.checked,date=selected;
      update(s=>{const end=c.schedule(date,s.settings).prayers.find(x=>x.id===p).end;setStatus(s,p,checked?'done':s.records[date+'/'+p]==='repaid'||end!=null&&end<=Date.now()?'owed':'pending',date);});
    }
    if(el.dataset.pStatus) {const p=el.dataset.pStatus,v=el.value,date=selected;update(s=>setStatus(s,p,v,date));}
    if(el.matches('[data-p-fast]')) {const v=el.value,date=selected;update(s=>{if(v)s.fasts[date]=v;else delete s.fasts[date];});}
  });
  document.addEventListener('submit',async e=>{
    if(e.target.id!=='practice-form')return;
    e.preventDefault();const f=new FormData(e.target), p={};
    for(const k of Object.keys(c.presets.hanafi))p[k]=Number(f.get(k));
    const settings={school:f.get('school'),lat:Number(f.get('lat')),lon:Number(f.get('lon')),zone:String(f.get('zone')).trim(),params:p,hijriOffset:Number(f.get('hijriOffset')),hijriCalendar:f.get('hijriCalendar')};
    if(!db.settingsValid(settings)){document.querySelector('#practice-message').textContent='Vérifie les valeurs et le fuseau horaire.';return;}
    const ok=await update(s=>{s.settings=settings;});
    const msg=document.querySelector('#practice-message');if(msg&&ok)msg.textContent='Réglages enregistrés.';
  });
  document.addEventListener('click',e=>{
    const choice=e.target.closest('[data-sync-choice]');
    if(choice && choice.closest('#sync-review-panel')) {
      const panel=choice.closest('#sync-review-panel'), view=conflictViews.get(panel), key=choice.dataset.syncKey;
      if(!view?.pending[key] || !view.conflicts[key]) {showConflicts();return;}
      choice.disabled=true;
      db.syncResolve(key,choice.dataset.syncChoice,{sequence:view.pending[key].sequence,remote:view.conflicts[key].remote}).then(async()=>{
        state=await db.read();if(route==='practiceSettings') {if(key==='settings:preferences') draw();else showConflicts();}
      }).catch(()=>{choice.disabled=false;showConflicts().then(()=>{if(panel.isConnected)panel.insertAdjacentHTML('afterbegin','<p>Les versions ont pu changer. Vérifie-les avant de réessayer.</p>');});});
      return;
    }
    const dateLink=e.target.closest('a[data-p-date],a[data-p-period]');
    if(dateLink && !e.defaultPrevented && e.button===0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey) {
      e.preventDefault();
      const date=dateLink.dataset.pDate||dateLink.dataset.pPeriod;
      if(!c.validDate(date) || !state)return;
      const calendarEl=dateLink.closest('[data-p-calendar]');
      const zoom=yearView && Boolean(dateLink.dataset.pDate);
      const anchor=dateLink.dataset.pDate&&!zoom?dateLink:calendarEl;
      const before=anchor.getBoundingClientRect().top;
      selected=date;
      if(zoom)yearView=false;
      history.replaceState(history.state,'',link(route,date));
      draw();
      const calendar=document.querySelector('[data-p-calendar]');
      if(zoom) {
        calendar?.scrollIntoView({behavior:'smooth',block:'start'});
        calendar?.querySelector('[aria-current="date"]')?.focus({preventScroll:true});
      } else {
        const afterAnchor=dateLink.dataset.pDate
          ? calendar?.querySelector('[data-p-date="'+date+'"]') : calendar;
        if(afterAnchor) {
          const delta=afterAnchor.getBoundingClientRect().top-before;
          if(delta)window.scrollBy({top:delta,behavior:'instant'});
          if(dateLink.dataset.pDate)afterAnchor.focus({preventScroll:true});
        }
      }
      return;
    }
    const el=e.target.closest('[data-p-action],[data-p-repay]');if(!el||!el.closest('#practice-root'))return;
    if(el.dataset.pRepay){const key=el.dataset.pRepay;update(s=>{if(s.records[key]==='owed')s.records[key]='repaid';});return;}
    const action=el.dataset.pAction;
    if(action==='year'){yearView=!yearView;draw();}
    if(action==='more'){limit+=50;draw();}
    if(action==='persist') {
      if(!navigator.storage?.persist){el.textContent='Conservation durable non disponible';return;}
      navigator.storage.persist().then(ok=>{el.textContent=ok?'Conservation durable accordée':'Non accordée · exporte régulièrement';}).catch(()=>{el.textContent='Demande indisponible';});
    }
    if(action==='reminders') {
      if(state.reminders){update(s=>{s.reminders=false;});return;}
      if(!('Notification' in root)){el.textContent='Notifications indisponibles';return;}
      Notification.requestPermission().then(permission=>{
        if(permission==='granted')update(s=>{s.reminders=true;});
        else el.textContent='Notifications non autorisées';
      }).catch(()=>{el.textContent='Notifications indisponibles';});
    }
    if(action==='locate') {
      if(!navigator.geolocation){el.textContent='Position indisponible';return;}
      el.textContent='Recherche de la position…';
      navigator.geolocation.getCurrentPosition(pos=>{
        const form=document.querySelector('#practice-form');if(!form)return;
        form.elements.lat.value=pos.coords.latitude.toFixed(5);form.elements.lon.value=pos.coords.longitude.toFixed(5);
        el.textContent='Position ajoutée · vérifie le fuseau';
      },()=>{el.textContent='Position indisponible · saisis le lieu';},{timeout:10000});
    }
  });
  // Reconcile on return to the tab and at day/prayer boundaries while it is open.
  async function refresh() {
    if(!state || !['prayer','fasting'].includes(location.hash.slice(1).split('/')[0]) || busy) return;
    try {
      const next=await db.update(x=>{if(x.since)db.roll(x);});
      const changed=JSON.stringify(next)!==JSON.stringify(state);
      state=next;
      if(!location.hash.includes('/') && selected!==today(state)){selected=today(state);draw();return;}
      if(changed){draw();return;}
      if(route==='prayer' && displayedTimes) {
        const now=Date.now();
        for(const p of displayedTimes.prayers) {
          const el=document.querySelector('[data-p-phase="'+p.id+'"]');
          if(el)el.textContent=p.start==null||p.end==null?'Horaire incomplet':now<p.start?'À venir':now>=p.end?'Temps écoulé':'Temps en cours';
        }
        const minute=minuteOf(now,selected,state.settings.zone);
        document.querySelectorAll('.time-now').forEach(el=>{el.style.left=minute/14.4+'%';el.hidden=minute<0||minute>=1440;});
      }
    } catch { /* The next visible action will report a storage failure. */ }
  }
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)refresh();});
  root.addEventListener('deen-remote-change',refresh);
  root.addEventListener('deen-sync-review-change',()=>{if(route==='practiceSettings')showConflicts();});
  async function remind() {
    if(!root.indexedDB || !('Notification' in root) || Notification.permission!=='granted') return;
    try {
      const s=await db.read();
      if(!s.reminders) return;
      const d=today(s),tags=c.fastTags(d,s.settings.hijriOffset,s.settings.hijriCalendar);
      if(!tags.length || tags.includes('Jeûne interdit') || s.lastReminder===d) return;
      let claimed=false;
      await db.update(x=>{if(x.reminders && x.lastReminder!==d){x.lastReminder=d;claimed=true;}});
      if(!claimed)return;
      const registration=await navigator.serviceWorker?.getRegistration();
      const options={body:tags.join(' · ')+' · Consulte les repères dans Mon Deen.',tag:'mon-deen-fast'};
      if(registration)await registration.showNotification('Mon Deen · Repère de jeûne',options);
      else new Notification('Mon Deen · Repère de jeûne',options);
    } catch { /* Notification support varies by browser. */ }
  }
  remind();
  setInterval(()=>{refresh();remind();},60000);
  root.DEEN_PRACTICE={shell,mount};
})(globalThis);
