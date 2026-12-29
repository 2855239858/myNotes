/* One-factor trials. Preserve the exact workload and all parameters except
 * the explicitly selected number. Never normalize another setting implicitly. */
(() => {
  'use strict';
  const L=globalThis.DesignLab;
  function additionalAxes(d,n,host) {
    const axes=[];
    function offer(key,title,unit,current,min,max,integer,candidates) {
      if(max<=min)return;
      const magnitude=current||1;
      const guesses=candidates||[.25,.5,1,2,4].map(v=>v*magnitude);
      const rounded=guesses.map(v=>Math.max(min,Math.min(max,integer?Math.round(v):Number(v.toPrecision(6)))));
      const values=[...new Set([current,...rounded])].sort((a,b)=>a-b);
      if(values.length>=2)axes.push({key,title,unit,current,min,max,integer,values});
    }
    if(n){
      const cfg=L.tune(n);
      for(const [k,v] of Object.entries(L.fields(n)))if(!v.options){
        let {min,max}=v;
        if(n.type==='minio'&&k==='parity')max=Math.floor(cfg.drives/2);
        if(n.type==='minio'&&k==='drives')min=Math.max(min,2*cfg.parity);
        const defaults={cpuPct:[10,25,50,75,100],rss:[0,64,128,256,512],activeMB:[0,128,256,512],
          ioOps:[0,.1,.5,1,2],workKB:[0,16,128,512,1024],sortMB:[0,2,4,8,16],volume:[0,128,512,1024]};
        offer('tune.'+k,v.name,v.unit,cfg[k],min,max,v.integer,defaults[k]);
      }
    }
    if(host) {
      const {kind}=host;
      const opts={};
      if(L.metal(kind))Object.assign(opts,{
        cores:['每台 vCPU','核',[1,2,4,8,16]],ram:['主机内存','MiB'],units:['主机数量','台',[1,2,3,4,6]],
        diskMB:['磁盘带宽','MiB/s'],iops:['磁盘 IOPS',''],nic:['网卡带宽','Mbit/s'],storage:['磁盘容量','GiB'],files:['描述符上限','']});
      if(kind!=='server')Object.assign(opts,{
        min:['最小实例数','',[0,1,2,4,8]],max:['实例上限',''],boot:['启动时间','ms',[0,50,200,500,1000]],cool:['缩容等待','秒'],podRAM:['实例内存','MiB']});
      if(L.pod(kind))opts.podCPU=['实例 CPU','核',[.25,.5,1,1.5,2]];
      if(kind==='run')opts.concurrency=['容器并发上限',''];
      if(kind==='keda')opts.backlog=['目标未确认量','条'];
      if(['run','keda','hpa'].includes(kind))opts.period=['采样间隔','秒'];
      if(['run','hpa'].includes(kind))opts.target=['目标利用率','%',[30,50,60,75,90]];
      for(const [k,[title,unit,candidates]] of Object.entries(opts)){
        let [min,max,decimal]=L.hostLimits[k];
        if(k==='min'){min=kind==='hpa'?1:0;max=host.max;}
        if(k==='max')min=Math.max(1,host.min);
        if(k==='units'){
          min=Math.max(1,host.victim);
          max=Math.min(max,512-d.hosts.filter(h=>h.id!==host.id&&L.metal(h.kind)).reduce((v,h)=>v+h.units,0));
        }
        if(k==='ram')min=host.reserve+1;
        if(k==='podRAM'&&kind==='lambda'){min=128;max=10240;}
        if(k==='podRAM'&&kind==='run')[min,max]=L.runRam[host.podCPU];
        offer(k,title,unit,host[k],min,max,!decimal,candidates);
      }
    }
    return axes;
  }
  function applyAxis(input,id,key,value){
    const d=L.validate(input),n=d.nodes.find(v=>v.id===id),h=d.hosts?.find(v=>v.id===id);
    const axis=dimensions(d,id).find(a=>a.key===key);
    L.assert(axis,'该参数与当前设计不匹配');
    if(key.startsWith('tune.'))(n.tune??={})[key.slice(5)]=value;
    else (h||n?.p||d.edges.find(e=>e.id===id))[key]=value;
    return L.validate(d);
  }
  function dimensions(d,id) {
    const h=d.hosts?.find(v=>v.id===id);
    if(h)return additionalAxes(d,null,h);
    const n=d.nodes.find(v=>v.id===id),p=n?.p||d.edges.find(v=>v.id===id);
    L.assert(p,'找不到选中的组件或连线');
    const list=[];
    function add(key,title,unit='',points=null,upper=Infinity) {
      if(!L.own(p,key))return;
      const [min,ceiling,step=1]=L.ranges[key],max=Math.min(ceiling,upper);
      if(max<=min)return;
      const current=p[key],scale=current||1;
      const series=points||[.25,.5,1,2,4].map(m=>m*scale);
      const guesses=series.map(x=>step===1?Math.round(x):Number(x.toPrecision(5)))
        .map(x=>Math.min(max,Math.max(min,x)));
      const values=[...new Set([current,...guesses])].sort((a,b)=>a-b);
      if(values.length<2) values.push(current===min?max:min);
      list.push({key,title,unit,current,min,max,integer:step===1,values});
    }
    if(!n) {
      add('mbps','可用带宽','Mbit/s');
      add('delay','额外网络延迟','ms',[0,.5,2,10,50]);
      add('calls','每次调用次数','次',[1,2,4,8]);
      add('kb','单条大小','KiB',[0,.5,2,8,64]);
      return list;
    }
    if(L.isSource(n)) {
      if(d.flow.mode!=='trace'||d.nodes.filter(L.isSource).length>1)
        add('rps',d.flow.mode==='trace'?'入口权重':'基础请求率',d.flow.mode==='trace'?'':'RPS');
      add('kb','单条大小','KiB');
      return list.concat(additionalAxes(d,n));
    }
    if(L.familyOf(n)==='db') {
      const scans=p.scan<=1?[0,.1,.5,1,2]:p.scan<=5?[0,1,2,3,5]:[0,1,5,10,25,50];
      add('scan','全表扫描','%',scans,100-p.write);
      add('write','写入更新','%',[0,10,25,50,100],100-p.scan);
      add('refs','关联对象数','个',[0,1,2,4,8]);
      add('identityHit','上下文命中率','%',[0,50,80,95,100]);
      if(p.write) {
        if(n.type!=='sqlite')add('hot','热点写入占比','%',[0,10,25,50,100]);
        add('writeMs','单次写入','ms');
      }
      if(p.scanMs)add('scanMs','扫描均值','ms');
    }
    add('hit','缓存命中率','%',[0,50,80,90,95,99]);
    add('partitions','分区数','',[1,2,4,8,16]);
    add('consumers','消费者数','',[1,2,4,8,16]);
    add('prefetch','每消费者预取','条',[1,2,4,8,16]);
    add('buffer','未确认上限','条');
    add('keep','输出比例','%',[5,10,25,50,100]);
    add('windowMs','窗口长度','ms',[0,10,50,100,500]);
    if(!p.scanMs) {add('rows','扫描行数','行');add('readMB','单实例带宽','MiB/s');}
    add('units','工作量','倍',[1,2,4,8]);
    const env=L.effective(d,n);
    if(!env||env.kind==='server')add('copies',L.managed.has(n.type)?'逻辑分片数':'实例数','',[1,2,4,8]);
    if(env?.kind!=='lambda'&&n.type!=='redis')add('lanes','每实例并发','');
    add('ms',L.familyOf(n)==='db'?'点查耗时':'本地处理耗时','ms');
    add('queue','等待上限','条',[0,50,250,1000,5000]);

    add('cv','耗时变异系数','%',[0,25,50,100,150]);
    if(p.fault!=='off')add('down','故障时长','秒',[1,3,5,10,15]);
    return list.concat(additionalAxes(d,n));
  }
  function compare(input,{id,key,values},report=()=>{}) {
    const d=L.validate(input);
    const axis=dimensions(d,id).find(a=>a.key===key);
    L.assert(axis,'请选择可以比较的参数');
    L.assert(Array.isArray(values)&&values.length<=7,'最多输入 7 档');
    const levels=[...new Set([axis.current,...values])].sort((a,b)=>a-b);
    L.assert(levels.length>=2&&levels.length<=7,'含当前值在内，请比较 2 至 7 个不同取值。');
    for(const v of levels) {
      L.assert(Number.isFinite(v)&&v>=axis.min&&v<=axis.max&&(!axis.integer||Number.isInteger(v)),
        axis.title+' 应在 '+axis.min+' 至 '+axis.max+' 之间'+(axis.integer?'且为整数。':'。'));
    }
    return levels.map(value=>{
      const sample=applyAxis(d,id,key,value),a=L.analyze(sample);
      const r=L.simulate(sample,{trace:false,light:true});
      const b=a.bottleneck;
      const row={value,current:value===axis.current,throughput:r.throughput,p95:r.p95,sent:r.sent,ok:r.ok,
        failed:r.failed,open:r.open,loss:r.loss,peak:r.openPeak,cap:b.cap,name:b.name,kind:b.kind,
        background:r.background,timely:r.timely,oom:r.resources.hosts.reduce((v,m)=>v+m.oom,0)};
      report(row);
      return row;
    });
  }
  Object.assign(L,{dimensions,compare,applyAxis});
})();
