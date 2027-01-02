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
    const [buttons, view] = setup('实验 · 看到 ready 为真，可以读价格了吗？',
      '假设这次确实读到了 true，两个线程没有其他同步。点一下按钮，取消 release 或 acquire，看看只用 relaxed 会怎样。',
      ['写端 release','读端 acquire','价格改用原子']);
    const on = [true, true, false];
    function draw() {
      buttons.forEach((b,i) => b.setAttribute('aria-pressed', String(on[i])));
      const [release, acquire, atomic] = on, ok = release && acquire;
      const verdict = ok ? '保证读到 42' : atomic ? '允许读到 0 或 42' : '数据竞争 · 未定义行为';
      const why = ok ? '读到的 true 就是这次 release 写的。行情线程先写好价格，交易线程才去读。' :
        atomic ? '把价格也改为原子变量，两次访问就没有了数据竞争。但看到新标志，仍可能读到旧价格。' :
        '读到了 true，可两个线程没有通过标志建立同步。普通整数的读写发生了数据竞争。';
      view.innerHTML = '<div class="path"><span>写价格 42<br>store · '+(release?'release':'relaxed')+
        '</span><b>'+(ok?'同步 →':'未同步')+'</b><span>load · '+(acquire?'acquire':'relaxed')+
        '<br>读取价格</span></div><strong class="verdict">'+verdict+'</strong>'+why;
    }
    buttons.forEach((b,i) => b.onclick=()=>{on[i]=!on[i];draw()});
    draw();
  }
  function buffer() {
    const [buttons, view] = setup('实验 · 哪些读数能同时出现？',
      '两个线程都先写 1，再读对方的值。选一组内存序，看看哪些读数组合符合 C++ 的规则。',
      ['relaxed / relaxed','release / acquire','全部 seq_cst']);
    function draw(mode) {
      select(buttons,mode);
      view.innerHTML='<div class="outcomes">'+['0, 0','0, 1','1, 0','1, 1'].map((p,j)=>{
        const blocked = mode===2 && j===0;
        return '<span class="'+(blocked?'blocked':'')+'">('+p+')　'+(blocked?'禁止':'允许')+'</span>';
      }).join('')+'</div><strong class="verdict">'+(mode===2?'不可能都读到 0':'两人都可能读到 0')+
        '</strong>'+['x 和 y 各有自己的修改顺序，两边都可能读到对方的初值。',
          '如果都读到了初值，就没有人读到对方用 release 写的 1，这两次读取也就没有和对方同步。',
          '要同时读到 0，写 x 得排在写 y 前面，写 y 又得排在写 x 前面。四步无法排成同一个顺序。'][mode];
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
  const empty = ['拿着头锁','还没入队','C 发现队列是空的。它刚放开尾锁，头锁还在手里。'];
  const push = ['还没睡下','队列有 1 项','P 拿到尾锁，放进一条消息，又放开尾锁。'];
  const balance = ['100 + 0','尚未读取','A 有 100，B 有 0。两者属于不同桶。'];
  switch(root.dataset.experiment) {
    case 'publish': publish(); break;
    case 'buffer': buffer(); break;
    case 'wake':
      timeline('实验 · 消息到了，为什么没醒？','消费者 C 刚看完队列，生产者 P 就放进一条消息。试试先拿一次头锁再通知，会有什么不同。',[
        ['直接通知','消费者 C','生产者 P',[empty,push,
          ['还没睡下','已通知','P 发完了通知。这时还没有人在等。'],
          ['等待中','不再有操作','C 释放头锁并睡眠。任务仍在队列里，C 可能一直等下去。']]],
        ['先拿一次头锁','消费者 C','生产者 P',[empty,push,
          ['拿着头锁','等头锁','头锁还在 C 手中。P 拿不到头锁，暂时还不能发通知。'],
          ['进入等待','已放开头锁','C 放开头锁，同时进入等待。P 这才拿到头锁，随即放开。'],
          ['被唤醒','已通知','P 通知 C，C 重新获取头锁，检查时发现任务。'],
          ['取走任务','队列已空','C 从队首摘下节点，取走了这条消息。']]]
      ]); break;
    case 'snapshot':
      timeline('实验 · 账户总额到底是多少？','从 A 向 B 转 100 元。转账时同时锁住两个账户。对账时，试试先查 A 和先查 B。',[
        ['先读 A','真实余额 A + B','读者记录',[balance,
          ['100 + 0','A = 100','读 A 后放开第一把锁。'],
          ['0 + 100','A = 100','转账完成，两个余额已经一起改变。'],
          ['0 + 100','合计 200','又读到 B 有 100 元。同一笔钱在 A 和 B 各算了一次。']]],
        ['先读 B','真实余额 A + B','读者记录',[balance,
          ['100 + 0','B = 0','读 B 后放开第一把锁。'],
          ['0 + 100','B = 0','转账完成。'],
          ['0 + 100','合计 0','又读到 A 是 0 元。这一次，两个账户都没算进这笔钱。']]],
        ['保留两把锁','真实余额 A + B','读者记录',[balance,
          ['100 + 0','已锁 A、B','按桶号从小到大拿到两把读锁，先读出 A 有 100 元。'],
          ['100 + 0','合计 100','转账还得等。对账线程查完 B 的 0 元，才放开两把锁。'],
          ['0 + 100','合计 100','现在才轮到转账。刚才记下的两个余额都来自转账之前。']]]
      ]); break;
  }
})();
