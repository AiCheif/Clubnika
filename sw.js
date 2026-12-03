try{importScripts('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js')}catch(error){console.warn('OneSignal SDK unavailable:',error)}
const CACHE='nika-catalog-pwa-v176';
const BASE=new URL('./',self.location.href);
const CORE=['./','./index.html','./songs.html','./originals.html','./originals.css','./originals.js','./about.html','./support.html','./release.html','./release-achievements.css','./release-achievements.js?v=2','./signs.html','./Nika-Catalog.html','./videos.html','./shorts.html','./data/shorts-data.js?v=7','./shorts.js?v=12','./remixes.html','./remixes.js?v=8','./remix-metrics.js?v=1','./remixes/projects.json','./news.html','./css/news.css?v=1','./js/news.js?v=1','./news-posts.json','./remixes/authors.json','./floating-menu.json','./site-nav.css','./site-common.css','./site-themes.css','./site-fonts.css','./css/site-anim.css?v=1','./fonts/cormorant-italic-cyrillic-ext.woff2','./fonts/cormorant-italic-cyrillic.woff2','./fonts/cormorant-italic-vietnamese.woff2','./fonts/cormorant-italic-latin-ext.woff2','./fonts/cormorant-italic-latin.woff2','./fonts/cormorant-normal-cyrillic-ext.woff2','./fonts/cormorant-normal-cyrillic.woff2','./fonts/cormorant-normal-vietnamese.woff2','./fonts/cormorant-normal-latin-ext.woff2','./fonts/cormorant-normal-latin.woff2','./fonts/manrope-normal-cyrillic-ext.woff2','./fonts/manrope-normal-cyrillic.woff2','./fonts/manrope-normal-greek.woff2','./fonts/manrope-normal-vietnamese.woff2','./fonts/manrope-normal-latin-ext.woff2','./fonts/manrope-normal-latin.woff2','./site-config.js','./site-original-songs.js','./site-tv-card.js','./tv-preview.png','./site-live-panel.js','./site-analytics.js','./site-header.js','./mascot.js','./site-footer.js','./site-settings.js','./viewer-comments.js','./site-viewer-quotes.js','./js/site-anim.js?v=1','./manifest.webmanifest','./logo-ruby.png','./icon-180.png','./icon-192.png','./icon-512.png','./icon-maskable.png'];
const APP_PAGES=new Set(['./','./index.html','./songs.html','./originals.html','./about.html','./support.html','./release.html','./signs.html','./Nika-Catalog.html','./videos.html','./shorts.html','./remixes.html','./news.html'].map(p=>new URL(p,BASE).pathname));
CORE.push('./data/shorts-data.js?v=9','./shorts.js?v=16','./site-config.js?v=4','./site-config.js?v=5','./originals.js?v=5','./site-original-songs.js?v=3','./img/pismetso.png');
CORE.push('./css/site-common.css','./img/original-songs-studio.webp','./mascots/cossack/idle.png');
CORE.push('./css/index.css?v=7','./site-tv-card.js?v=2','./site-home-signs.js?v=2','./css/site-premiere.css?v=8','./js/site-premiere.js?v=8','./img/e9f858e6-d85e-4b1c-a06a-dab8897f6c3e_1120_1120.jpeg');
CORE.push('./js/site-live-panel.js?v=13','./css/site-live-panel.css?v=8','./site-config.js?v=3');
CORE.push('./css/release.css?v=25','./css/release-live.css?v=1','./js/release-live.js?v=7','./js/release-motion.js?v=2','./img/release-ribbon.png','./img/release-ribbon.webp','./css/release-achievements.css?v=3','./release-achievements.js?v=7','./img/release-og-okayannaya.jpg','./site-config.js?v=6','./site-config.js?v=7');
CORE.push('./site-config.js?v=8','./css/release.css?v=26');
CORE.push('./css/release.css?v=27','./js/release-live.js?v=8');
CORE.push('./css/release-live.css?v=2','./js/release-live.js?v=9');
CORE.push('./js/release-live.js?v=10');
CORE.push('./site-config.js?v=9');
CORE.push('./css/release-live.css?v=3','./js/release-live.js?v=11');
CORE.push('./css/release.css?v=28','./css/release-live.css?v=4');
CORE.push('./css/release.css?v=29','./js/release-live.js?v=12');
CORE.push('./js/release-live.js?v=13');
CORE.push('./css/release.css?v=30');
CORE.push('./css/release.css?v=31');
CORE.push('./css/release.css?v=32');
CORE.push('./css/release.css?v=33');
CORE.push('./css/release.css?v=34');
CORE.push('./css/release.css?v=35');
CORE.push('./css/release.css?v=36');
CORE.push('./css/release.css?v=37');
CORE.push('./css/release.css?v=38');
CORE.push('./css/release.css?v=39','./js/release-live.js?v=14');
CORE.push('./css/release.css?v=40','./js/release-live.js?v=15');
CORE.push('./css/release.css?v=41','./js/release-live.js?v=16');
CORE.push('./css/release.css?v=42','./js/release-live.js?v=17');
CORE.push('./css/release.css?v=43');
CORE.push('./css/release.css?v=44');
CORE.push('./css/release.css?v=45');
CORE.push('./css/release.css?v=46');
CORE.push('./css/release.css?v=47','./js/release-live.js?v=18');
CORE.push('./css/release.css?v=48','./css/release-live.css?v=5');
CORE.push('./css/release.css?v=49','./css/site-premiere.css?v=9');
CORE.push('./release-achievements.js?v=8');
CORE.push('./js/site-install.js?v=1','./css/site-install.css?v=1','./site-header.js?v=8');
CORE.push('./css/site-nav.css?v=9','./css/site-common.css?v=2','./site-header.js?v=6','./site-footer.js?v=2','./mascot.js?v=2','./js/site-anim.js?v=3');
CORE.push('./site-analytics.js?v=3','./site-analytics.js?v=4','./site-analytics.js?v=5');
CORE.push('./img/okayannaya-fan-cover-9x16.jpg');
CORE.push('./originals.js?v=6');
CORE.push('./css/shorts.css','./shorts.js?v=12','./css/performances.css?v=3','./js/performances.js?v=4','./data/performances-test.json','./js/video-analytics.js?v=1','./originals.js?v=2','./site-original-songs.js?v=2');
CORE.push('./css/stream-highlights.css?v=1','./js/stream-highlights.js?v=1','./data/stream-highlights.json');
CORE.push('./img/release-snippet-new.jpg','./img/release-snippet-first.jpg');
const relativeURL=p=>new URL(p,BASE).href;
async function cacheEntry(cache,url){try{const response=await fetch(url,{cache:'reload'});if(response.ok&&response.type!=='opaque')await cache.put(url,response)}catch{}}
async function cacheRemixProjects(cache){try{const response=await cache.match(relativeURL('./remixes/projects.json'));if(!response)return;const registry=await response.json();const paths=(registry.projects||[]).flatMap(p=>[p.ranking,p.history]).filter(p=>typeof p==='string'&&/^remixes\/[a-z0-9-]+\/(?:ranking|history)\.json$/.test(p));await Promise.all(paths.map(p=>cacheEntry(cache,relativeURL(p))))}catch{}}
self.addEventListener('install',event=>event.waitUntil((async()=>{const cache=await caches.open(CACHE);await Promise.all(CORE.map(p=>cacheEntry(cache,relativeURL(p))));await cacheRemixProjects(cache);await self.skipWaiting()})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{for(const name of await caches.keys())if(name.startsWith('nika-catalog-pwa-')&&name!==CACHE)await caches.delete(name);await self.clients.claim()})()));
self.addEventListener('message',event=>{if(event.data?.type!=='CACHE_PAGE')return;let url;try{url=new URL(event.data.url);url.hash=''}catch{return}if(url.origin!==BASE.origin||!APP_PAGES.has(url.pathname))return;url.search='';event.waitUntil(caches.open(CACHE).then(cache=>cacheEntry(cache,url.href)))});
self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==BASE.origin||!url.pathname.startsWith(BASE.pathname))return;
  if(request.mode==='navigate'&&APP_PAGES.has(url.pathname)){
    event.respondWith((async()=>{const cache=await caches.open(CACHE);const key=new URL(url.href);key.search='';key.hash='';try{const response=await fetch(request,{cache:'no-cache'});if(response.ok)await cache.put(key.href,response.clone());return response}catch{return await cache.match(key.href)||(!['./','./index.html'].some(p=>new URL(p,BASE).pathname===key.pathname)?null:await cache.match(relativeURL('./'))||await cache.match(relativeURL('./index.html')))||new Response('Нет подключения к интернету. Откройте сайт онлайн хотя бы один раз.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})}})());
    return;
  }
  const remixData=/^remixes\/(?:projects|authors|[a-z0-9-]+\/(?:ranking|history))\.json$/.test(url.pathname.slice(BASE.pathname.length));
  const isFloatingMenu=url.pathname===new URL('./floating-menu.json',BASE).pathname;
  const isNewsPosts=url.pathname===new URL('./news-posts.json',BASE).pathname;
  const isStreamHighlights=url.pathname===new URL('./data/stream-highlights.json',BASE).pathname;
  if(!['image','style','script','font','manifest'].includes(request.destination)&&!remixData&&!isFloatingMenu&&!isNewsPosts&&!isStreamHighlights&&url.pathname!==new URL('./remixes/authors.json',BASE).pathname)return;
  event.respondWith((async()=>{const cache=await caches.open(CACHE);try{const response=await fetch(request,{cache:request.destination==='script'||request.destination==='style'||remixData||isFloatingMenu||isNewsPosts||isStreamHighlights?'no-cache':'default'});if(response.ok&&response.type!=='opaque')await cache.put(request,response.clone());return response}catch{return await cache.match(request)||Response.error()}})());
});
