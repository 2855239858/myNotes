(() => {
  const root = document.querySelector('.case-interactive');
  const stages = [
    ['部分成交', '总量一直是 100。两个线程同时看到 60 股可成交，能否各发一条撤单？先试着把“检查”和“登记”画在同一个临界区中。', 3, '第三章 · 接纳边界'],
    ['待撤', '本地登记了 R1，重复请求不能再占一次名额。交易场所还没有确认，剩余 60 股仍有机会成交。', 3, '第三章 · 共享状态'],
    ['待撤', '又有 15 股成交，待撤标记仍在。此时若确认撤单，最多只会撤销 45 股。下一步想一想，等待超时会改变这个数字吗？', 4, '第四章 · 等待协议'],
    ['待撤', '定时器先取得完成权，调用方只收到一次超时。没有证据表明撤单失败，也不能把余量直接清零。还要保留 R1 的业务关联。', 4, '第四章 · 截止时间'],
    ['已撤销', '有效确认已核验并提交，45 股从仍有效转入已撤销。等待结果仍是超时。下一步要把一致的终态交给监控线程。', 5, '第五章 · 一致视图']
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
