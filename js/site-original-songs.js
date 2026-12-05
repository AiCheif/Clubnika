/* Shared original-song section for the home and about pages. */
(()=>{
 const script=document.currentScript;
 script.insertAdjacentHTML('beforebegin',`<section class="profile-card original-studio-card" id="my-music">
  <div class="original-studio-header">
  <div class="original-studio-copy">
  <div class="eyebrow">МОЁ ТВОРЧЕСТВО <span class="eq-bars is-playing" aria-hidden="true"><span></span><span></span><span></span></span></div><h2>Авторские песни</h2>
  <p>В каждой мелодии — частичка моей души. Выберите любимую композицию и послушайте её на удобной площадке.</p>
  </div>
  </div>
  <div class="original-studio-content">
  <div id="original-chips" class="original-chips" aria-label="Авторские песни">
  </div>
  <div class="program-divider" aria-hidden="true"><span></span><b>✦</b><span></span></div>
  <div class="original-home-actions">
    <a class="outline" href="videos.html?type=original"><svg class="youtube-button-icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="4" width="22" height="16" rx="5" fill="#ff0033"/><path d="m10 8 6 4-6 4z" fill="#fff"/></svg><span>Слушать отрывки</span></a>
    <a class="outline" href="originals.html"><svg class="original-action-icon" width="25" height="25" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h13M3 10h9M3 15h6M17 17V5l4 2v3"/><ellipse cx="14.5" cy="17" rx="2.5" ry="2"/></svg><span>Весь каталог</span></a>
  </div>
  </div>
</section>`);
 const config=window.NikaSiteConfig;
 const chips=document.getElementById('original-chips');
 for(const title of config?.originalSongOrder||[]){
   const url=config.originalSongLinks?.[title];
   const premiere=title===config.release?.title;
   if(!url&&!premiere&&title!=='Письмецо')continue;
   const a=document.createElement('a');a.className='outline';a.textContent=title;
   if(premiere){a.classList.add('original-premiere-chip');a.textContent='✦ '+title;}
   a.href=premiere?'release.html':url||'originals.html#pismetso';
   if(url&&!premiere){a.target='_blank';a.rel='noopener noreferrer';}
   chips.append(a);
 }
})();
