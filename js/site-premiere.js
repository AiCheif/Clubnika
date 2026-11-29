/* Карточка анонса премьеры. */
(()=>{
  const script=document.currentScript;
  script.insertAdjacentHTML('beforebegin', `<section id="news" class="home-premiere-section" aria-label="Анонс новой песни">
  <a class="premiere-banner home-premiere" href="release.html" aria-label="Скоро премьера моей новой песни Окаянная — подробнее о премьере">
    <img class="premiere-cover" src="img/e9f858e6-d85e-4b1c-a06a-dab8897f6c3e_1120_1120.jpeg" alt="Обложка сингла Окаянная" width="1120" height="1120">
    <div class="premiere-copy">
      <div class="premiere-flag">СКОРО ПРЕМЬЕРА</div>
      <div class="premiere-subtitle">моей новой песни</div>
      <h2>Окаянная</h2>
    </div>
    <span class="premiere-arrow" aria-hidden="true">→</span>
  </a>
</section>`);
})();
