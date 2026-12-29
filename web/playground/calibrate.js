// Convert per-process counter deltas, never an end-to-end percentile.
function calibrationDialog(id){
  const n=getNode(id),app=L.familyOf(n)==='app',original=L.tune(n);
  const item=(key,title,unit,limits=[0,1e12,1])=>formNumber(key,title,unit,'',limits,{optional:key!=='count'});
  const base=L.cost(n,1,original).cpu*(original.shards||1);
  const val=(k,v)=>pretty(v,6)+' '+({cpuPct:'%',rss:'MiB',ioKiB:'KiB',ioOps:'次',ms:'ms'})[k];
  openSheet('calibrate','实测校准 · '+n.name,`<form id="measure-form">
    <p>在低负载下测一个实例，用同一时间窗口内的增量。每次调用指到达此组件的工作，入口请求可能访问它多次。留空的项目保持原值。</p>
    ${app?`<div class="tech-scenario"><p>可以先试一份实测样本。Node.js 处理 929 B 的订单 JSON，仅做解析与汇总。应用后业务会切到自定义逻辑，连线和流量保持原样。</p>
      <button class="plain" id="measure-example" type="button">填入 Node.js 样本</button></div>`:''}
    ${groupInputs('同一批调用',item('count','完成的调用次数','次',[1,1e12])+
      item('cpuSeconds','累计 CPU 时间','秒')+(app?item('localMs','本地平均处理时间','ms',L.ranges.ms):'')+
      item('rss','额外常驻内存','MiB',[0,1048576,1]),
      'CPU 填用户态与内核态时间之和，扣除无关后台进程。本地均值不含排队、网络与下游等待。'+
      '当前可分配给 CPU 的每次工作为 '+pretty(base,6)+' ms。内存只填本实例未单列的常驻部分，避免重复计入缓存与堆。')}
    ${groupInputs('额外磁盘开销',item('extraMiB','读写总量','MiB')+item('extraOps','读写操作总数','次',[0,1e12]),
      '只填未被模型计入的磁盘访问。扫描、临时文件、复制等已有预算，勿直接叠加设备总计。')}
    <div id="measure-preview" aria-live="polite"></div>
    <p class="tip">应用时仅保存换算后的参数。用第二段流量复验延迟和吞吐。${methodLink('校准方法与局限','measurement')}</p>
    <div class="sheet-buttons"><div class="form-error" role="alert"></div>
      <button class="plain" type="button" data-open-node="${id}">取消</button>
      <button class="solid" type="submit" disabled>应用校准</button></div>
  </form>`,true);
  const form=$('#measure-form'),error=form.querySelector('.form-error'),summary=$('#measure-preview');
  const submit=form.querySelector('[type=submit]');
  let next;
  function preview(){
    const sample={};
    for(const [key,v] of new FormData(form))if(v!=='')sample[key]=Number(v);
    next=null;submit.disabled=true;summary.innerHTML='';error.textContent='';
    if(!Object.keys(sample).length)return;
    try{
      const proposal=L.measuredVariant(design,id,sample),node=proposal.nodes.find(v=>v.id===id);
      const changes=[],values=L.tune(node);
      const rows=[['localMs','本地均值','ms'],['cpuSeconds','CPU 占比','cpuPct'],['rss','额外常驻','rss'],
        ['extraMiB','每次额外读写','ioKiB'],['extraOps','每次额外操作','ioOps']];
      for(const [field,title,key] of rows)if(sample[field]!=null){
        changes.push([title,val(key,key==='ms'?n.p.ms:original[key]),val(key,key==='ms'?node.p.ms:values[key])]);
      }
      const ms=values.cpuPct*L.cost(node,1,values).cpu*(values.shards||1)/100;
      summary.innerHTML=table(['校准项','当前','换算后'],changes)+
        `<p class="tip">按本轮业务组合，单次 CPU 用时约 ${pretty(ms,6)} ms。${sample.localMs!=null?'业务类型将改为自定义逻辑。':''}</p>`;
      next=proposal;submit.disabled=false;
    }catch(err){error.textContent=err.message;}
  }
  form.oninput=preview;
  if(app)$('#measure-example').onclick=()=>{
    form.reset();
    const {samples,batch}=serviceSample;
    const total=k=>samples.reduce((a,row)=>a+row[k],0);
    const data={count:batch*samples.length,cpuSeconds:batch*total('cpuUs')/1e6,
      localMs:total('elapsedUs')/samples.length/1000,rss:Math.max(...samples.map(v=>v.rssMiB))};
    for(const [k,v] of Object.entries(data))form.elements.namedItem(k).value=+v.toFixed(9);
    preview();
  };
  form.onsubmit=e=>{
    e.preventDefault();preview();
    if(next&&change(next,{selection:id,pane:'node'})){
      closeSheet();openNode(id,'usage');toast('已应用实测参数，可撤销。');
    }
  };
}
