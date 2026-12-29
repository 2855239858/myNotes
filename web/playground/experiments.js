/* One-factor trials. Preserve the exact workload and all parameters except
 * the explicitly selected number. Never normalize another setting implicitly. */
(() => {
  'use strict';
  const L=globalThis.DesignLab;
  function dimensions(d,id) {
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
      return list;
    }
    if(L.familyOf(n)==='db') {
      const scans=p.scan<=1?[0,.1,.5,1,2]:p.scan<=5?[0,1,2,3,5]:[0,1,5,10,25,50];
      add('scan','全表扫描','%',scans,100-p.write);
      add('write','写入更新','%',[0,10,25,50,100],100-p.scan);
      add('refs','关联对象数','个',[0,1,2,4,8]);
      add('identityHit','上下文命中率','%',[0,50,80,95,100]);
      if(p.write) {
        add('hot',n.type==='sqlite'?'写入串行比例':'热点写入占比','%',[0,10,25,50,100]);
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
    add('copies','实例数','台',[1,2,3,4,8]);
    add('lanes','每实例并发','');
    add('ms',L.familyOf(n)==='db'?'点查耗时':'本地处理耗时','ms');
    add('queue','等待上限','条',[0,50,250,1000,5000]);
    add('cold','冷启动比例','%',[0,1,5,10,20]);
    add('cv','耗时变异系数','%',[0,25,50,100,150]);
    if(p.fault!=='off')add('down','故障时长','秒',[1,3,5,10,15]);
    return list;
  }
  function compare(input,{id,key,values},report=()=>{}) {
    const d=L.validate(input);
    const axis=dimensions(d,id).find(a=>a.key===key);
    L.assert(axis,'请选择可以比较的参数');
    const p=d.nodes.find(n=>n.id===id)?.p||d.edges.find(e=>e.id===id);
    L.assert(Array.isArray(values)&&values.length<=7,'最多输入 7 档');
    const levels=[...new Set([axis.current,...values])].sort((a,b)=>a-b);
    L.assert(levels.length>=2&&levels.length<=7,'含当前值在内，请比较 2 至 7 个不同取值。');
    for(const v of levels) {
      L.assert(Number.isFinite(v)&&v>=axis.min&&v<=axis.max&&(!axis.integer||Number.isInteger(v)),
        axis.title+' 应在 '+axis.min+' 至 '+axis.max+' 之间'+(axis.integer?'且为整数。':'。'));
    }
    return levels.map(value=>{
      p[key]=value;
      const a=L.analyze(d);
      const r=L.simulate(d,{trace:false});
      const b=a.bottleneck;
      const row={value,current:value===axis.current,throughput:r.throughput,p95:r.p95,sent:r.sent,ok:r.ok,
        failed:r.failed,open:r.open,loss:r.loss,peak:r.openPeak,cap:b.cap,name:b.name,kind:b.kind,
        background:r.background};
      report(row);
      return row;
    });
  }
  Object.assign(L,{dimensions,compare});
})();
