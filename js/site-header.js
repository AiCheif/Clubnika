/* Shared site header & mascot loader. */
(()=>{
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();
    window.ClubnikaInstallPrompt=event;
  });
  const installScript=document.createElement('script');
  installScript.src='./js/site-install.js?v=5';
  installScript.defer=true;
  document.head.append(installScript);
  const script=document.currentScript;
  script.insertAdjacentHTML('beforebegin',"<header class=\"top\"><div class=\"wrap nav\"><div class=\"brandarea\"><a class=\"brand\" href=\"index.html\"><span class=\"berry logo-image-mode\"><img class=\"selected-logo\" src=\"img/icons/logo-ruby.png\" alt=\"\" width=\"44\" height=\"44\"></span><span>Ника <b>Моисеева</b><small>МУЗЫКА ОТ ДУШИ <span class=\"brand-note\" aria-hidden=\"true\">♫</span></small></span></a></div><details class=\"site-menu\" open><summary aria-label=\"Меню сайта\">☰ <span>Меню</span></summary><nav class=\"site-nav\" aria-label=\"Навигация по сайту\"><a href=\"index.html\"><svg class=\"nav-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"m3 10 9-7 9 7v10h-6v-6H9v6H3z\"/></svg><span>Главная</span></a><a href=\"songs.html\"><svg class=\"nav-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M9 18V5l12-2v13M9 7l12-2\"/><ellipse cx=\"6\" cy=\"18\" rx=\"3\" ry=\"2\"/><ellipse cx=\"18\" cy=\"16\" rx=\"3\" ry=\"2\"/></svg><span>Заказать песню</span></a><a href=\"about.html\"><svg class=\"nav-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><circle cx=\"12\" cy=\"8\" r=\"4\"/><path d=\"M4 21v-2a8 8 0 0 1 16 0v2\"/></svg><span>Обо мне</span></a><a href=\"originals.html\"><svg class=\"nav-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M3 5h13M3 10h9M3 15h6\"/><path d=\"M17 17V5l4 2v3M17 17c0 2-3 3-5 2s-1-4 2-4h3\"/></svg><span>Моё творчество</span></a><a href=\"release.html\"><svg class=\"nav-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><circle cx=\"12\" cy=\"12\" r=\"9\"/><circle cx=\"12\" cy=\"12\" r=\"2\"/><path d=\"M12 5a7 7 0 0 1 7 7M12 19a7 7 0 0 1-7-7\"/></svg><span>Новый релиз</span></a><a href=\"news.html\"><svg class=\"nav-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M4 5h12v14H4z\"/><path d=\"M16 9h4v8a2 2 0 0 1-2 2h-2\"/><path d=\"M8 9h4M8 13h4\"/></svg><span>Новости</span></a><a href=\"videos.html\"><svg class=\"nav-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"4\"/><path d=\"m10 9 5 3-5 3z\" fill=\"currentColor\" stroke=\"none\"/></svg><span>Мои видео</span></a><a href=\"signs.html\"><svg class=\"nav-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><rect x=\"3\" y=\"4\" width=\"18\" height=\"16\" rx=\"3\"/><circle cx=\"8\" cy=\"9\" r=\"2\"/><path d=\"m3 17 5-5 4 4 4-5 5 5\"/></svg><span>Сигны</span></a><a href=\"support.html\"><svg class=\"nav-icon\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\" focusable=\"false\"><path d=\"M20.8 5.4a5 5 0 0 0-7.1 0L12 7.1l-1.7-1.7a5 5 0 0 0-7.1 7.1L12 21l8.8-8.5a5 5 0 0 0 0-7.1Z\"/></svg><span>Доброе слово</span></a></nav></details>\n</div></header>");
  const header=script.previousElementSibling,menu=header.querySelector('.site-menu');
  const page=script.dataset.page||location.pathname.split('/').pop()||'index.html';
  header.dataset.page=page;
  document.documentElement.classList.add('site-header-ready');
  document.documentElement.classList.toggle('site-song-page',page==='songs.html');
  const active=header.querySelectorAll('.site-nav a');
  for(const item of active)if(item.getAttribute('href')===page)item.setAttribute('aria-current','page');
  const nav=header.querySelector('.site-nav');
  const order=['index.html','release.html','songs.html','originals.html','videos.html','news.html','signs.html','about.html','support.html'];
  const priority=['release.html','songs.html','originals.html','videos.html','news.html','signs.html','about.html','support.html','index.html'];
  const links=order.map(href=>nav.querySelector(`a[href="${href}"]`)).filter(Boolean);
  const premiere=links.find(link=>link.getAttribute('href')==='release.html');
  if(premiere){premiere.classList.add('site-nav-premiere');premiere.querySelector('span').innerHTML='<span class="premiere-nav-star" aria-hidden="true">✦</span><span class="premiere-nav-title">Премьера</span>';}
  const signs=links.find(link=>link.getAttribute('href')==='signs.html');
  if(signs)signs.querySelector('span').textContent='Сигны';
  nav.classList.add('site-nav-overflow');
  nav.setAttribute('aria-label','Дополнительные разделы');
  menu.open=false;
  const actions=document.createElement('div');
  actions.className='site-nav-actions';
  menu.before(actions);
  const primary=document.createElement('nav');
  primary.className='site-nav site-nav-primary';
  primary.setAttribute('aria-label','Главная навигация');
  actions.append(primary,menu);
  nav.insertAdjacentHTML('beforeend',`<button type="button" class="site-settings-trigger" id="site-settings-trigger" aria-label="Настройки сайта" title="Настройки сайта" aria-expanded="false" aria-controls="site-settings-panel"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2h4l.7 2.8 2.2 1.3 2.8-.8 2 3.5-2.1 2v2.4l2.1 2-2 3.5-2.8-.8-2.2 1.3L14 22h-4l-.7-2.8-2.2-1.3-2.8.8-2-3.5 2.1-2v-2.4l-2.1-2 2-3.5 2.8.8 2.2-1.3z"/><circle cx="12" cy="12" r="3"/></svg><span>Настройки</span></button>`);
  header.querySelector('.nav').insertAdjacentHTML('beforeend',`<div class="site-settings-panel" id="site-settings-panel" hidden><div class="site-settings-heading"><strong>Настройки сайта</strong><button type="button" class="site-settings-close" aria-label="Закрыть настройки">×</button></div><div class="site-settings-controls"><label class="theme-picker" for="theme-picker"><span>Тема</span><select id="theme-picker" aria-label="Тема сайта"><option value="scarlet">Алое золото</option><option value="berry">Клубничная</option><option value="winter">Зимняя сказка</option><option value="lavender">Лавандовая</option><option value="honey">Медовая</option><option value="lime">Лаймовая</option><option value="coral">Коралловая</option></select></label><label class="mascot-picker" for="mascot-picker"><span>Персонаж</span><select id="mascot-picker" aria-label="Выбор персонажа"><option value="off">Откл.</option><option value="default">Казачок</option><option value="second">Красавица</option></select></label></div></div>`);
  const settings=header.querySelector('#site-settings-panel');
  settings.querySelector('.site-settings-controls').insertAdjacentHTML('beforeend',`<label class="video-platform-picker" for="video-platform-picker"><span>Платформа видео</span><select id="video-platform-picker" aria-label="Платформа видео"><option value="youtube">YouTube</option><option value="vk">VK Видео</option></select></label>`);
  const videoPicker=settings.querySelector('#video-platform-picker');
  videoPicker.addEventListener('change',()=>window.NikaVideoPreference?.set(videoPicker.value));
  const platformButton=document.createElement('button');
  platformButton.type='button';
  platformButton.className='header-platform-switch';
  platformButton.innerHTML='<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><rect x="1" y="4" width="22" height="16" rx="5" fill="currentColor"/><path d="m10 8 6 4-6 4z" fill="white"/></svg>';
  const syncHeaderPlatform=()=>{
    const vk=window.NikaVideoPreference?.get()==='vk';
    videoPicker.value=vk?'vk':'youtube';
    platformButton.dataset.platform=vk?'vk':'youtube';
    platformButton.innerHTML=vk?'<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><rect width="24" height="24" rx="5" fill="currentColor"/><path d="m9 6 9 6-9 6z" fill="white"/></svg>':'<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><rect x="1" y="4" width="22" height="16" rx="5" fill="currentColor"/><path d="m10 8 6 4-6 4z" fill="white"/></svg>';
    const label=vk?'VK Видео. Переключиться на YouTube':'YouTube. Переключиться на VK Видео';
    platformButton.title=label;platformButton.setAttribute('aria-label',label);
  };
  platformButton.addEventListener('click',()=>window.NikaVideoPreference?.set(window.NikaVideoPreference.get()==='vk'?'youtube':'vk'));
  document.addEventListener('clubnika:video-platform-change',syncHeaderPlatform);
  syncHeaderPlatform();
  if(window.NikaVideoPreference)actions.append(platformButton);
  const gear=header.querySelector('#site-settings-trigger');
  const summary=menu.querySelector('summary');
  const phone=matchMedia('(max-width:740px)');
  const settingsFocus=()=>nav.contains(gear)?summary:gear;
  const setSettingsOpen=open=>{settings.hidden=!open;gear.setAttribute('aria-expanded',String(open));if(open)menu.open=false;};
  gear.addEventListener('click',()=>{const open=settings.hidden;setSettingsOpen(open);if(open)settings.querySelector('select').focus();});
  settings.querySelector('.site-settings-close').addEventListener('click',()=>{setSettingsOpen(false);settingsFocus().focus();});
  const layout=()=>{
    const wasOpen=menu.open;
    const gearInMenu=phone.matches;
    // Измеряем реальные размеры пунктов при текущем шрифте и доступной ширине.
    primary.hidden=false;
    primary.append(...links);
    actions.append(gear);
    menu.hidden=false;
    const gap=parseFloat(getComputedStyle(primary).columnGap)||0;
    const groupGap=parseFloat(getComputedStyle(actions).columnGap)||0;
    const width=actions.getBoundingClientRect().width;
    const gearWidth=gear.getBoundingClientRect().width;
    const menuWidth=summary.getBoundingClientRect().width;
    const liveBtn=actions.querySelector('.live-header-btn');
    const liveWidth=(liveBtn&&!liveBtn.hidden)?liveBtn.getBoundingClientRect().width+groupGap:0;
    const sizes=new Map(links.map(link=>[link,link.getBoundingClientRect().width]));
    const platformWidth=platformButton.isConnected?platformButton.getBoundingClientRect().width+groupGap:0;
    const fullWidth=links.reduce((total,link)=>total+sizes.get(link),0)+gap*Math.max(0,links.length-1)+gearWidth+groupGap+liveWidth+platformWidth;
    const visible=new Set();
    if(!gearInMenu&&fullWidth<=width-1){links.forEach(link=>visible.add(link));}
    else{
      let remaining=width-menuWidth-groupGap-(gearInMenu?0:gearWidth+groupGap)-liveWidth-platformWidth-1;
      for(const href of priority){
        if(gearInMenu&&href==='release.html')continue;
        const link=links.find(item=>item.getAttribute('href')===href);
        if(!link)continue;
        const cost=sizes.get(link)+(visible.size?gap:0);
        if(cost>remaining)break;
        visible.add(link);remaining-=cost;
      }
    }
    primary.replaceChildren(...links.filter(link=>visible.has(link)));
    primary.hidden=!visible.size;
    nav.replaceChildren(...links.filter(link=>!visible.has(link)));
    if(gearInMenu)nav.append(gear);
    menu.hidden=![...nav.children].some(child=>!child.hidden);
    menu.open=!menu.hidden&&wasOpen;
  };
  let layoutFrame=0;
  const scheduleLayout=()=>{cancelAnimationFrame(layoutFrame);layoutFrame=requestAnimationFrame(layout);};
  addEventListener('clubnika:install-link-change',scheduleLayout);
  layout();
  const updatePremiereMenu=()=>{
    if(!premiere)return;
    const out=Boolean(window.NikaSiteConfig?.isReleaseOut?.());
    const title=premiere.querySelector('.premiere-nav-title');
    const text=out?'Новая песня':'Премьера';
    if(title.textContent!==text){title.textContent=text;scheduleLayout();}
  };
  updatePremiereMenu();setInterval(updatePremiereMenu,30000);
  // Mobile browser chrome changes viewport height while scrolling. Only
  // horizontal changes require moving navigation links between menus.
  let viewportWidth=document.documentElement.clientWidth;
  addEventListener('resize',()=>{
    const width=document.documentElement.clientWidth;
    if(width===viewportWidth)return;
    viewportWidth=width;
    scheduleLayout();
  });
  phone.addEventListener?.('change',scheduleLayout);
  if('ResizeObserver' in window){
    const widths=new WeakMap();
    const observer=new ResizeObserver(entries=>{
      let changed=false;
      for(const entry of entries){
        const width=entry.contentRect.width;
        if(widths.get(entry.target)!==width){widths.set(entry.target,width);changed=true;}
      }
      if(changed)scheduleLayout();
    });
    observer.observe(header.querySelector('.nav'));
    observer.observe(header.querySelector('.brandarea'));
  }
  document.fonts?.ready.then(scheduleLayout);
  document.addEventListener('click',e=>{if(menu.open&&!menu.contains(e.target))menu.open=false;if(!settings.hidden&&!settings.contains(e.target)&&!gear.contains(e.target))setSettingsOpen(false);});
  document.addEventListener('keydown',e=>{if(e.key!=='Escape')return;if(!settings.hidden){setSettingsOpen(false);settingsFocus().focus();}else if(menu.open){menu.open=false;summary.focus();}});

  const mascotMode=document.body?.dataset.mascot||(page==='index.html'?'home':'');
  const mascotPicker=settings.querySelector('#mascot-picker');
  const mascotKey='clubnika_mascot_id';
  const root=document.documentElement;
  let choice='off',mascotLoading=false;
  try{const saved=localStorage.getItem(mascotKey);if(['default','second','off'].includes(saved))choice=saved;}catch{}
  root.dataset.mascotChoice=choice;
  mascotPicker.value=choice;
  const loadMascot=()=>{
    if(mascotMode==='off'||root.dataset.mascotChoice==='off'||mascotLoading||document.getElementById('mascot-dock'))return;
    mascotLoading=true;
    const mascotScript=document.createElement('script');
    mascotScript.src='./js/mascot.js?v=4';
    if(mascotMode)mascotScript.dataset.mode=mascotMode;
    mascotScript.onload=mascotScript.onerror=()=>{mascotLoading=false;mascotScript.remove();};
    document.head.append(mascotScript);
  };
  mascotPicker.addEventListener('change',()=>{
    root.dataset.mascotChoice=mascotPicker.value;
    try{localStorage.setItem(mascotKey,mascotPicker.value);}catch{}
    window.ClubnikaMascot?.destroy();
    loadMascot();
  });
  loadMascot();
// --- Подключение OneSignal Push ---
  // --- Подключение OneSignal Push (режим тестирования) ---
  const urlParams = new URLSearchParams(window.location.search);
  
  // Включаем/выключаем режим разработчика по параметру в URL
  if (urlParams.get('push_test') === '1') {
    localStorage.setItem('enable_push_test', 'true');
  } else if (urlParams.get('push_test') === '0') {
    localStorage.removeItem('enable_push_test');
  }

  // Запускаем OneSignal только если активирован тестовый флаг (или на localhost)
  const isTestEnabled = localStorage.getItem('enable_push_test') === 'true' || location.hostname === 'localhost';

  if (isTestEnabled && !document.querySelector('script[src*="OneSignalSDK.page.js"]')) {
      window.OneSignalDeferred = window.OneSignalDeferred || [];
      window.OneSignalDeferred.push(async function(OneSignal) {
      await OneSignal.init({
        appId: "c0ef55e2-6d09-4ac9-8682-c89afad8222a",
        serviceWorkerParam: { scope: "/Clubnika/" },
        serviceWorkerPath: "/Clubnika/sw.js"
      });
    });

    const osScript = document.createElement('script');
    osScript.src = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js";
    osScript.defer = true;
    document.head.appendChild(osScript);
  }

})();
