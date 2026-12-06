(() => {
  const controls=document.getElementById('music-catalog-controls');
  const search=document.getElementById('music-catalog-search');
  const count=document.getElementById('music-catalog-count');
  const empty=document.getElementById('music-catalog-empty');
  const groups=[...document.querySelectorAll('.music-catalog-group')];
  if(!controls||!search||!count||!empty)return;
  const normalize=s=>s.toLocaleLowerCase('ru').normalize('NFD').replace(/\p{M}/gu,'').replace(/ё/g,'е');
  const buttons=[...controls.querySelectorAll('[data-kind]')];
  let filter='all';
  function render(){
    const words=normalize(search.value).trim().split(/\s+/).filter(Boolean);let visible=0;
    for(const group of groups){let n=0;for(const card of group.querySelectorAll('.music-catalog-card')){const show=(filter==='all'||group.dataset.kind===filter)&&words.every(w=>normalize(card.textContent).includes(w));card.hidden=!show;if(show)n++;}group.hidden=!n;visible+=n;}
    count.textContent=`Найдено песен: ${visible}`;empty.hidden=visible!==0;
  }
  for(const button of buttons)button.addEventListener('click',()=>{filter=button.dataset.kind;for(const b of buttons){const active=b===button;b.classList.toggle('primary',active);b.setAttribute('aria-pressed',String(active));}render();});
  search.addEventListener('input',render);controls.hidden=false;render();
})();
