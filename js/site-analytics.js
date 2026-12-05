/* Clubnika custom events for Google Tag Manager. Clicks indicate intent, not completion. */
(()=>{
  if(window.NikaAnalytics)return;
  const page=location.pathname.split('/').pop()||'index.html';
  const enabled=location.protocol==='https:'&&new URLSearchParams(location.search).get('demo')!=='1';
  const names=new Set(['song_order','song_catalog_open','song_payment_click','watch_stream','leave_comment','comment_page_open','music_listen','presave','presave_interest','create_short','create_short_interest','release_banner_open','release_snippet_click','release_share','challenge_step_view','release_prerelease_click','release_fan_video_click','release_create_click','release_hashtag_click','release_ideas_view','release_community_click','release_scroll_depth']);
  function track(event,params={}){
    if(!enabled||!window.NikaCookieConsent?.allowsAnalytics()||!names.has(event))return;
    // GTM retains omitted keys, so explicitly clear parameters absent from this event.
    const data={source_page:page,platform:undefined,song_title:undefined,song_artist:undefined,placement:undefined,snippet:undefined,video_id:undefined,scroll_percent:undefined};
    for(const key of ['platform','song_title','song_artist','placement','snippet','video_id'])if(typeof params[key]==='string'&&params[key].trim())data[key]=params[key].trim().slice(0,100);
    if([25,50,75,90].includes(params.scroll_percent))data.scroll_percent=params.scroll_percent;
    window.dataLayer=window.dataLayer||[];
    window.dataLayer.push({...data,event});
  }
  window.NikaAnalytics={track};
  function platform(url){const h=url.hostname.toLowerCase();if(h.includes('youtube.com')||h==='youtu.be')return 'youtube';if(h.endsWith('twitch.tv'))return 'twitch';if(h.includes('vkvideo.ru'))return 'vk_video';if(h.endsWith('vk.ru')||h.endsWith('vk.com'))return 'vk';if(h.endsWith('tiktok.com'))return 'tiktok';if(h.endsWith('t.me'))return 'telegram';if(h.endsWith('music.yandex.ru'))return 'yandex_music';if(h.endsWith('zvuk.com'))return 'zvuk';if(h.endsWith('music.mts.ru'))return 'kion_music';if(h.endsWith('music.apple.com'))return 'apple_music';if(h.endsWith('spotify.com'))return 'spotify';if(h.endsWith('band.link'))return 'bandlink';if(h.endsWith('donationalerts.com'))return 'donationalerts';if(h.endsWith('donatepay.ru'))return 'donatepay';if(h.endsWith('destream.net'))return 'destream';return h;}
  function click(e){
    const releaseTitle=window.NikaSiteConfig?.release?.title;
    if(page==='release.html'&&e.target?.closest?.('#copy-hashtag')){if(e.type==='click')track('release_hashtag_click',{song_title:releaseTitle,placement:'fan_clips'});return;}
    const a=e.target?.closest?.('a[href]');if(!a)return;
    let url;try{url=new URL(a.href,location.href)}catch{return;}
    if(!['http:','https:'].includes(url.protocol))return;
    const p=platform(url),params={platform:p};
    if(a.matches('#order .pay')){track('song_payment_click',{...params,song_title:document.getElementById('orderTitle')?.textContent,song_artist:document.getElementById('orderArtist')?.textContent});return;}
    if(a.matches('[data-live-platform],#watch-youtube,#watch-twitch,#watch-vkLive')){const key=a.dataset.livePlatform||a.id.replace(/^watch-/,'');track('watch_stream',{platform:key==='vkLive'?'vk_video':key||p});return;}
    if(a.matches('#youtube-link,#vk-link')&&page==='support.html'){track('leave_comment',{platform:a.id==='youtube-link'?'youtube':'vk_video'});return;}
    if(page==='release.html'){
      const releaseParams={song_title:releaseTitle};
      if(a.id==='boosty-prerelease-link'){track('release_prerelease_click',{...releaseParams,platform:'boosty',placement:'hero'});return;}
      if(a.id==='release-listen-snippet'){track('release_snippet_click',{...releaseParams,platform:'youtube',snippet:'new',placement:'hero'});return;}
      if(a.id==='presave-inline-link'){track('presave',{...releaseParams,platform:'bandlink',placement:'inline'});return;}
      if(a.matches('.fan-curated-clip')){track('release_fan_video_click',{...releaseParams,platform:p,placement:'fan_clips',video_id:a.dataset.videoId});return;}
      if(a.matches('.fan-curated-cta')){track('release_create_click',{...releaseParams,placement:'fan_clips'});return;}
      if(a.closest('#fan-clips .actions')&&['telegram','vk'].includes(p)){track('release_community_click',{...releaseParams,platform:p,placement:'fan_clips'});return;}
      if(a.matches('#listen-hero')||a.closest('#platform-links')){track('music_listen',{...releaseParams,platform:p,placement:a.id==='listen-hero'?'hero':'platform_button'});return;}
    }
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
  if(page==='release.html'&&enabled){
    const releaseParams={song_title:window.NikaSiteConfig?.release?.title};
    document.addEventListener('toggle',e=>{if(e.target.matches?.('details.fan-ideas')&&e.target.open)track('release_ideas_view',{...releaseParams,placement:'fan_clips'});},true);
    const pending=new Set([25,50,75,90]);
    let frame=0;
    function measure(){
      frame=0;
      const root=document.scrollingElement||document.documentElement;
      if(root.scrollHeight<=root.clientHeight||root.scrollTop<=0)return;
      const depth=100*(root.scrollTop+root.clientHeight)/root.scrollHeight;
      for(const percent of pending)if(depth>=percent){pending.delete(percent);track('release_scroll_depth',{...releaseParams,scroll_percent:percent});}
      if(!pending.size)window.removeEventListener('scroll',onScroll);
    }
    function onScroll(){if(!frame)frame=requestAnimationFrame(measure);}
    window.addEventListener('scroll',onScroll,{passive:true});
  }
})();
