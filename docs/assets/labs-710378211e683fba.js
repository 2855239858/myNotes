const lab = document.querySelector('#lab');
if (lab) {
  const el = id => document.getElementById(id);
  if (lab.dataset.page === '16') {
    lab.innerHTML = '<b>模拟器 · 单核基准 100 秒</b>' +
      [['n','核心数',1,128,1,4],['s','串行比例 (%)',0,100,1,10],['h','每新增一核的开销 (秒)',0,1,.01,0]]
      .map(([id,label,min,max,step,v])=>`<label>${label}<output id="${id}v"></output><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`).join('')+
      '<div id="stats" aria-live="polite"></div><svg viewBox="0 0 520 240" role="img" aria-label="横轴核心数，纵轴加速比"></svg><small>绿色实线 · 含开销　橙色虚线 · 经典模型</small><button>恢复默认</button>';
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
    lab.innerHTML='<b>'+(mesi?'单条缓存行 · 初值 42，写入时加一':'交替写入 · A 写 a，B 写 b')+'</b><div class="pair"><strong></strong><strong></strong></div><p id="status" aria-live="polite"></p>';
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
      let action='本地读命中';
      if(write){
        action=state[j]!=='I'?'另一核心的副本失效':state[i]==='I'?'请求独占写权限':'本地写入';
        state[i]='M';state[j]='I';value++;
      }else if(state[i]==='I'){
        if(state[j]==='I'){state[i]='E';action='首次读入，独占干净副本'}
        else{state=['S','S'];action='两核心共享最新值'}
      }
      render('核心 '+i+(write?' 写入 · ':' 读取 · ')+action);
    }
    function render(msg){
      draw(...state.map((s,i)=>'核 '+i+' · '+s+' / '+(s==='I'?'—':value)),msg);
    }
    function compare(){
      draw('同一行 · '+Math.max(0,step-1)+' 次','分开 · 0 次',
       '已写 '+step+' 次。'+(step?'最近写入者 '+(step%2?'A':'B')+'。':'')+'计数仅表示两核严格交替写入时的写权限转移，忽略首次获取和驱逐。');
    }
    const stop=()=>clearInterval(timer);
    const reset=()=>{stop();state=['I','I'];value=42;step=0;mesi?render('两份副本均无效。选择读写操作或播放示例。'):compare()};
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
