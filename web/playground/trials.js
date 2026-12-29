/* Run the original graph at several settings before applying any change. */
function showTrials(id=selected) {
  if(modelIssues.length){toast(modelIssues[0],true);return;}
  const n=getNode(id),edge=getEdge(id),h=hostById(id);
  if(!n&&!edge&&!h)return;
  const title=h?h.name:n?n.name:getNode(edge.from).name+' → '+getNode(edge.to).name;
  const list=L.dimensions(design,id);
  stopPlay();cancelRun();
  openSheet('trials','参数对比 · '+title,`
    <p>每次只改一个参数，沿用当前流量曲线、随机种子和故障计划。最多比较 7 档，自动包含当前值。</p>
    <form id="trial-form">
      <label>选择参数<select id="trial-choice">${list.map(a=>`<option value="${a.key}">${a.title}${a.unit?' ('+a.unit+')':''}</option>`).join('')}</select></label>
      <label>取值，用逗号分隔<input type="text" id="trial-values" maxlength="155" autocomplete="off" required></label>
      <button type="submit" class="solid" id="trial-go"></button>
    </form>
    <div id="trial-hint" class="tip"></div>
    <div id="trial-status" role="status"></div>
    <div id="trial-rows"></div>
    <p class="tip">柱长按各列最大值分别缩放。延迟只统计成功请求。零成功时 P95 留空，需结合未完成与失败一起判断。</p>
    <p class="tip">点击「应用」将对应值带回画布，保留已有基线。若尚无基线且当前模拟已完成，会先固定当前结果。</p>`,true);
  const form=$('#trial-form'),choice=$('#trial-choice'),values=$('#trial-values'),go=$('#trial-go');
  const target=$('#trial-rows'),status=$('#trial-status');
  let rows=[],axis,busy=false;
  function indicate(running,message) {
    busy=running;status.textContent=message;
    go.innerHTML=running?icon('stop')+'停止':icon('play')+'开始对比';
  }
  function clear() {
    cancelRun();
    rows=[];target.innerHTML='';
    indicate(false,'');
  }
  function draw() {
    const scale=key=>Math.max(1e-12,...rows.map(r=>r[key]||0));
    const bar=(key,label,r)=>`<span class="trial-cell trial-${key}"><em>${label}</em><i><b style="width:${100*(r[key]||0)/scale(key)}%"></b></i></span>`;
    target.innerHTML=`<div class="trial-row trial-head"><span>${axis.title}</span><span>成功 RPS</span><span>P95 延迟</span><span>失败及未完成</span><span>稳态上限 RPS</span><span></span></div>`+
      rows.map((r,i)=>`<div class="trial-row ${r.current?'trial-now':''}">
        <strong>${r.value}${axis.unit}</strong>
        ${bar('throughput',pretty(r.throughput),r)}${bar('p95',timeText(r.p95),r)}
        ${bar('loss',percent(r.loss,2),r)}
        <span class="trial-bound">${pretty(r.cap,1)}${hintsOn?'<small title="'+esc(r.name+' · '+r.kind)+'">'+esc(r.name)+'</small>':''}</span>
        ${r.current?'<span class="trial-current">当前</span>':`<button type="button" class="plain" data-use="${i}" aria-label="应用 ${axis.title} ${r.value}${axis.unit}">应用</button>`}
        <small>发出 ${pretty(r.sent)}　失败 ${pretty(r.failed)}　截止未完成 ${pretty(r.open)}　峰值未结算 ${pretty(r.peak)}　按时成功 ${pretty(r.timely)}${r.oom?'　OOM '+r.oom+' 次':''}${hintsOn?'　·　'+esc(r.name)+' '+r.kind:''}
        ${r.background.enabled?'<br>后台入队 '+pretty(r.background.published)+'　最高在途 '+pretty(r.background.peak)+'　最慢确认 '+(r.background.acked?timeText(r.background.worstDelay):'—')+'　重试耗尽 '+pretty(r.background.failed)+'　未确认 '+pretty(r.background.pending):''}</small>
      </div>`).join('');
  }
  function run() {
    clear();
    const levels=values.value.trim().split(/[\s,，;；]+/).filter(Boolean).map(Number);
    const total=new Set([...levels,axis.current]).size;
    indicate(true,'正在模拟…');
    runJob('compare',{id,key:axis.key,values:levels},data=>{
      rows=data;draw();
      indicate(false,'已完成 '+rows.length+' 档 · 当前值 '+axis.current+axis.unit+' · 种子 '+design.flow.seed);
    },message=>indicate(false,message),row=>{
      rows.push(row);draw();status.textContent='已完成 '+rows.length+' / '+total+' 档';
    });
  }
  choice.onchange=()=>{
    axis=list.find(a=>a.key===choice.value);
    const hints={kb:'0 KiB 表示沿用输入大小。',scanMs:'0 ms 表示按读量和带宽估算扫描时间。',prefetch:'预取为 0 表示不设预取上限，仍受未确认上限约束。'};
    $('#trial-hint').textContent=axis.min===0&&hints[axis.key]||'';
    values.value=axis.values.join(', ');
    run();
  };
  values.oninput=clear;
  form.onsubmit=e=>{
    e.preventDefault();
    if(busy){cancelRun();indicate(false,'本次对比已停止。');}
    else run();
  };
  target.onclick=e=>{
    const button=e.target.closest('[data-use]');
    if(!button)return;
    const row=rows[+button.dataset.use];
    cancelRun();
    if(result&&!baseline)captureBaseline();
    closeSheet();change(L.applyAxis(design,id,axis.key,row.value));
    toast('已应用 '+axis.title+' '+row.value+axis.unit+'，可撤销');
  };
  choice.onchange();
}
