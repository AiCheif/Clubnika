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
      <div class="premiere-flag">СКОРО ПРЕМЬЕРА</div>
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
  image.alt='Обложка сингла «'+release.title+'»';
  card.querySelector('h2').textContent=release.title;
  function update(){
    const out=config.isReleaseOut();
    const label=out?'Слушать песню':release.presave?'Сохранить заранее':'Подробнее';
    card.dataset.releaseState=out?'out':'upcoming';
    card.querySelector('.premiere-flag').textContent=out?'ПРЕМЬЕРА СОСТОЯЛАСЬ':'СКОРО ПРЕМЬЕРА';
    card.querySelector('.premiere-subtitle').textContent=out?'моя новая песня':'моей новой песни';
    card.querySelector('.premiere-mobile-cta').textContent=label+' →';
    card.querySelector('.premiere-desktop-cta > span').textContent=label;
  }
  update();setInterval(update,30000);
})();
