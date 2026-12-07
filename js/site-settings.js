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
 const valid=value=>value==='youtube'||value==='vk';
 try{if(localStorage.getItem(key)==='vk')platform='vk';}catch{}
 const requested=new URL(location.href).searchParams.get('p');
 if(valid(requested)){
   platform=requested;
   try{localStorage.setItem(key,platform);}catch{}
 }
 const get=()=>platform;
 const updateUrl=(value,force=false)=>{
   const url=new URL(location.href);
   if(!force&&!url.searchParams.has('p'))return;
   url.searchParams.set('p',value);
   if(url.href!==location.href)history.replaceState(history.state,'',url);
 };
 const apply=value=>{
   if(!valid(value)||value===platform)return;
   platform=value;
   document.dispatchEvent(new CustomEvent('clubnika:video-platform-change',{detail:{platform}}));
 };
 const set=value=>{
   if(!valid(value))return;
   const changed=value!==platform;
   try{localStorage.setItem(key,value);}catch{}
   updateUrl(value,true);
   apply(value);
   if(changed)notifyPlatform(value);
 };
 let toastTimer=0;
 function notifyPlatform(value){
   if(!document.body)return;
   let toast=document.getElementById('video-platform-toast');
   if(!toast){toast=document.createElement('div');toast.id='video-platform-toast';toast.className='video-platform-toast';toast.setAttribute('role','status');toast.setAttribute('aria-live','polite');document.body.append(toast);}
   toast.textContent=`Теперь видео открываются на ${value==='vk'?'VK Видео':'YouTube'}`;
   toast.classList.add('is-visible');
   clearTimeout(toastTimer);toastTimer=setTimeout(()=>toast.classList.remove('is-visible'),1800);
 }
 const catalogCounts=new Map();
 function updateCatalogCounts(){
   const panel=document.querySelector('.video-tabs [aria-selected="true"]')?.getAttribute('aria-controls');
   const counts=catalogCounts.get(panel)||{};
   for(const button of document.querySelectorAll('[data-catalog-platform]')){
     const badge=button.querySelector('.platform-catalog-count');
     if(!badge)continue;
     const count=counts[button.dataset.catalogPlatform];
     badge.textContent=Number.isSafeInteger(count)?new Intl.NumberFormat('ru-RU').format(count):'…';
   }
 }
 const setCatalogCounts=(panel,counts)=>{catalogCounts.set(panel,counts);updateCatalogCounts();};
 document.addEventListener('video-tab-change',updateCatalogCounts);
 window.addEventListener('storage',event=>{
   if(event.storageArea!==localStorage||(event.key!==key&&event.key!==null))return;
   const value=event.newValue==='vk'?'vk':'youtube';
   updateUrl(value);
   apply(value);
 });
 document.addEventListener('DOMContentLoaded',()=>{
   const groups=document.querySelectorAll('.platform-switch,.video-modal-platforms');
   for(const group of groups){
     group.setAttribute('aria-label','Смотреть на');
     const buttons=[...group.querySelectorAll('button')];
     group.addEventListener('keydown',event=>{
       if(!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
       const index=buttons.indexOf(document.activeElement);
       if(index<0)return;
       event.preventDefault();
       const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:(index+(event.key==='ArrowRight'?1:-1)+buttons.length)%buttons.length;
       buttons[next].focus();buttons[next].click();
     });
   }
   const controls=document.querySelector('.video-catalog-nav');
   const header=document.querySelector('header.top');
   if(controls&&header){
     const measure=()=>controls.style.setProperty('--video-sticky-top',`${header.offsetHeight}px`);
     measure();
     if('ResizeObserver' in window)new ResizeObserver(measure).observe(header);
     else window.addEventListener('resize',measure);
   }
 });
 let linksReady=false;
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
     links=map;linksReady=true;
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
 let vkCatalogPending=null;
 const loadVkClips=()=>{
   if(!vkCatalogPending)vkCatalogPending=fetch(new URL('data/vk-clips.json',baseUrl),{cache:'no-cache'}).then(response=>{
     if(!response.ok)throw Error('VK catalog unavailable');
     return response.json();
   }).then(data=>{
     if(!Array.isArray(data.items))throw Error('Invalid VK catalog');
     return data.items.filter(item=>item&&item.platform==='vk'&&/^-211665841_\d+$/.test(item.id)&&item.title);
   }).catch(error=>{vkCatalogPending=null;throw error;});
   return vkCatalogPending;
 };
 window.NikaVideoPreference={get,set,loadLinks,find,findMatch,loadClipPairs,loadVkClips,setCatalogCounts,linksReady:()=>linksReady};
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
