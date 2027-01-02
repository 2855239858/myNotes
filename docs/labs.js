const lab = document.querySelector('#lab');
if (lab) {
  const el = id => document.getElementById(id);
  if (lab.dataset.page === '16') {
    lab.innerHTML = '<b>同样的工作，单核要用 100 秒</b>' +
      [['n','核心数',1,128,1,4],['s','串行比例 (%)',0,100,1,10],['h','每新增一核的开销 (秒)',0,1,.01,0]]
      .map(([id,label,min,max,step,v])=>`<label>${label}<output id="${id}v"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`).join('')+
      '<div id="stats" aria-live="polite"></div><svg viewBox="0 0 520 240" role="img" aria-label="横轴是核心数，纵轴是相对单核的加速比"></svg><small>实线算上了协调时间，虚线是没有额外开销时的速度。圆点标出你选的核心数。</small><button>恢复默认</button>';
    function plot(){
      for (const k of ['n','s','h']) el(k+'v').value=el(k).value;
      const n=+el('n').value, s=el('s').value/100,h=+el('h').value;
      const time=(k,c)=>100*(s+(1-s)/k)+c*(k-1);
      const t=time(n,h), speed=100/t;
      el('stats').textContent=`${t.toFixed(2)} 秒　加速 ${speed.toFixed(2)}×　效率 ${(100*speed/n).toFixed(1)}%`;
      const top=Math.ceil(100/time(128,0)), x=k=>52+(k-1)*3.5,y=(k,c)=>206-180*100/time(k,c)/top;
      const points=c=>Array.from({length:128},(_,i)=>x(i+1)+','+y(i+1,c)).join(' ');
      lab.querySelector('svg').innerHTML=[0,.5,1].map(f=>`<path stroke="#b7cdc9" d="M52 ${206-180*f}h445"/><text x="0" y="${211-180*f}">${top*f}×</text>`).join('')+
      [1,32,64,96,128].map(k=>`<text text-anchor="middle" x="${x(k)}" y="230">${k}</text>`).join('')+
      `<polyline fill="none" stroke="#007065" stroke-width="4" points="${points(h)}"/><polyline fill="none" stroke="#b84616" stroke-width="2" stroke-dasharray="5 6" points="${points(0)}"/><circle cx="${x(n)}" cy="${y(n,h)}" r="6" fill="#142e40"/>`;
    }
    lab.oninput=plot;
    lab.querySelector('button').onclick=()=>{lab.querySelectorAll('input').forEach(i=>i.value=i.defaultValue);plot()};
    plot();
  } else {
    const mesi=lab.dataset.page==='10';
    lab.innerHTML='<b>'+(mesi?'两个核心读写同一条缓存行，初值为 42，每写一次加 1':'A 和 B 轮流写，各自只改自己的计数器')+'</b><div class="pair"><strong></strong><strong></strong></div><p id="status" aria-live="polite"></p>';
    const draw=(a,b,msg)=>{
      lab.querySelectorAll('strong').forEach((node,i)=>{node.textContent=i?b:a});
      el('status').textContent=msg;
    };
    const button=(name,fn)=>{
      const b=document.createElement('button');b.textContent=name;b.onclick=fn;lab.append(b);
    };
    let state, value, timer,step;
    function access(i,write){
      const j=1-i;
      let action='本地副本有效，直接读就行';
      if(write){
        action=state[j]!=='I'?'取得写权限，核 '+j+' 的副本失效':state[i]==='I'?'先取得这行的写权限':'已经有写权限，直接改';
        state[i]='M';state[j]='I';value++;
      }else if(state[i]==='I'){
        if(state[j]==='I'){state[i]='E';action='第一次读取，只有自己保留这行的副本'}
        else{state=['S','S'];action='现在两个核心都能读到最新值'}
      }
      render('核心 '+i+(write?' 写入 · ':' 读取 · ')+action);
    }
    function render(msg){
      draw(...state.map((s,i)=>'核 '+i+' · '+s+' / '+(s==='I'?'—':value)),msg);
    }
    function compare(){
      draw('同一行 · '+Math.max(0,step-1)+' 次','分两行 · 0 次',
       '已写 '+step+' 次。'+(step?'刚才是 '+(step%2?'A':'B')+' 写的。':'')+'上面统计写权限换了几次手。第一次取得权限不算，假设途中没有缓存行被换出。');
    }
    const stop=()=>clearInterval(timer);
    const reset=()=>{stop();state=['I','I'];value=42;step=0;mesi?render('两边都没有有效副本。点「读 0」，让核 0 先读一次。'):compare()};
    if(mesi) ['读 0','读 1','写 0','写 1'].forEach((label,i)=>button(label,()=>{stop();access(i%2,i>1)}));
    else button('写一次',()=>{stop();step++;compare()});
    button('播放示例',()=>{
      reset();
      timer=setInterval(()=>{
        if(mesi){const k=[0,1,2,1,3][step++];access(k%2,k>1)}
        else{step++;compare()}
        if(step===(mesi?5:10)) stop();
      },800);
    });
    button('重置',reset);reset();
  }
}
