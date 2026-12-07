/* Shared theme preference. Unsupported saved themes fall back to scarlet. */
(()=>{
 const themes=['scarlet','berry','emerald','sapphire','winter', 'lavender', 'honey', 'lime', 'coral', 'turquoise'];
 let theme='scarlet';
 try{
   const saved=localStorage.getItem('nika.catalog.theme');
   if(themes.includes(saved))theme=saved;
   else if(saved!==null)localStorage.setItem('nika.catalog.theme',theme);
 }catch{}
 document.documentElement.dataset.theme=theme;
 document.addEventListener('DOMContentLoaded',()=>{
   if('IntersectionObserver' in window&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
     const observer=new IntersectionObserver(entries=>{
       for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('site-entered');observer.unobserve(entry.target);}
     },{threshold:0.08});
     document.querySelectorAll('body.site-unified-panels main :is(.home-feature-pair,.about-feature-pair,.site-platform-pair,.shorts-section,#gallery,#social)').forEach(el=>{
       if(el.getBoundingClientRect().top>=window.innerHeight)observer.observe(el);
     });
   }
   const picker=document.getElementById('theme-picker');
   if(!picker)return;
   picker.value=theme;
   picker.addEventListener('change',()=>{
     if(!themes.includes(picker.value))return;
     theme=picker.value;
     document.documentElement.dataset.theme=theme;
     try{localStorage.setItem('nika.catalog.theme',theme)}catch{}
   });
 });
})();

/* Performance links use the real timestamp of the selected platform. */
(()=>{
 const key='nika.video.platform';
 const baseUrl=new URL('../',document.currentScript.src);
 let platform='youtube', links=new Map(), pending=null;
 try{if(localStorage.getItem(key)==='vk')platform='vk';}catch{}
 const get=()=>platform;
 const set=value=>{
   if(!['youtube','vk'].includes(value)||value===platform)return;
   platform=value;
   try{localStorage.setItem(key,value);}catch{}
   document.dispatchEvent(new CustomEvent('clubnika:video-platform-change',{detail:{platform}}));
 };
 const loadLinks=()=>{
   if(!pending)pending=fetch(new URL('data/vk-performance-links.json',baseUrl),{cache:'no-cache'}).then(response=>{
     if(!response.ok)throw new Error('VK links unavailable');
     return response.json();
   }).then(data=>{
     const map=new Map();
     for(const stream of data.links||[]){
       if(!/^[\w-]{11}$/.test(stream.youtubeId)||!/^-[0-9]+_[0-9]+$/.test(stream.vkId))continue;
       for(const entry of stream.performances||[]){
         if(!Number.isSafeInteger(entry.youtubeSeconds)||!Number.isSafeInteger(entry.vkSeconds)||entry.youtubeSeconds<0||entry.vkSeconds<0)continue;
         let url;try{url=new URL(entry.vkUrl);}catch{continue;}
         if(url.origin!=='https://vkvideo.ru'||url.pathname!==`/live${stream.vkId}`||!/^\d+h\d+m\d+s$/.test(url.searchParams.get('t')||''))continue;
         const [ownerId,videoId]=stream.vkId.split('_');
         const seconds=entry.vkSeconds;
         const time=`${Math.floor(seconds/3600)}h${Math.floor(seconds%3600/60)}m${seconds%60}s`;
         const playerUrl=new URL('https://vkvideo.ru/video_ext.php');
         playerUrl.search=new URLSearchParams({oid:ownerId,id:videoId,t:time.replace(/^0h/,''),autoplay:'1'});
         map.set(`${stream.youtubeId}:${entry.youtubeSeconds}`,{url:playerUrl.href,time:entry.vkTime,seconds});
       }
     }
     links=map;
     return links;
   }).catch(()=>{pending=null;return links;});
   return pending;
 };
 const findMatch=(videoId,seconds)=>links.get(`${videoId}:${seconds}`)||null;
 const find=(videoId,seconds)=>platform==='vk'?findMatch(videoId,seconds):null;
 let clipPending=null;
 const loadClipPairs=()=>{
   if(!clipPending)clipPending=fetch(new URL('data/vk-clip-links.json',baseUrl),{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('VK clip links unavailable');return r.json();}).then(data=>(data.links||[]).filter(pair=>pair.evidence==='unique-exact-title'&&/^[\w-]{11}$/.test(pair.youtubeId)&&/^-[0-9]+_[0-9]+$/.test(pair.vkId))).catch(()=>{clipPending=null;return [];});
   return clipPending;
 };
 window.NikaVideoPreference={get,set,loadLinks,find,findMatch,loadClipPairs};
 const originals=new WeakMap();
 async function applySongPage(){
   if(document.querySelector('[data-song-inline]'))return;
   const anchors=[...document.querySelectorAll('.song-recording,.song-video,.song-intro .originals-quick a')];
   if(!anchors.length)return;
   if(get()==='vk')await loadLinks();
   for(const anchor of anchors){
     if(!originals.has(anchor)){
       let url;try{url=new URL(anchor.href);}catch{continue;}
       const id=url.searchParams.get('v'),time=url.searchParams.get('t');
       if(url.hostname!=='www.youtube.com'||url.pathname!=='/watch'||!/^\d+s$/.test(time||'')||!/^[-\w]{11}$/.test(id||''))continue;
       originals.set(anchor,{href:anchor.href,id,seconds:parseInt(time,10),aria:anchor.getAttribute('aria-label'),label:anchor.getAttribute('title'),time:anchor.querySelector('small')?.textContent});
     }
     const original=originals.get(anchor);if(!original)continue;
     const vk=find(original.id,original.seconds);
     anchor.href=vk?.url||original.href;
     anchor.dataset.videoPlatform=vk?'vk':'youtube';
     anchor.dataset.videoId=original.id;
     anchor.dataset.start=String(original.seconds);
     if(original.aria)anchor.setAttribute('aria-label',vk?original.aria.replace(/YouTube/g,'VK Видео'):original.aria);
     if(vk)anchor.title='Смотреть в VK Видео';else if(original.label!==null)anchor.title=original.label;else anchor.removeAttribute('title');
     const time=anchor.querySelector('small');if(time&&original.time!=null)time.textContent=vk?.time||original.time;
   }
 }
 document.addEventListener('DOMContentLoaded',applySongPage);
 document.addEventListener('clubnika:video-platform-change',applySongPage);
})();
