/* Карточка анонса премьеры. */
(()=>{
  const script=document.currentScript;
  script.insertAdjacentHTML('beforebegin', `<section id="news" class="home-premiere-section" aria-label="Анонс новой песни">
  <article class="premiere-banner home-premiere">
    <img class="premiere-cover" src="img/e9f858e6-d85e-4b1c-a06a-dab8897f6c3e_1120_1120.jpeg" alt="Обложка сингла Окаянная" width="1120" height="1120">
    <div class="premiere-copy">
      <div class="premiere-flag">СКОРО ПРЕМЬЕРА</div>
      <h2>Окаянная</h2>
      <p>Скоро поделюсь с вами новой песней! 🍓</p>
    </div>
    <div class="premiere-links">
      <a class="premiere-action" href="https://band.link/dcUeW?utm_source=site&utm_medium=card" target="_blank" rel="noopener noreferrer" aria-label="Сохранить заранее (откроется в новой вкладке)">Сохранить заранее <span aria-hidden="true">↗</span></a>
      <a class="premiere-details" href="release.html">О премьере <span aria-hidden="true">→</span></a>
      <small class="premiere-hint">Пресейв: песня сама появится в вашей музыке в день выхода</small>
    </div>
  </article>
</section>`);
})();
