(() => {
  const $ = s => document.querySelector(s);
  const all = s => [...document.querySelectorAll(s)];
  const key = 'yunchuan.notes.last';
  const searchURL = document.currentScript.dataset.search;
  const reader = $('[data-read]');
  const safe = (storageKey, fallback) => {
    try { return JSON.parse(localStorage.getItem(storageKey)) ?? fallback; }
    catch { return fallback; }
  };
  function remember() {
    if (!reader) return;
    const record = { title:reader.dataset.read, url:location.pathname.split('/').pop() };
    try { localStorage.setItem(key, JSON.stringify(record)); } catch {}
  }
  function progress() {
    for (const tile of all('[data-review]')) {
      const list = safe('yunchuan.cxx.ch'+tile.dataset.review+'.v1', []);
      if (!Array.isArray(list)) continue;
      const done = list.slice(0,30).filter(x=>x===true).length;
      tile.querySelector('[data-score]').textContent = '已掌握 '+done+' / 30';
      tile.querySelector('progress').value = done;
    }
    const recent = safe(key,null);
    if (recent && /^(?:chapter[3-6]|supplement|(?:ch[4-6]-)?\d\d)\.html$/.test(recent.url)) {
      for (const a of all('[data-resume]')) {
        a.textContent = recent.title;
        a.href = recent.url;
        a.parentElement.hidden = false;
      }
    } else if ($('.recent')) $('.recent').hidden=true;
  }
  remember();
  progress();
  window.addEventListener('storage', progress);
  window.addEventListener('pageshow', e=>{ if(e.persisted) { remember(); progress(); } });

  // Keep chapter and page navigation visible on wide screens and compact on phones.
  const navs = all('.chapter-rail, .outline');
  for (const nav of navs) {
    const breakpoint = window.matchMedia(nav.matches('.outline') ? '(min-width:1200px)' : '(min-width:960px)');
    const resize = () => { nav.open = breakpoint.matches; };
    resize();
    if (breakpoint.addEventListener) breakpoint.addEventListener('change',resize);
    else breakpoint.addListener(resize);
    nav.addEventListener('click', e => {
      if (e.target.closest('a') && !breakpoint.matches) nav.open=false;
    });
    nav.addEventListener('toggle',()=>{
      if (nav.open && !breakpoint.matches) {
        navs.forEach(other=>{ if (other!==nav && innerWidth<960) other.open=false; });
      }
    });
  }
  function reveal() {
    let target;
    try { target = document.getElementById(decodeURIComponent(location.hash.slice(1))); }
    catch { return; }
    if (!target) return;
    const details = target.closest('.catalog, .sd-path');
    if (details) {
      details.open = true;
      requestAnimationFrame(()=>target.scrollIntoView({block:'start'}));
    }
  }
  reveal();
  window.addEventListener('hashchange', reveal);
  for (const a of all('a[href^="#catalog-"]')) {
    a.addEventListener('click',()=>{
      const details = document.getElementById(a.hash.slice(1));
      if (details) details.open=true;
    });
  }
  const links = all('.outline nav a');
  // Let readers reach horizontally scrolling tables and code with the keyboard.
  const scrollAreas = all('.scroll, main pre');
  if (scrollAreas.length && 'ResizeObserver' in window) {
    const observer = new ResizeObserver(entries=>{
      for (const {target:el} of entries) {
        const clipped = el.scrollWidth > el.clientWidth;
        if (clipped) el.tabIndex=0;
        else el.removeAttribute('tabindex');
        if (!el.matches('.scroll') || !el.querySelector('table')) continue;
        const tip = el.previousElementSibling;
        const needsTip = el.scrollWidth - el.clientWidth > 4;
        if (needsTip && !tip?.matches('.sd-table-tip')) {
          const hint = document.createElement('div');
          const count = el.querySelectorAll('thead tr:first-child th').length;
          const name = count ? '表格共 ' + count + ' 列' : '表格';
          hint.className = 'sd-table-tip';
          hint.textContent = name + '，可左右滑动或按方向键查看';
          el.before(hint);
          el.setAttribute('role','region');
          el.setAttribute('aria-label',hint.textContent);
        } else if (!needsTip && tip?.matches('.sd-table-tip')) {
          tip.remove();
          el.removeAttribute('role');
          el.removeAttribute('aria-label');
        }
      }
    });
    scrollAreas.forEach(el=>observer.observe(el));
  }
  if (links.length) {
    const sections = links.map(a=>document.getElementById(decodeURIComponent(a.hash.slice(1))));
    let pending=false;
    function mark() {
      let current = -1;
      sections.forEach((s,i)=>{ if(s && s.getBoundingClientRect().top<=136) current=i; });
      if (scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2)
        current = sections.length - 1;
      links.forEach((a,i)=>{
        if(i===current) a.setAttribute('aria-current','location');
        else a.removeAttribute('aria-current');
      });
      pending=false;
    }
    addEventListener('scroll',()=>{ if(!pending) {pending=true;requestAnimationFrame(mark);} },{passive:true});
    mark();
  }
  for (const pre of all('main pre')) {
    const code=pre.querySelector('code');
    if(!code) continue;
    const bar=document.createElement('div'), button=document.createElement('button');
    bar.className='code-bar';
    const lang=Array.from(pre.classList).find(x=>x!=='sourceCode');
    bar.textContent=({cpp:'C++',bash:'Shell',sh:'Shell'})[lang]||lang||'Code';
    button.textContent='复制代码';
    button.onclick=async()=>{
      try {
        await navigator.clipboard.writeText(code.textContent);
        button.textContent='已复制';
      } catch {
        const range=document.createRange();
        range.selectNodeContents(code);
        const sel=getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        button.textContent='已选中，请复制';
      }
      setTimeout(()=>button.textContent='复制代码',1800);
    };
    bar.append(button);
    pre.before(bar);
  }

  const dialog=$('#search-dialog'), input=$('#search-box'), out=$('#results'), status=$('#search-count');
  const launch=$('.search-open');
  let pendingIndex;
  let entries;
  const norm = s => s.normalize('NFKC').toLowerCase().replace(/std::/g,'').replace(/[\s_-]+/g,'');
  function render() {
    if (!window.notesIndex) return;
    const query=input.value.trim().split(/\s+/).map(norm).filter(Boolean);
    const ranked=[];
    entries ??= window.notesIndex.map(([url,title,caption,body,sub=''])=>({
      url,title,caption,sub,t:norm(title),c:norm(caption),b:norm(body),s:norm(sub),
      // Keep the word boundaries that norm removes. CAS outranks Cassandra.
      words:(title.normalize('NFKC').match(/[a-z][a-z0-9_]*(?:\+\+)?/gi)||[]).map(norm)
    }));
    for (const {url,title,caption,sub,t,c,b,s,words} of entries) {
      const score=query.map(q=>t===q?40:words.includes(q)?28:t.includes(q)?20:s.includes(q)?14:c.includes(q)?10:b.includes(q)?2:0);
      if(score.includes(0))continue;
      if(!query.length && !caption.includes('章节导读') && !url.endsWith('#case'))continue;
      ranked.push({url,title,caption,sub,score:score.reduce((n,x)=>n+x,0)});
    }
    ranked.sort((a,b)=>b.score-a.score);
    out.replaceChildren();
    out.scrollTop=0;
    status.textContent=!query.length?'从导读开始':ranked.length?ranked.length+' 条结果':'没有匹配，试试 mutex、撤单或内存序';
    for(const {url,title,caption,sub} of ranked) {
      const a=document.createElement('a'), label=document.createElement('small');
      a.href=url;
      label.textContent=caption;
      a.append(label,document.createTextNode(title));
      if (sub && query.length) {
        const excerpt = document.createElement('span');
        excerpt.textContent=sub;
        a.append(excerpt);
      }
      a.onclick=()=>dialog.close();
      out.append(a);
    }
  }
  function loadIndex(){
    if (window.notesIndex) return Promise.resolve();
    if (!pendingIndex) pendingIndex=new Promise((resolve,reject)=>{
      const s=document.createElement('script');
      s.src=searchURL;
      s.onload=resolve;
      s.onerror=reject;
      document.head.append(s);
    });
    return pendingIndex;
  }
  async function openSearch(){
    if(dialog.open)return;
    dialog.showModal();
    input.focus();input.select();
    status.textContent='正在加载索引…';
    try { await loadIndex(); render(); }
    catch { pendingIndex=null; status.textContent='索引加载失败，请重新打开搜索。'; }
  }
  if(dialog.showModal) {
    launch.hidden=false;
    launch.onclick=openSearch;
    dialog.querySelector('button').onclick=()=>dialog.close();
    dialog.onclick=e=>{
      if(e.target===dialog) {
        const r=dialog.getBoundingClientRect();
        if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
      }
    };
    input.oninput=render;
    document.addEventListener('keydown',e=>{
      if(e.isComposing)return;
      if (dialog.open) {
        const list=[input,...out.querySelectorAll('a')];
        const i=list.indexOf(document.activeElement);
        if(e.key==='Enter'&&i===0&&list[1]) { e.preventDefault();list[1].click(); }
        if(['ArrowDown','ArrowUp'].includes(e.key) && i>=0){
          e.preventDefault();
          list[(i+(e.key==='ArrowDown'?1:-1)+list.length)%list.length].focus();
        }
      } else if((e.key==='/'&&!e.ctrlKey&&!e.altKey&&!e.metaKey || e.key.toLowerCase()==='k'&&(e.metaKey||e.ctrlKey))
          && !e.target.matches('input,textarea,select,[contenteditable=true]')){
        e.preventDefault();openSearch();
      }
    });
  }
})();
