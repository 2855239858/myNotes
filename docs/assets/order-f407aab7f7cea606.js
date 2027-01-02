(() => {
  const root = document.querySelector('.case-interactive');
  const stages = [
    ['部分成交', '还有 60 股能成交。假设两个线程收到了客户重复提交的撤单，怎么让它们只发一条指令？', 3, '第三章 · 重复撤单'],
    ['待撤', '网关已登记 R1，再收到相同请求也不会重复发送。交易场所还没答复，这 60 股仍然可以成交。', 3, '第三章 · 共享状态'],
    ['待撤', '又成交了 15 股，现在最多只能撤掉 45 股。如果客户这时等到超时，这个数字会变吗？', 4, '第四章 · 等待答复'],
    ['待撤', '客户拿到的是超时结果。网关还不知道撤单有没有成功，订单上要留着 R1，才能认出稍后送来的答复。', 4, '第四章 · 等待超时'],
    ['已撤销', '网关核对了 R1 的确认，把剩余 45 股记为已撤销。客户上次看到的超时结果没有改变。现在刷新页面，怎样让三列数字对得上？', 5, '第五章 · 读一份快照']
  ];
  // The fallback ledger and the interactive view share one set of quantities.
  const ledger = [...document.querySelectorAll('.event-notes tbody tr')];
  const choices = [...root.querySelectorAll('[data-step]')];
  const next = root.querySelector('#event-next');
  const back = root.querySelector('#event-back');
  const link = root.querySelector('#case-reading');
  let current = 0;
  function show(step) {
    current = step;
    const [, done, live, cancelled, caller] = [...ledger[step].cells].map(c => c.textContent);
    const [state, explain, chapter, label] = stages[step];
    const quantities = [done, live, cancelled];
    choices.forEach((b,i) => b.setAttribute('aria-pressed', String(i === step)));
    root.querySelectorAll('.balance i').forEach((bar,i) => bar.style.width = quantities[i]+'%');
    root.querySelectorAll('.balance-text b').forEach((v,i) => v.textContent = quantities[i]);
    root.querySelectorAll('.observations strong').forEach((v,i) => v.textContent = [state,caller][i]);
    root.querySelector('#explanation').textContent = explain;
    back.disabled = !step;
    next.textContent = step === stages.length-1 ? '从头推演' : '下一步';
    link.href = 'chapter'+chapter+'.html';
    link.textContent = label+' →';
  }
  choices.forEach((b,i) => b.onclick=()=>show(i));
  back.onclick=()=>show(Math.max(0, current-1));
  next.onclick=()=>show((current+1)%stages.length);
  show(0);
  root.hidden=false;
})();
