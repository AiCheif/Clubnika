(()=>{
 const release=window.NikaSiteConfig?.release;
 const listenLinks=window.NikaSiteConfig?.originalSongLinks||{};
 const songs=(window.NikaSiteConfig?.originalSongOrder||[]).filter(title=>title===release?.title||title in listenLinks||title==='Письмецо');
 const history={
  'Парень удалой':{date:'16 октября 2026',datetime:'2026-10-16',description:'Релиз в сотрудничестве с музыкальным агентством «ПРО ПЕСНИ» и студией ND Media.'},
  'Казачка':{date:'31 июля 2026',datetime:'2026-07-31',description:'Премьера песни, которую мы отметили отдельным праздничным музыкальным эфиром.'},
  'Неси меня река':{date:'2024',datetime:'2024',description:'Музыка Вячеслава Титова, слова Аллы Говоровой, аранжировка Сергея Бахтина.',video:'https://www.youtube.com/watch?v=d12L4DfqzY4'},
  'Вороны':{date:'2023',datetime:'2023',description:'Одна из выпущенных в 2023 году авторских композиций.',video:'https://www.youtube.com/watch?v=SL_ZyD_ojHs'}
 };
 const youtubeClips=typeof shortsCatalog!=='undefined'?shortsCatalog.items:[];
 const grid=document.getElementById('original-grid');
 const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
 const link=(label,href,cls='original-button')=>{const a=el('a',cls,label);a.href=href;return a};
 const buttons=[...document.querySelectorAll('[data-original-platform]')];
 const status=document.getElementById('original-platform-status');
 let vkPromise=null,renderToken=0;
 function render(clips,platform){
 grid.replaceChildren();
 for(const title of songs){
  const videos=clips.filter(c=>c.type==='original'&&c.song===title).sort((a,b)=>(b.views||0)-(a.views||0));
  const shortsURL='videos.html?type=original&song='+encodeURIComponent(title);
  const premiere=title===release?.title;
  const card=el('article','original-card'+(premiere?' original-premiere':''));const cover=premiere?link('','release.html','original-cover'):videos.length?link('',shortsURL,'original-cover'):el('div','original-cover','♫');
  if(title==='Письмецо')card.id='pismetso';
  if(premiere){cover.setAttribute('aria-label','О премьере песни '+title);const img=el('img');img.alt='';img.src=release.cover;cover.append(img);}
  else if(title==='Письмецо'){const img=el('img');img.alt='Обложка песни Письмецо';img.src='img/pismetso.png';img.loading='lazy';img.addEventListener('error',()=>img.remove());cover.append(img);}
  else if(videos.length){cover.setAttribute('aria-label','Смотреть сниппеты песни '+title);cover.textContent='♫';const img=el('img');img.alt='';img.src=videos[0].thumbnail||(platform==='vk'?'img/vk-clips-placeholder.svg':'https://i.ytimg.com/vi/'+videos[0].id+'/hqdefault.jpg');img.loading='lazy';img.addEventListener('error',()=>img.remove());cover.append(img);}
  const copy=el('div','original-card-copy');if(premiere)copy.append(el('span','original-premiere-badge','✦ Премьера'));copy.append(el('h3','',title));if(!videos.length&&!premiere)copy.append(el('small','','Можно заказать на эфире'));
  const info=history[title];if(info){const date=el('time','original-date',info.date);date.dateTime=info.datetime;copy.append(date,el('p','original-description',info.description));}
  const actions=el('div','original-card-actions');if(premiere){if(release.presave){const presave=link('Поддержать премьеру',release.presave,'original-button primary');presave.target='_blank';presave.rel='noopener noreferrer';presave.dataset.analyticsPresave='true';actions.append(presave);}if(videos.length)actions.append(link('▶ Сниппеты ('+videos.length+')',shortsURL));actions.append(link('О премьере','release.html'));}else{if(videos.length)actions.append(link('▶ Сниппеты ('+videos.length+')',shortsURL));actions.append(link('♫ Заказать','songs.html?filter=original&q='+encodeURIComponent(title),'original-button primary'));}
  if(listenLinks[title]){const listen=link('Слушать',listenLinks[title]);listen.target='_blank';listen.rel='noopener noreferrer';actions.append(listen);}
  if(info?.video){const video=link(platform==='vk'?'Только YouTube':'Видео',info.video);video.target='_blank';video.rel='noopener noreferrer';Object.assign(video.dataset,{videoId:new URL(info.video).searchParams.get('v'),videoPlatform:'youtube',videoType:'stream',videoTitle:title,videoPlayer:'always'});actions.append(video);}
  copy.append(actions);card.append(cover,copy);grid.append(card);
 }
 }
 async function syncPlatform(){
   const token=++renderToken;
   const platform=window.NikaVideoPreference?.get()||'youtube';
   buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.originalPlatform===platform)));
   const picker=document.getElementById('video-platform-picker');if(picker)picker.value=platform;
   if(platform==='youtube'){if(status)status.hidden=true;render(youtubeClips,platform);}
   else {
     if(status){status.hidden=false;status.textContent='Загрузка клипов VK…';}
     if(!vkPromise)vkPromise=fetch('data/vk-clips.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('VK catalog unavailable');return r.json();}).then(data=>data.items||[]).catch(error=>{vkPromise=null;throw error;});
     try{const clips=await vkPromise;if(token!==renderToken)return;render(clips,platform);if(status)status.hidden=true;}
     catch{if(token!==renderToken)return;render([],platform);if(status){status.hidden=false;status.textContent='Не удалось загрузить клипы VK.';}}
   }
   if(location.hash==='#pismetso')requestAnimationFrame(()=>document.getElementById('pismetso')?.scrollIntoView({block:'center'}));
 }
 buttons.forEach(b=>b.addEventListener('click',()=>window.NikaVideoPreference?.set(b.dataset.originalPlatform)));
 document.addEventListener('clubnika:video-platform-change',syncPlatform);
 syncPlatform();
})();
