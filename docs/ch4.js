(() => {
  const id = key => document.getElementById(key);
  if (id('waitlab')) {
    const runs = [
      [
        ['持锁检查','尚未写入','消费者发现队列为空。'],
        ['释放锁并等待','可以获取锁','等待的第一阶段将解锁和进入等待原子地衔接。'],
        ['等待中','持锁写入 1 条','生产者在同一把锁的保护下改变状态。'],
        ['等待重新加锁','解锁并通知','被唤醒时，消费者还不能直接访问队列。'],
        ['持锁取走 1 条','完成','重新检查发现非空，本次等待结束。']
      ],
      [
        ['检查到 false','尚未写入','反例改用原子标记，发布者不获取等待者的互斥量。'],
        ['尚未进入等待','写 true 并通知','此刻没有已阻塞的等待者，通知没有被保存。'],
        ['阻塞中','不再通知','现在才进入等待。即使标记为 true，也可能一直睡着。不能依赖虚假唤醒来补救。']
      ],
      [
        ['A、B 都在等待','队列为空','两人都等待队列非空。'],
        ['A、B 都被唤醒','放入 1 条并广播','通知不会把元素预留给某个线程。'],
        ['A 先获得锁','队列变空','A 取走了唯一的任务，然后解锁。'],
        ['B 重新检查','队列为空','B 的唤醒是真实通知造成的，但条件已不成立，必须继续等待。']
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
