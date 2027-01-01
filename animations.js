// Petite célébration quand une pratique est validée, et retour après confirmation d’e-mail.
(function() {
  'use strict';
  function celebrate() {
    const el=document.createElement('div');
    el.className='md-burst';el.setAttribute('aria-hidden','true');el.textContent='✓';
    for(let n=0;n<10;n++) {const s=document.createElement('i');s.style.setProperty('--a',n*36+'deg');el.append(s);}
    document.body.append(el);
    setTimeout(()=>el.remove(),1200);
    navigator.vibrate?.(30);
  }
  document.addEventListener('change',e=>{
    const t=e.target;
    if(!t.closest('#practice-root')) return;
    if(t.matches('[data-p-check]') ? t.checked : ['done','repaid'].includes(t.value)) celebrate();
  },true);
  document.addEventListener('click',e=>{if(e.target.closest('[data-p-repay]')) celebrate();},true);

  const url=new URL(location.href);
  if(!url.searchParams.has('confirmation')) return;
  const failed=/error=/.test(location.hash+url.search);
  const box=document.createElement('section');
  box.className='md-confirm';box.setAttribute('role','dialog');
  box.innerHTML=failed
    ?'<div><h2>Lien expiré ou déjà utilisé</h2><p>Essaie de te connecter. Si ça ne marche pas, refais une inscription.</p><button class="practice-button primary">Continuer</button></div>'
    :'<div><h2>✅ E-mail confirmé</h2><p>Ton compte est prêt. Si tu utilises l’app depuis l’écran d’accueil, rouvre-la et connecte-toi.</p><button class="practice-button primary">Continuer</button></div>';
  box.querySelector('button').onclick=()=>{box.remove();history.replaceState(null,'',url.pathname+'#home');};
  document.body.append(box);
})();
