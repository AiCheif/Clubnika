/* Clubnika custom events for Google Tag Manager. Clicks indicate intent, not completion. */
(()=>{
  if(window.NikaAnalytics)return;
  const page=location.pathname.split('/').pop()||'index.html';
  const enabled=location.protocol==='https:'&&new URLSearchParams(location.search).get('demo')!=='1';
  const names=new Set(['song_order','song_catalog_open','song_payment_click','watch_stream','leave_comment','comment_page_open','music_listen','presave','presave_interest','create_short','create_short_interest','release_banner_open','release_snippet_click','release_share','challenge_step_view']);
  function track(event,params={}){
    if(!enabled||!names.has(event))return;
    const data={source_page:page};
    for(const key of ['platform','song_title','song_artist','placement','snippet'])if(typeof params[key]==='string'&&params[key].trim())data[key]=params[key].trim().slice(0,100);
    window.dataLayer=window.dataLayer||[];
    window.dataLayer.push({...data,event});
  }
  window.NikaAnalytics={track};
  function platform(url){const h=url.hostname.toLowerCase();if(h.includes('youtube.com')||h==='youtu.be')return 'youtube';if(h.endsWith('twitch.tv'))return 'twitch';if(h.includes('vkvideo.ru'))return 'vk_video';if(h.endsWith('vk.ru')||h.endsWith('vk.com'))return 'vk';if(h.endsWith('tiktok.com'))return 'tiktok';if(h.endsWith('t.me'))return 'telegram';if(h.endsWith('music.yandex.ru'))return 'yandex_music';if(h.endsWith('zvuk.com'))return 'zvuk';if(h.endsWith('music.mts.ru'))return 'kion_music';if(h.endsWith('music.apple.com'))return 'apple_music';if(h.endsWith('spotify.com'))return 'spotify';if(h.endsWith('band.link'))return 'bandlink';if(h.endsWith('donationalerts.com'))return 'donationalerts';if(h.endsWith('donatepay.ru'))return 'donatepay';if(h.endsWith('destream.net'))return 'destream';return h;}
  function click(e){
    const a=e.target?.closest?.('a[href]');if(!a)return;
    let url;try{url=new URL(a.href,location.href)}catch{return;}
    if(!['http:','https:'].includes(url.protocol))return;
    const p=platform(url),params={platform:p};
    if(a.matches('#order .pay')){track('song_payment_click',{...params,song_title:document.getElementById('orderTitle')?.textContent,song_artist:document.getElementById('orderArtist')?.textContent});return;}
    if(a.matches('[data-live-platform],#watch-youtube,#watch-twitch,#watch-vkLive')){const key=a.dataset.livePlatform||a.id.replace(/^watch-/,'');track('watch_stream',{platform:key==='vkLive'?'vk_video':key||p});return;}
    if(a.matches('#youtube-link,#vk-link')&&page==='support.html'){track('leave_comment',{platform:a.id==='youtube-link'?'youtube':'vk_video'});return;}
    const releaseTitle=window.NikaSiteConfig?.release?.title;
    if(page==='release.html'&&a.closest('#presave-platforms')){
      const type=url.searchParams.get('type');
      const service=({yandex:'yandex_music',mts:'kion_music',vkmusic:'vk_music'})[type]||(p==='spotify'?'spotify':a.textContent.trim()==='Apple Music'?'apple_music':p);
      track('presave',{platform:service,placement:'hero',song_title:releaseTitle});return;
    }
    if(['presave-link','presave-hero'].includes(a.id)||a.dataset.analyticsPresave==='true'){
      const placement=a.closest('.premiere-banner')?'banner':a.dataset.analyticsPresave==='true'?'originals':a.id==='presave-link'?'bottom':'hero';
      track(a.dataset.analyticsReady==='true'||a.dataset.analyticsPresave==='true'?'presave':'presave_interest',{...params,placement,song_title:releaseTitle});return;
    }
    if(a.matches('.premiere-details-link')&&url.origin===location.origin&&url.pathname.endsWith('/release.html')){track('release_banner_open',{placement:'banner',song_title:releaseTitle});return;}
    if(page==='release.html'&&a.matches('[data-snippet]')){track('release_snippet_click',{...params,song_title:releaseTitle,snippet:a.dataset.snippet.endsWith('New')?'new':'first',placement:a.matches('.snippet-preview')?'preview':'platform_button'});return;}
    if(a.matches('#youtube-sound,#tiktok-sound,#vk-sound')){track(a.dataset.analyticsReady==='true'?'create_short':'create_short_interest',{platform:a.id.replace('-sound',''),song_title:releaseTitle,placement:'fan_clips'});return;}
    if(a.matches('#listen-hero,.premiere-cta')||a.closest('#listen,#platform-links')||p==='bandlink'){track('music_listen',params);return;}
    if(url.origin===location.origin){const destination=url.pathname.split('/').pop();if(destination==='support.html'&&page!=='support.html'){track('comment_page_open');return;}if(destination==='songs.html'&&page!=='songs.html'){track('song_catalog_open');return;}}
  }
  document.addEventListener('click',click,true);
  document.addEventListener('auxclick',e=>{if(e.button===1)click(e)},true);
})();
