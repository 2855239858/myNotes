(() => {
  const filters=document.querySelector('.study-filters'), search=filters.querySelector('input');
  const cards=Array.from(document.querySelectorAll('#cases article'));
  let selected='';
  function apply() {
    let count=0;
    const words=search.value.trim().toLowerCase().split(/\s+/);
    for (const card of cards) {
      card.hidden=!card.dataset.tags.includes(selected)||words.some(word=>!card.textContent.toLowerCase().includes(word));
      if(!card.hidden)count++;
    }
    for(const btn of filters.querySelectorAll('button'))btn.setAttribute('aria-pressed',String(btn.dataset.group===selected));
    document.querySelector('#case-count').textContent=count?'显示 '+count+' / '+cards.length+' 篇':'没有匹配的案例。请换一个词，或选「全部」。';
  }
  filters.onclick=e=>{const btn=e.target.closest('button');if(btn){selected=btn.dataset.group;apply();}};
  search.oninput=apply;
  function reveal() {
    if(location.hash.startsWith('#tech-')){
      const record=document.getElementById(location.hash.slice(1));
      if(record?.matches('#reference details'))record.open=true;
    }
    if(!location.hash.startsWith('#case-'))return;
    const card=cards.find(el=>'#'+el.id===location.hash);
    if(card?.hidden) {selected='';search.value='';apply();card.scrollIntoView();}
  }
  addEventListener('hashchange',reveal);
  for(const link of document.querySelectorAll('a[href^="#case-"]'))link.addEventListener('click',()=>{selected='';search.value='';apply();});
  filters.hidden=false;apply();reveal();
})();
