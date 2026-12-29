// node --test tests/playground.test.cjs   (no packages required)
const test=require('node:test');
const assert=require('node:assert/strict');
require('../web/playground/model.js');
require('../web/playground/traits.js');
require('../web/playground/deployment.js');
require('../web/playground/hardware.js');
require('../web/playground/decisions.js');
require('../web/playground/activities.js');
require('../web/playground/experiments.js');
require('../web/playground/engine.js');
const L=globalThis.DesignLab;
const close=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps, a+' vs '+b);
function small(...types) {
  const d=L.example('empty');
  Object.assign(d.flow,{mode:'steady',seconds:2,drain:3,arrival:'fixed'});
  d.nodes=[L.makeNode('s','http',0,0,'',{rps:10,kb:1})];
  for (const type of types) {
    const id='n'+d.nodes.length;
    d.edges.push(L.makeEdge('e'+d.edges.length,d.nodes.at(-1).id,id,{delay:1,mbps:8192}));
    d.nodes.push(L.makeNode(id,type,1,1,'',{ms:2,cv:0,copies:1,lanes:1}));
  }
  return d;
}
function check(d) {
  const r=L.simulate(d);
  assert.equal(r.sent,r.ok+r.failed+r.open);
  for(const k of ['ok','failed','sent']) assert.equal(r[k],r.timeline.reduce((sum,b)=>sum+b[k],0));
  assert.equal(r.timeline.at(-1).open,r.open);
  for(const n of d.nodes) {
    const s=r.nodes[n.id];
    assert.ok(s.usage>=0&&s.peakUsage<=1+1e-8);
    assert.equal(s.arrived,s.timeline.reduce((sum,b)=>sum+b.in,0));
    if (L.isBroker(n)) assert.equal(s.published,s.acked+s.exhausted+s.depth);
  }
  return r;
}
test('all editable presets round-trip, no workload-dependent randomness in arrivals',()=>{
  for(const key of Object.keys(L.examples)) {
    const d=L.example(key);
    assert.deepEqual(L.validate(JSON.parse(JSON.stringify(d))),d);
    if (key!=='empty') check(d);
    else assert.throws(()=>L.simulate(d),/流量源/);
  }
  for(const type of Object.keys(L.catalog)) {
    const d=L.example('empty');d.nodes=[L.makeNode('node',type,0,0)];
    assert.deepEqual(L.validate(d),d);
  }
});
test('SQLite operation defaults match measured single-connection costs and mix',()=>{
  const sample=require('../web/playground/sqlite-sample.json');
  const d=L.example('sqlite'),db=d.nodes[1],{measurements:m}=sample;
  assert.equal(db.p.ms,m.point.meanMs);
  assert.equal(db.p.writeMs,m.write.meanMs);
  assert.equal(db.p.scanMs,m.scan.meanMs);
  assert.equal(db.p.rows,sample.rows);
  assert.equal(db.p.rowBytes,sample.payloadBytes);
  assert.equal(db.p.lanes,1);
  close(L.cost(db).ms,sample.predictedMixMs);
  const cap=L.analyze(d).bottleneck.cap;
  db.p.scan=.1;
  assert.ok(L.analyze(d).bottleneck.cap>cap*7);
});
test('unit conversion, repeatability, exact fixed arrivals and service times',()=>{
  const d=small('service','worker'),r=check(d);
  assert.equal(r.sent,20);assert.equal(r.ok,20);close(r.p95,6.002);close(r.throughput,10);
  assert.deepEqual(r,L.simulate(d));close(L.analyze(d).bottleneck.cap,500);
  d.nodes[1].p.hold=true;close(L.analyze(d).bottleneck.cap,1000/5.001);
});
test('each research link opens a valid experiment with one changed parameter',()=>{
  const cases=require('../web/playground/cases.json');
  assert.equal(new Set(cases.map(c=>c.url)).size,40);
  for (let i=1;i<=cases.length;i++) {
    const a=L.activity(i),before=L.validate(a.design),after=L.variant(before,a);
    assert.equal(Object.keys(a.overrides).length,1);
    assert.notDeepEqual(before,after);assert.deepEqual(before,a.design);
    const original=L.simulate(before,{trace:false}),changed=L.simulate(after,{trace:false});
    assert.notDeepEqual(original.timeline,changed.timeline,'case '+i);
  }
});
test('tracing is passive and preserves concurrent branches, SQL operations and queue release',()=>{
  const d=small('redis','mysql','rabbit','worker');
  Object.assign(d.nodes[1].p,{hit:0});Object.assign(d.nodes[2].p,{scan:100,write:0,scanMs:9});
  d.edges[2].from='s';
  const {traces,sampleLimit,...on}=check(d),{traces:offTraces,sampleLimit:offLimit,...off}=L.simulate(d,{trace:false});
  assert.deepEqual(on,off);assert.equal(offLimit,0);assert.ok(sampleLimit>0);
  const t=traces[0].scan;assert.equal(t.spans.length,4);
  close(t.spans[0].sent,t.spans[1].sent);
  assert.equal(t.spans[0].action,'未命中');
  assert.equal(t.spans.find(s=>s.node==='n2').action,'全表扫描');
  const queue=t.spans.find(s=>s.node==='n3');
  assert.ok(queue.release>=queue.finished&&queue.done>queue.release);
  close(t.end-t.begin,13.002);assert.equal(t.result,true);
});
test('arrival profiles and drain cutoff keep unfinished requests distinct from errors',()=>{
  const d=small('worker');
  Object.assign(d.flow,{mode:'spike',begin:1,length:1,factor:4});
  assert.deepEqual(check(d).timeline.map(b=>b.sent),[10,40]);
  d.flow.mode='ramp';assert.equal(check(d).sent,50);
  Object.assign(d.flow,{mode:'wave',length:2});assert.equal(check(d).sent,50);
  Object.assign(d.flow,{mode:'trace',trace:[0,30],drain:0});
  d.nodes[1].p.ms=2000;
  const r=check(d);assert.equal(r.open,30);assert.equal(r.failed,0);assert.equal(r.p95,null);
});
test('bounded backlog sheds overload, and adding capacity drains it',()=>{
  const d=small('worker');
  Object.assign(d.nodes[1].p,{ms:180,queue:0});
  let r=check(d);assert.equal(r.failed,10);assert.equal(r.nodes.n1.faults.full,10);
  d.nodes[1].p.copies=2;
  r=check(d);assert.equal(r.failed,0);close(r.p99,181.001);
  d.nodes[1].p.copies=1;d.nodes[1].p.queue=50;
  r=check(d);assert.equal(r.ok,20);assert.ok(r.drainMs>1500);assert.ok(r.nodes.n1.peakWait>=8);
});
test('parallel fan-out counts one root, serial calls add, split skips zero weight',()=>{
  const d=small('service','worker');
  d.edges[1].from='s';d.nodes[2].p.ms=7;
  let r=check(d);close(r.p95,8.001);assert.equal(r.ok,20);
  d.nodes[0].p.policy='serial';close(check(d).p95,11.002);
  d.nodes[0].p.policy='split';d.edges[0].weight=0;r=check(d);
  assert.equal(r.nodes.n1.arrived,0);assert.equal(r.nodes.n2.arrived,20);
  d.edges[1].calls=3;d.nodes[2].p.lanes=4;r=check(d);
  assert.equal(r.ok,20);assert.equal(r.nodes.n2.arrived,60);close(r.p95,8.003);
  d.nodes[2].p.error=100;assert.equal(check(d).failed,20);
});
test('two sources merge without duplicating entries, fixed trace uses source weights',()=>{
  const d=small('service');d.nodes.push(L.makeNode('other','event',0,0,'',{rps:30}));
  d.edges.push(L.makeEdge('join','other','n1'));
  Object.assign(d.flow,{mode:'trace',trace:[20,40]});
  const r=check(d);assert.equal(r.sent,60);assert.equal(r.nodes.s.arrived,15);
  assert.equal(r.nodes.other.arrived,45);assert.equal(r.nodes.n1.arrived,60);
});
test('cache short-circuits and visits multiply across levels',()=>{
  const d=small('cdn','redis','mysql');
  d.nodes[1].p.hit=80;d.nodes[2].p.hit=80;
  close(L.analyze(d).stat.get('n3').ratio,.04);
  d.nodes[1].p.hit=100;
  const r=check(d);assert.equal(r.nodes.n3.arrived,0);assert.equal(r.nodes.n1.hits,20);
  d.nodes[1].p.hit=d.nodes[2].p.hit=0;
  assert.equal(check(d).nodes.n3.arrived,20);
});
test('rounding a tiny multi-source trace conserves each second and alternates sources',()=>{
  const d=small('service');d.nodes.push(L.makeNode('second','event',0,0,'',{rps:10}));
  d.edges.push(L.makeEdge('other','second','n1'));
  Object.assign(d.flow,{mode:'trace',seconds:4,trace:[1,1,1,1]});
  const r=check(d);assert.deepEqual(r.timeline.map(t=>t.sent),[1,1,1,1]);
  assert.equal(r.nodes.s.arrived,2);assert.equal(r.nodes.second.arrived,2);
});
test('a stopped synchronous parent cannot issue subsequent sequential calls',()=>{
  const d=small('service','worker','worker');
  d.nodes[0].p.rps=1;d.flow.seconds=1;d.edges[2].from='n1';
  Object.assign(d.nodes[1].p,{hold:true,policy:'serial',fault:'all',at:1,down:2});
  d.nodes[2].p.ms=600;
  const r=check(d);assert.equal(r.failed,1);assert.equal(r.nodes.n3.arrived,0);
});
test('zero-weight consumers cannot force delivery during downtime, buffer bounds Kafka',()=>{
  const d=small('kafka','worker','worker');
  Object.assign(d.nodes[1].p,{policy:'split',retries:0});
  Object.assign(d.nodes[2].p,{fault:'all',at:0,down:1});
  Object.assign(d.edges[2],{from:'n1',weight:0});
  const r=check(d);assert.equal(r.ok,20);assert.equal(r.nodes.n3.arrived,0);
  d.edges[2].weight=1;
  const healthy=check(d);assert.equal(healthy.ok,20);
  assert.equal(healthy.nodes.n2.timeline[0].in,0);assert.equal(healthy.nodes.n3.timeline[0].in,10);
  d.nodes[1].p.buffer=1;assert.equal(L.dispatchSlots(d.nodes[1]),1);
});
test('MySQL point / full scan / writes, bandwidth, measured override, hot lock, ObjectDB',()=>{
  const d=small('mysql'),p=d.nodes[1].p;
  Object.assign(p,{scan:0,write:0});close(check(d).p95,3.001);
  Object.assign(p,{scan:100,rows:1024,rowBytes:1024,readMB:20});
  let r=check(d);close(r.p95,53.001);assert.equal(r.nodes.n1.scans,20);
  p.scanMs=30;close(check(d).p95,31.001);close(L.analyze(d).bottleneck.cap,1000/30);
  Object.assign(p,{scan:0,write:100,hot:100,writeMs:6,lanes:32});
  r=check(d);assert.equal(r.nodes.n1.writes,20);close(L.analyze(d).bottleneck.cap,1000/6);
  const obj=small('objectdb');Object.assign(obj.nodes[1].p,{scan:0,write:0,refs:4,identityHit:50});
  close(check(obj).p95,7.001);
});
test('single replica loss, full outage, in-flight abort and slowdown are different',()=>{
  const d=small('service'),p=d.nodes[1].p;
  Object.assign(p,{fault:'all',at:1,down:1,ms:70,copies:2});
  let r=check(d);assert.equal(r.failed,11);assert.equal(r.nodes.n1.faults.crash,1);
  p.fault='one';assert.equal(check(d).failed,0);
  p.fault='slow';p.slow=2;r=check(d);assert.equal(r.failed,0);close(r.p95,141.001);
});
test('a failed replica relinquishes hot write reservations',()=>{
  const d=small('mysql');Object.assign(d.flow,{seconds:1,drain:2});d.nodes[0].p.rps=4;
  Object.assign(d.nodes[1].p,{copies:2,lanes:2,scan:0,write:100,hot:100,writeMs:1200,
    fault:'one',at:1,down:3});
  const r=check(d);assert.equal(r.ok,2);assert.equal(r.failed,2);close(r.lastSeen,2526.001);
});
test('durable queue preserves arrivals through consumer outage, buffer bounds and acknowledgements',()=>{
  const d=small('rabbit','worker');Object.assign(d.nodes[2].p,{fault:'all',at:0,down:1});
  let r=check(d);assert.equal(r.nodes.n1.published,20);assert.equal(r.nodes.n1.acked,20);
  assert.equal(r.nodes.n1.peakBuffer,10);assert.equal(r.failed,0);assert.ok(r.p95>800);
  d.nodes[1].p.buffer=3;r=check(d);
  assert.equal(r.failed,7);assert.equal(r.nodes.n1.faults.overflow,7);
  d.nodes[2].p.fault='off';d.nodes[2].p.error=100;d.nodes[1].p.buffer=100;
  r=check(d);assert.equal(r.nodes.n1.retried,40);assert.equal(r.nodes.n1.exhausted,20);
  assert.equal(r.failed,20);
});
test('Kafka group concurrency is bounded by partitions, filter and window affect output',()=>{
  const d=small('kafka','flink','worker');const k=d.nodes[1],f=d.nodes[2];
  Object.assign(k.p,{partitions:2,consumers:6});
  assert.equal(L.dispatchSlots(k),2);k.p.partitions=10;assert.equal(L.dispatchSlots(k),6);
  f.p.keep=0;assert.equal(check(d).nodes.n3.arrived,0);
  f.p.keep=100;f.p.windowMs=100;const r=check(d);assert.equal(r.ok,20);close(r.p95,53.001);
});
test('publish confirmation only releases the caller, the consumer still has to finish',()=>{
  const d=small('service','rabbit','worker');
  const svc=d.nodes[1],queue=d.nodes[2],worker=d.nodes[3];
  svc.p.hold=true;
  d.nodes[0].p.rps=1;
  Object.assign(worker.p,{ms:500,fault:'all',at:0,down:2});
  delete queue.p.early;
  assert.equal(L.validate(d).nodes[2].p.early,false);
  const a=check(d),bound=L.analyze(d).stat.get(svc.id).local;
  queue.p.early=true;
  const b=check(d);
  assert.ok(b.p95<a.p95&&b.p95<10);
  assert.ok(L.analyze(d).stat.get(svc.id).local>bound);
  assert.deepEqual([b.ok,b.failed,b.open],[2,0,0]);
  assert.equal(b.background.acked,2);assert.equal(b.background.peak,2);
  assert.equal(b.background.pending,0);assert.equal(b.background.failed,0);
  assert.ok(b.background.worstDelay>1500);
  assert.equal(b.timeline.reduce((s,r)=>s+r.acked,0),2);
  const trace=b.traces[0].fast;
  assert.ok(trace.spans[1].confirmed>trace.end);
  worker.p.down=15;
  const c=check(d);
  assert.equal(c.background.pending,2);
  assert.equal(c.timeline.length,d.flow.seconds+d.flow.drain);
  assert.equal(c.timeline.at(-1).waiting,2);
  assert.equal(c.open,0);assert.equal(c.ok,2);
});
test('asynchronous failures remain visible, count against capacity, and cannot hide overflow',()=>{
  const d=small('kafka','worker');
  Object.assign(d.nodes[1].p,{early:true,retries:0});
  d.nodes[2].p.error=100;
  const r=check(d);
  assert.equal(r.ok,r.sent);assert.equal(r.background.failed,r.sent);
  assert.equal(r.background.loss,100);
  assert.equal(L.sweep(d,{budget:100,loss:1,period:2}).low,0);
  Object.assign(d.nodes[2].p,{error:0,fault:'all',at:0,down:8});
  d.nodes[1].p.buffer=2;
  const b=check(d);
  assert.equal(b.ok,2);assert.equal(b.background.pending,2);
  assert.equal(b.failed,18);
  const chain=small('rabbit','kafka','worker');
  chain.nodes[1].p.early=chain.nodes[2].p.early=true;
  const multi=check(chain);
  assert.equal(multi.background.published,2*multi.ok);
  assert.equal(multi.background.acked,2*multi.ok);
});
test('volatile windows drop on crash, durable queues confirm only after recovery',()=>{
  for(const type of ['flink','kafka']){
    const d=small(type,'worker'); d.nodes[0].p.rps=1;d.flow.seconds=1;
    Object.assign(d.nodes[1].p,{fault:'all',at:1,down:2});
    if(type==='flink') d.nodes[1].p.windowMs=2000;
    d.nodes[2].p.ms=750;
    const r=check(d);
    if(type==='flink') {assert.equal(r.failed,1);assert.equal(r.nodes.n2.arrived,0);}
    else {assert.equal(r.ok,1);assert.deepEqual(r.timeline.map(t=>t.acked),[0,0,0,1]);}
  }
});
test('shared serialized link and gateway limit can be diagnosed independently',()=>{
  const d=small('gateway'); d.nodes[1].p.limit=4;
  assert.equal(check(d).nodes.n1.faults.limit,12);
  d.nodes[1].p.limit=0;d.nodes[0].p.kb=1024;d.edges[0].mbps=50;
  assert.equal(L.analyze(d).bottleneck.kind,'链路带宽');
  const r=check(d);assert.ok(r.links.e0.meanWait>500&&r.drainMs>1000);
});
test('capacity search uses held input proportions and leaves the original design untouched',()=>{
  const d=small('service');d.nodes[1].p.ms=10;
  Object.assign(d.nodes[1].p,{fault:'all',at:0,down:2});
  const r=L.sweep(d,{budget:20,loss:0,period:4});
  assert.equal(r.low,100);assert.equal(r.high,101);assert.equal(check(d).ok,0);
  const generous=L.sweep(d,{budget:20000,loss:0,period:2});
  assert.equal(generous.low,100);assert.ok(generous.records.some(r=>r.over&&!r.pass&&r.endOpen>0));
});
test('a parameter trial preserves the original model and reproduces the same arrivals',()=>{
  const d=small('mysql'),before=JSON.stringify(d);
  const rows=L.execute('compare',d,{id:'n1',key:'scan',values:[4,1,4,0]});
  assert.deepEqual(rows.map(r=>r.value),[0,1,2,4]);
  assert.ok(rows.every(r=>r.sent===20));
  const base=rows.find(r=>r.current);
  assert.equal(base.p95,L.simulate(d).p95);
  assert.ok(rows[0].cap>rows.at(-1).cap);
  assert.throws(()=>L.compare(d,{id:'n1',key:'scan',values:[95]}),/90/);
  assert.throws(()=>L.compare(d,{id:'n1',key:'copies',values:[1.1]}),/整数/);
  assert.throws(()=>L.compare(d,{id:'n1',key:'__proto__',values:[1]}),/参数/);
  assert.equal(JSON.stringify(d),before);
  const fractional=small('mysql');
  Object.assign(fractional.nodes[1].p,{write:98.1234567849,scan:0});
  const range=L.dimensions(fractional,'n1').find(a=>a.key==='scan');
  assert.doesNotThrow(()=>L.compare(fractional,{id:'n1',key:'scan',values:range.values}));
  const net=L.compare(d,{id:'e0',key:'delay',values:[0,10]});
  close(net.at(-1).p95-net[0].p95,10);
  assert.notEqual(L.compare(d,{id:'s',key:'rps',values:[20]})[1].sent,base.sent);
});
test('uncontended hot settings cannot change SQL samples or apparent latency',()=>{
  const d=small('mysql');
  d.flow.seed=5;d.nodes[0].p.rps=100;
  const n=d.nodes[1];
  n.id=d.edges[0].to='v';
  Object.assign(n.p,{ms:1,writeMs:2,scanMs:7,scan:5,write:20,hot:0});
  const a=check(d);
  n.p.hot=100;
  const b=check(d);
  assert.equal(a.nodes.v.scans,b.nodes.v.scans);assert.equal(a.nodes.v.writes,b.nodes.v.writes);
  assert.equal(a.p95,b.p95);
  n.p.scan=10;
  assert.equal(check(d).nodes.v.writes,b.nodes.v.writes);
});
test('every catalog type offers valid single-parameter experiments',()=>{
  for(const [type,c] of Object.entries(L.catalog)){
    const d=c.family==='source'?small('worker'):c.family==='broker'?small(type,'worker'):small(type);
    const n=c.family==='source'?d.nodes[0]:d.nodes[1];
    n.p=L.defaults(type);n.type=type;
    if(c.family==='source')n.p.rps=5;
    const axes=L.dimensions(d,n.id);
    assert.ok(axes.length>0);
    for(const axis of axes) {
      const rows=L.compare(d,{id:n.id,key:axis.key,values:axis.values});
      assert.ok(rows.some(r=>r.current)&&rows.length<=7);
    }
  }
});
test('every seed must pass and per-run metrics retain their meaning',()=>{
  const d=small('worker');d.flow.arrival='poisson';d.flow.seed=2147483647;
  const r=L.sweep(d,{budget:20,loss:.01,period:2,repeats:3});
  assert.deepEqual(r.seeds,[2147483647,1,2]);
  for(const row of r.records) {
    assert.equal(row.pass,row.runs.every(run=>run.pass));
    assert.equal(row.loss,Math.max(...row.runs.map(run=>run.loss)));
    assert.equal(row.sent,row.runs.reduce((s,run)=>s+run.sent,0));
    close(row.throughput,row.runs.reduce((s,run)=>s+run.throughput,0)/3);
  }
  assert.equal(d.flow.seed,2147483647);
  assert.throws(()=>L.sweep(d,{budget:20,loss:1,period:2,repeats:50}),/轮/);
});
test('hostile, cyclic, dangling or nonsensical inputs cannot silently load',()=>{
  for (const bad of [d=>d.version=99,d=>d.edges[0].to='bad',d=>d.nodes[1].type='__proto__',
    d=>{d.edges[0].from=d.nodes[0].id='flow';},d=>d.edges[0].id='title',
    d=>d.nodes[0].id='constructor',d=>d.nodes[1].p.write=100,d=>d.nodes[1].p.ms=-2,
    d=>d.nodes[0].p.rps=NaN,d=>d.edges[0].calls=1.5,d=>d.nodes[0].name='',
    d=>d.edges.push(L.makeEdge('e2','n1','n1')),d=>d.edges.push(L.makeEdge('e2','n1','s')),
    d=>d.edges.push(L.makeEdge('e2','s','n1'))]) {
    const d=small('mysql');bad(d);assert.throws(()=>L.validate(d));
  }
  const d=small('service','service');d.edges.push(L.makeEdge('cycle','n2','n1'));
  assert.throws(()=>L.validate(d),/环/);
});
