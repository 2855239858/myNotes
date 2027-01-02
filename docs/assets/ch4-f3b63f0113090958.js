(() => {
  const id = key => document.getElementById(key);
  if (id('waitlab')) {
    const runs = [
      [
        ['持锁检查','尚未写入','消费者发现队列为空。'],
        ['释放锁并等待','可以加锁','消费者交出锁，同时进入等待。生产者没法在这两步之间抢先发完通知。'],
        ['等待中','放入 1 条消息','生产者拿到同一把锁，往队列放了一条消息。'],
        ['等着重新加锁','解锁并通知','消费者醒了。还得先拿回锁，才能看队列。'],
        ['取走 1 条消息','完成','消费者拿回锁，再查一遍。消息还在，可以取走。']
      ],
      [
        ['刚看到 false','还没写','这次改用原子标志。生产者写标志时不再拿消费者用的那把锁。'],
        ['还没开始等','写 true 并通知','消费者还没睡下。没人收到这次通知，条件变量也不会把它存下来。'],
        ['正在等','不再通知','消费者现在才睡下。标志明明已经为真，它却可能一直等下去。']
      ],
      [
        ['A、B 都在等待','队列为空','两人都等待队列非空。'],
        ['A、B 都醒了','放入 1 条并广播','两个人都收到了通知，可队列里只有一条消息。'],
        ['A 先获得锁','队列变空','A 取走了唯一的任务，然后解锁。'],
        ['B 重新检查','队列为空','B 确实收到了通知。可等它拿到锁，唯一的消息已经被 A 取走了。']
      ]
    ];
    let mode = 0, step = 0;
    function draw() {
      const steps = runs[mode], [reader, writer, text] = steps[step];
      id('reader').textContent = reader;
      id('writer').textContent = writer;
      id('event').textContent = (step+1) + ' / ' + steps.length + '　' + text;
      id('back').disabled = step === 0;
      id('next').disabled = step === steps.length - 1;
      document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', Number(b.dataset.mode) === mode));
    }
    document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => {
      mode = Number(b.dataset.mode);
      step = 0;
      draw();
    });
    id('back').onclick = () => {step--;draw()};
    id('next').onclick = () => {step++;draw()};
    id('again').onclick = () => {step = 0;draw()};
    draw();
  }
  if (id('budgetlab')) {
    function draw() {
      const t = +id('limit').value, n = +id('count').value;
      id('limitVal').value = t + ' ms';
      id('countVal').value = n + ' 次';
      const late = t*n/(n+1);
      const ticks = Array.from({length:n},(_,i)=>'<i style="left:'+50*(i+1)/(n+1)+'%"></i>').join('');
      const row = (name, end) => '<div class="duration">'+name+'<strong>'+Number(end.toFixed(1))+' ms</strong><div class="track"><div style="width:'+50*end/t+'%"></div>'+ticks+'</div></div>';
      id('chart').innerHTML = row('固定截止点',t)+row('每次重新计时',t+late)+'<strong>额外等待 '+Number(late.toFixed(1))+' ms</strong>';
    }
    id('budgetlab').oninput = draw;
    id('again').onclick = () => { id('limit').value=100; id('count').value=3;draw() };
    draw();
  }
})();
