/* Карточка анонса премьеры. */
(()=>{
  const script=document.currentScript;
  const config=window.NikaSiteConfig;
  const release=config?.release;
  if(!release)return;
  script.insertAdjacentHTML('beforebegin', `<section id="news" class="home-premiere-section" aria-label="Анонс новой песни">
  <a class="premiere-banner home-premiere" href="release.html">
    <img class="premiere-cover" alt="" width="1120" height="1120">
    <div class="premiere-copy">
      <div class="premiere-status"><div class="premiere-flag">СКОРО ПРЕМЬЕРА</div><time class="premiere-date" hidden></time></div>
      <div class="premiere-subtitle">моей новой песни</div>
      <h2></h2>
      <span class="premiere-mobile-cta"></span>
    </div>
    <span class="premiere-desktop-cta"><span></span><span class="premiere-arrow" aria-hidden="true">→</span></span>
  </a>
</section>`);
  const card=script.previousElementSibling.querySelector('a');
  const image=card.querySelector('img');
  image.src=release.cover;
  if(release.cover)card.style.setProperty('--premiere-cover',`url(${JSON.stringify(new URL(release.cover,location.href).href)})`);
  image.alt='Обложка сингла «'+release.title+'»';
  card.querySelector('h2').textContent=release.title;
  const date=card.querySelector('.premiere-date');
  const releaseDate=Date.parse(release.date);
  if(Number.isFinite(releaseDate)){
    date.dateTime=release.date;
    date.textContent=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'long',timeZone:'Europe/Moscow'}).format(releaseDate);
  }
  function update(){
    const out=config.isReleaseOut();
    const label=out?'Слушать песню':release.presave?'Сохранить заранее':'Подробнее';
    card.dataset.releaseState=out?'out':'upcoming';
    date.hidden=out||!Number.isFinite(releaseDate);
    card.querySelector('.premiere-flag').textContent=out?'ПРЕМЬЕРА СОСТОЯЛАСЬ':'СКОРО ПРЕМЬЕРА';
    card.querySelector('.premiere-subtitle').textContent=out?'моя новая песня':'моей новой песни';
    card.querySelector('.premiere-mobile-cta').textContent=label+' →';
    card.querySelector('.premiere-desktop-cta > span').textContent=label;
  }
  update();setInterval(update,30000);
})();
