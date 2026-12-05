/* Shared TV appearance card. */
(()=>{
 const script=document.currentScript;
 if(script.closest('.home-feature-pair')){
   script.insertAdjacentHTML('beforebegin',`<a class="site-tv-card" href="https://www.youtube.com/watch?v=OeMVMUq8QUc" target="_blank" rel="noopener noreferrer" aria-label="Смотреть выступление Ники в программе Песни от всей души на YouTube"><div class="home-card-heading"><div class="eyebrow">ТЕЛЕВИДЕНИЕ</div><h2>Песни от всей души</h2><p>Выступление в программе Андрея Малахова.</p></div><span class="site-tv-preview"><img src="img/tv-preview.png" alt="Ника Моисеева и Андрей Малахов в программе Песни от всей души" width="480" height="270" onerror="this.onerror=null;this.src='https://i.ytimg.com/vi/OeMVMUq8QUc/hqdefault.jpg'"><span class="site-tv-play" aria-hidden="true">▶</span></span><span class="outline home-card-action">Смотреть фрагмент выпуска →</span></a>`);
   return;
 }
 script.insertAdjacentHTML('beforebegin',`<a class="site-tv-card" href="https://www.youtube.com/watch?v=OeMVMUq8QUc" target="_blank" rel="noopener noreferrer" aria-label="Смотреть выступление Ники в программе Песни от всей души на YouTube"><span class="site-tv-label">ЭФИР НА ТЕЛЕВИДЕНИИ</span><span class="site-tv-preview"><img src="img/tv-preview.png" alt="Ника Моисеева и Андрей Малахов в программе Песни от всей души" width="480" height="270" onerror="this.onerror=null;this.src='https://i.ytimg.com/vi/OeMVMUq8QUc/hqdefault.jpg'"><span class="site-tv-play" aria-hidden="true">▶</span></span><span class="site-tv-copy"><strong>Песни от всей души</strong><span class="site-tv-subtitle">Выступление в программе Андрея Малахова</span></span></a>`);
})();
