(() => {
  const player=document.getElementById('song-player');
  if(!player)return;
  const facade=player.querySelector('.song-video-facade');
  const external=document.getElementById('song-external-link');
  const status=document.getElementById('song-now-playing');
  const stopButton=document.getElementById('song-stop');
  const controls=document.getElementById('song-platforms');
  const buttons=[...controls.querySelectorAll('button')];
  const links=[...document.querySelectorAll('a[data-song-play]')];
  const preference=window.NikaVideoPreference;
  const primary=links.find(link=>link.classList.contains('primary'));
  const initialAction=primary?.textContent;
  const preview=facade.querySelector('img');
  const initialPreview=preview?.getAttribute('src');
  const originalHref=new Map(links.map(link=>[link,link.href]));
  let selected=facade, frame=null, requested=preference?.get()==='vk'?'vk':'youtube';
  function vkUrl(link){
    try {
      const url=new URL(link.dataset.vkUrl);
      return url.origin==='https://vkvideo.ru'&&url.pathname==='/video_ext.php'?url:null;
    }catch{return null;}
  }
  const supports=(link,platform)=>platform==='vk'?!!vkUrl(link):link.dataset.vkOnly!=='true'&&/^[\w-]{11}$/.test(link.dataset.videoId);
  const available=platform=>links.some(link=>supports(link,platform));
  function resolve(){
    const effective=available(requested)?requested:requested==='vk'?'youtube':'vk';
    const candidates=links.filter(link=>supports(link,effective));
    const exact=candidates.find(link=>selected.dataset.vkOnly==='true'&&effective==='youtube'&&vkUrl(link)?.href===vkUrl(selected)?.href);
    const link=supports(selected,effective)?selected:exact||candidates.find(link=>link.dataset.videoType===selected.dataset.videoType)||candidates[0];
    return {link,effective,alternative:link!==selected&&link!==exact};
  }
  function update(){
    const {link,effective,alternative}=resolve();
    if(!link)return;
    const vk=vkUrl(link);
    controls.hidden=false;
    for(const button of buttons){
      button.disabled=!available(button.dataset.songPlatform);
      button.setAttribute('aria-pressed',String(button.dataset.songPlatform===effective));
    }
    if(effective==='vk'){
      const id=vk.searchParams.get('oid')+'_'+vk.searchParams.get('id');
      const target=new URL('https://vkvideo.ru/'+(link.dataset.videoType==='short'?'clip':'live')+id);
      if(vk.searchParams.has('t'))target.searchParams.set('t',vk.searchParams.get('t'));
      external.href=target.href;
    }else external.href=originalHref.get(link);
    external.textContent=effective==='vk'?'VK Видео ↗':'YouTube ↗';
    status.textContent=link.dataset.label+(alternative?' · Другая запись этой песни':'' )+(effective!==requested?` · На ${requested==='vk'?'VK Видео':'YouTube'} пока нет доступного видео`:'');
    const short=link.dataset.videoType==='short';
    if(!frame){
      player.classList.toggle('song-video-short',short);
      player.classList.toggle('song-video-stream',!short);
      const src=(effective==='vk'?link.dataset.vkPreview:null)||link.dataset.preview||initialPreview;
      if(preview&&src&&preview.getAttribute('src')!==src)preview.setAttribute('src',src);
    }
    facade.href=external.href;
    if(primary){primary.href=external.href;primary.textContent=link===facade?initialAction:short?'▶ Послушать фрагмент':'▶ Смотреть исполнение';}
    stopButton.hidden=!frame;
    for(const item of links.filter(a=>a.classList.contains('song-recording')||a.dataset.clipPlatform)){
      const active=item.dataset.videoId===link.dataset.videoId&&item.dataset.start===link.dataset.start&&(!item.dataset.clipPlatform||item.dataset.clipPlatform===effective);
      item.classList.toggle('is-active',active);
      if(active)item.setAttribute('aria-current','true');else item.removeAttribute('aria-current');
    }
  }
  function stop(){
    frame?.remove();frame=null;player.classList.remove('is-playing');update();
  }
  function play(scroll=false){
    const {link,effective}=resolve();
    if(!link)return;
    stop();
    const short=link.dataset.videoType==='short';
    const url=effective==='vk'?vkUrl(link):new URL('https://www.youtube-nocookie.com/embed/'+link.dataset.videoId);
    url.searchParams.set('autoplay','1');
    if(effective==='youtube'){
      url.searchParams.set('playsinline','1');
      if(!short&&Number(link.dataset.start)>0)url.searchParams.set('start',link.dataset.start);
      if(!short&&Number(link.dataset.end)>Number(link.dataset.start))url.searchParams.set('end',link.dataset.end);
    }else{
      url.searchParams.set('js_api','1');url.searchParams.set('muted','0');
    }
    frame=document.createElement('iframe');
    frame.title=link.dataset.label||'Видео';
    frame.allow='autoplay; encrypted-media; fullscreen; picture-in-picture';
    frame.allowFullscreen=true;
    frame.referrerPolicy='strict-origin-when-cross-origin';
    frame.src=url.href;
    player.classList.toggle('song-video-short',short);
    player.classList.toggle('song-video-stream',!short);
    player.append(frame);player.classList.add('is-playing');update();
    if(scroll)player.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }
  for(const link of links)link.addEventListener('click',event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey||event.altKey||event.button!==0)return;
    event.preventDefault();
    if(link!==facade&&link!==primary){selected=link;requested=link.dataset.clipPlatform||(supports(link,requested)?requested:supports(link,'youtube')?'youtube':'vk');}
    play(link!==facade&&link!==primary);
  });
  for(const button of buttons)button.addEventListener('click',()=>{
    const wasPlaying=!!frame;
    requested=button.dataset.songPlatform;
    preference?.set(requested);
    if(wasPlaying)play();else update();
  });
  document.addEventListener('clubnika:video-platform-change',()=>{requested=preference?.get()==='vk'?'vk':'youtube';if(frame)stop();else update();});
  stopButton.addEventListener('click',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&frame)stop();});
  window.addEventListener('pagehide',stop);
  update();
})();
