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
  let selected=facade, frame=null;
  function vkUrl(){
    try {
      const url=new URL(selected.dataset.vkUrl);
      return url.origin==='https://vkvideo.ru'&&url.pathname==='/video_ext.php'?url:null;
    }catch{return null;}
  }
  function platform(){return (selected.dataset.vkOnly==='true'||preference?.get()==='vk')&&vkUrl()?'vk':'youtube';}
  function update(){
    const vk=vkUrl(), effective=platform();
    controls.hidden=false;
    for(const button of buttons){
      button.disabled=(button.dataset.songPlatform==='vk'&&!vk)||(button.dataset.songPlatform==='youtube'&&selected.dataset.vkOnly==='true');
      button.setAttribute('aria-pressed',String(button.dataset.songPlatform===effective));
    }
    if(effective==='vk'){
      const id=vk.searchParams.get('oid')+'_'+vk.searchParams.get('id');
      const target=new URL('https://vkvideo.ru/'+(selected.dataset.videoType==='short'?'clip':'live')+id);
      if(vk.searchParams.has('t'))target.searchParams.set('t',vk.searchParams.get('t'));
      external.href=target.href;
    }else external.href=selected.href;
    external.textContent=effective==='vk'?'VK Видео ↗':'YouTube ↗';
    status.textContent=selected.dataset.label+(preference?.get()==='vk'&&!vk?' · На VK Видео пока нет записи':'');
    stopButton.hidden=!frame;
    for(const link of links.filter(a=>a.classList.contains('song-recording'))){
      const active=link.dataset.videoId===selected.dataset.videoId&&link.dataset.start===selected.dataset.start;
      link.classList.toggle('is-active',active);
      if(active)link.setAttribute('aria-current','true');else link.removeAttribute('aria-current');
    }
  }
  function stop(){
    frame?.remove();frame=null;player.classList.remove('is-playing');update();
  }
  function play(scroll=false){
    if(selected.dataset.vkOnly==='true'? !vkUrl():!/^[\w-]{11}$/.test(selected.dataset.videoId))return;
    stop();
    const short=selected.dataset.videoType==='short';
    const url=platform()==='vk'?vkUrl():new URL('https://www.youtube-nocookie.com/embed/'+selected.dataset.videoId);
    url.searchParams.set('autoplay','1');
    if(platform()==='youtube'){
      url.searchParams.set('playsinline','1');
      if(!short&&Number(selected.dataset.start)>0)url.searchParams.set('start',selected.dataset.start);
      if(!short&&Number(selected.dataset.end)>Number(selected.dataset.start))url.searchParams.set('end',selected.dataset.end);
    }else{
      url.searchParams.set('js_api','1');url.searchParams.set('muted','0');
    }
    frame=document.createElement('iframe');
    frame.title=selected.dataset.label||'Видео';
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
    event.preventDefault();selected=link;play(link!==facade);
  });
  for(const button of buttons)button.addEventListener('click',()=>{
    const wasPlaying=!!frame;
    preference?.set(button.dataset.songPlatform);
    if(wasPlaying)play();else update();
  });
  document.addEventListener('clubnika:video-platform-change',()=>{if(frame)stop();else update();});
  stopButton.addEventListener('click',stop);
  document.addEventListener('visibilitychange',()=>{if(document.hidden&&frame)stop();});
  window.addEventListener('pagehide',stop);
  update();
})();
