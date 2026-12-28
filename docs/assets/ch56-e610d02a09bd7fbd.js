// Deterministic teaching models, not native executions or frequency estimates.
(() => {
  const root = document.querySelector('[data-experiment]');
  function setup(title, intro, choices) {
    root.innerHTML = '<strong class="lab-title">'+title+'</strong><p>'+intro+'</p><div class="modes"></div>'+
      '<div class="model" aria-live="polite"></div>';
    const controls = root.querySelector('.modes');
    for (const label of choices) {
      const button = document.createElement('button');
      button.textContent = label;
      controls.append(button);
    }
    return [Array.from(controls.children), root.querySelector('.model')];
  }
  function select(buttons, i) {
    buttons.forEach((b,j) => b.setAttribute('aria-pressed', String(i === j)));
  }
  function publish() {
    const [buttons, view] = setup('实验 · 补齐一条同步链',
      '固定读取到 true，切换写入、读取与价格类型。假设没有其他同步。',
      ['写端 release','读端 acquire','价格改用原子']);
    const on = [true, true, false];
    function draw() {
      buttons.forEach((b,i) => b.setAttribute('aria-pressed', String(on[i])));
      const [release, acquire, atomic] = on, ok = release && acquire;
      const verdict = ok ? '保证读到 42' : atomic ? '允许读到 0 或 42' : '数据竞争 · 未定义行为';
      const why = ok ? '两端配对，普通或原子的价格访问都有 happens-before。' :
        atomic ? '价格用 relaxed 读写，消除了数据竞争，但标志没有传递这次价格更新。' :
        '标志读到了 true，却缺少同步边。普通价格的读写没有顺序保证。';
      view.innerHTML = '<div class="path"><span>写价格 42<br>store · '+(release?'release':'relaxed')+
        '</span><b>'+(ok?'同步 →':'缺边')+'</b><span>load · '+(acquire?'acquire':'relaxed')+
        '<br>读取价格</span></div><strong class="verdict">'+verdict+'</strong>'+why;
    }
    buttons.forEach((b,i) => b.onclick=()=>{on[i]=!on[i];draw()});
    draw();
  }
  function buffer() {
    const [buttons, view] = setup('实验 · 哪些读数能同时出现？',
      '选择两个线程共同使用的写 / 读顺序。每格显示一组 (r1, r2) 的标准允许性。',
      ['relaxed / relaxed','release / acquire','全部 seq_cst']);
    function draw(mode) {
      select(buttons,mode);
      view.innerHTML='<div class="outcomes">'+['0, 0','0, 1','1, 0','1, 1'].map((p,j)=>{
        const blocked = mode===2 && j===0;
        return '<span class="'+(blocked?'blocked':'')+'">('+p+')　'+(blocked?'禁止':'允许')+'</span>';
      }).join('')+'</div><strong class="verdict">'+(mode===2?'双零要求出现顺序环':'双零有合法解释')+
        '</strong>'+['每个对象各自满足一致性，没有跨对象总序要求。',
          '若两次都读初始值，就没有一次读自对方的发布。两对操作没有形成跨线程同步。',
          '在 SC 总序中，写 x 要先于读 y，读 y 又要先于写 y。对称地，写 y 要先于写 x，矛盾。'][mode];
    }
    buttons.forEach((b,i)=>b.onclick=()=>draw(i));
    draw(1);
  }
  function timeline(title, intro, cases) {
    const [choices, view] = setup(title,intro,cases.map(c=>c[0]));
    const nav = document.createElement('div');
    nav.innerHTML = '<button id="prev">上一步</button><button id="next">下一步</button><button id="again">重置</button>';
    root.append(nav);
    const [prev,next,again]=nav.children;
    let mode=0, step=0;
    function draw() {
      select(choices,mode);
      const [,left,right,steps]=cases[mode];
      const [a,b,event]=steps[step];
      view.innerHTML='<div class="states"><div>'+left+'<strong>'+a+'</strong></div><div>'+right+
        '<strong>'+b+'</strong></div></div><p><b>'+step+' / '+(steps.length-1)+'</b>　'+event+'</p>';
      prev.disabled=step===0;
      next.disabled=step===steps.length-1;
    }
    choices.forEach((b,i)=>b.onclick=()=>{mode=i;step=0;draw()});
    prev.onclick=()=>{--step;draw()};
    next.onclick=()=>{++step;draw()};
    again.onclick=()=>{step=0;draw()};
    draw();
  }
  const empty = ['持有头锁','尚未入队','C 检查到空并释放尾锁，仍持有头锁。'];
  const push = ['尚未入睡','队列有 1 项','P 取得尾锁，填入任务后释放尾锁。'];
  const balance = ['100 + 0','尚未读取','A 有 100，B 有 0。两者属于不同桶。'];
  switch(root.dataset.experiment) {
    case 'publish': publish(); break;
    case 'buffer': buffer(); break;
    case 'wake':
      timeline('实验 · 把入队放在检查与等待之间','单个消费者 C，单个生产者 P。切换方案后逐步执行同一段交错。',[
        ['直接通知','消费者 C','生产者 P',[empty,push,
          ['尚未入睡','已通知','P 立即通知。等待集合还是空的。'],
          ['等待中','不再有操作','C 释放头锁并睡眠。任务仍在队列里，C 可能一直等下去。']]],
        ['先交接头锁','消费者 C','生产者 P',[empty,push,
          ['持有头锁','等头锁','P 尝试拿头锁，被 C 挡住，尚不能通知。'],
          ['进入等待','通过头锁','C 原子地释放头锁并进入等待。P 取得并释放头锁。'],
          ['被唤醒','已通知','P 通知 C，C 重新获取头锁，检查时发现任务。'],
          ['取走任务','队列已空','C 从头部摘下这一个节点。']]]
      ]); break;
    case 'snapshot':
      timeline('实验 · 账户总额到底是多少？','一次转账把 A 的 100 全部转给 B。写者始终同时持有两把写锁。',[
        ['先读 A','真实余额 A + B','读者记录',[balance,
          ['100 + 0','A = 100','读 A 后放开第一把锁。'],
          ['0 + 100','A = 100','转账完成，两个余额已经一起改变。'],
          ['0 + 100','合计 200','读到 B = 100。旧 A 和新 B 被重复计算。']]],
        ['先读 B','真实余额 A + B','读者记录',[balance,
          ['100 + 0','B = 0','读 B 后放开第一把锁。'],
          ['0 + 100','B = 0','转账完成。'],
          ['0 + 100','合计 0','读到 A = 0。旧 B 和新 A 都没有这笔钱。']]],
        ['保留两把锁','真实余额 A + B','读者记录',[balance,
          ['100 + 0','已锁 A、B','按桶编号递增获取读锁，复制 A = 100。'],
          ['100 + 0','合计 100','写者不能取得两把独占锁。读者复制 B = 0 后释放读锁。'],
          ['0 + 100','合计 100','现在转账才能完成，快照对应转账之前的完整状态。']]]
      ]); break;
  }
})();
