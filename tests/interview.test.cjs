// node --test tests/interview.test.cjs
const test=require('node:test');
const assert=require('node:assert/strict');
for(const name of ['model','traits','deployment','hardware','activities','experiments',
  'decisions','diagnostics','interviews','course','workshop','assessment','engine'])require('../web/playground/'+name+'.js');
const L=globalThis.DesignLab;
const prompts=require('../web/playground/interview-prompts.json');
const primary=id=>L.interviewDesign(id,true);
const node=(d,id)=>d.nodes.find(n=>n.id===id);
const wrong=(d,id)=>L.checkInterview(d,id).filter(v=>!v.pass);
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
const total=values=>values.reduce((a,b)=>a+b,0);
function insert(d,index,v){
  const e=d.edges[index];d.nodes.push(v);
  d.edges.push(L.makeEdge('extra'+v.id,v.id,e.to));
  e.to=v.id;
}
function host(d,names,kind='server',custom={}){
  const h=L.host('h1',kind,'共享主机',custom);
  d.hosts=[h];
  for(const id of names)node(d,id).on=[h.id];
  return h;
}
test('all prompts are sourced and both editable solutions satisfy the same interview',()=>{
  assert.equal(Object.keys(L.interviews).length,31);
  assert.deepEqual(Object.keys(prompts).sort(),Object.keys(L.interviews).sort());
  for(const q of Object.values(L.interviews)){
    const {id}=q,p=prompts[id];
    for(const key of ['pitch','scope','follow','reply','alternative'])assert.ok(p[key]?.length>20,id+' '+key);
    assert.equal(p.answer.length,3);
    assert.ok(q.primary&&q.second&&q.discussion&&q.need.length>=2);
    assert.ok(q.url.startsWith('https://')&&q.ref);
    const empty=L.interviewDesign(id);
    assert.equal(empty.edges.length,0);
    assert.ok(wrong(empty,id).length);
    const a=primary(id),b=L.interviewAlternative(id);
    assert.notDeepEqual(a,b);
    for(const d of [a,b]){
      assert.deepEqual(L.validate(JSON.parse(JSON.stringify(d))),d);
      const before=JSON.stringify(d);
      assert.deepEqual(wrong(d,id),[],id);
      const summary=L.benchmark(d,id);
      assert.ok(summary.pass,id+' '+summary.unit);
      assert.ok(summary.economical&&summary.performance&&summary.unit>0&&summary.unit<=q.cap);
      assert.deepEqual(summary.stages.map(v=>v.rps),[q.avg,q.peak,q.peak]);
      close(summary.total,total(Object.values(summary.totals)));
      close(summary.unit,1000*summary.total/summary.useful);
      for(const stage of summary.stages){
        assert.deepEqual(stage.runs.map(v=>v.seed),[42,43]);
        assert.ok(stage.pass&&stage.tests.every(v=>v.pass),id+'/'+stage.key);
        for(const run of stage.runs){
          assert.equal(run.sent,stage.rps*stage.seconds);
          assert.ok(run.complete>=run.useful&&run.sent>=run.complete);
          assert.ok(run.onTime>=q.timely&&run.good>=q.timely&&run.success>=q.success);
          if(q.delivery){
            assert.equal(run.published,run.pending+run.exhausted+run.acked);
            assert.equal(run.pending,0);assert.ok(run.backend>0&&run.backend<=q.delivery);
          }
        }
        stage.tests.forEach((t,i)=>{
          const values=stage.runs.map(v=>v.tests[i].value);
          assert.equal(t.value,(t.dir==='≤'?Math.max:Math.min)(...values));
        });
      }
      assert.equal(JSON.stringify(d),before);
    }
  }
});
test('capacity estimation checks units, partial input, inclusive tolerance and fractional payloads',()=>{
  for(const q of Object.values(L.interviews)){
    const avg=q.users*q.each/86400,peak=avg*q.factor,band=peak*q.kb/1024;
    assert.deepEqual(L.estimateWorkload(q.id).map(v=>v.value),[avg,peak,band]);
    const checks=L.estimateWorkload(q.id,{avg:avg*.95,peak:peak*1.05,band:band*1.05001});
    assert.deepEqual(checks.map(v=>v.pass),[true,true,false]);
    for(const v of L.estimateWorkload(q.id,{avg:'',peak:Infinity,band:-1}))assert.equal(v.entered,null);
  }
  assert.equal(L.estimateWorkload('short',{band:'1.17'})[2].pass,true);
});
test('business-specific sizing checks capacity bounds and exact failure budgets',()=>{
  const expected={short:960,video:112.5,suggest:1400,product:1200,notify:900,feed:6.25,chat:1200,
    image:20,payment:11,clicks:16.4794921875};
  for(const [id,v] of Object.entries(expected)){
    const t=L.sizingExercise(id,String(v));
    close(v,t.value);assert.ok(t.pass&&t.prompt&&t.title&&t.why&&t.formula&&t.unit);
    assert.equal(L.sizingExercise(id,'').pass,false);
    assert.equal(L.sizingExercise(id,v*1.01).pass,!t.exact);
    assert.equal(L.sizingExercise(id,v*2).pass,false);
  }
});
test('missing endpoints, disconnected and zero-weight branches cannot pass',()=>{
  const d=primary('short');
  d.nodes.push(L.makeNode('history','gateway',1,1));
  d.edges.push(L.makeEdge('fake','src','history'));
  assert.ok(wrong(d,'short').some(c=>c.owner==='history'));
  d.nodes[0].p.policy='split';d.edges.at(-1).weight=0;
  assert.ok(wrong(d,'short').some(c=>c.owner==='history'));
  d.nodes.pop();d.edges.pop();
  d.nodes.push(L.makeNode('hidden','http',1,1));
  assert.ok(wrong(d,'short')[0].title.includes('输入'));
  const start=L.interviewDesign('short');
  start.edges=[L.makeEdge('skip','src','end')];
  assert.ok(wrong(start,'short').some(c=>c.title==='请求处理'));
  const r=L.execute('interview',start,{id:'short'});
  assert.equal(r.student,null);assert.equal(r.reduction,null);
  assert.ok(r.standard.pass&&r.alternative.pass);
});
test('serial and parallel fan-out, split routing, extra side effects and caches preserve required work',()=>{
  for(const id of ['product','chat']){
    const d=primary(id);
    d.edges[1].from='src';
    assert.ok(wrong(d,id).length,id+' cannot branch before the common entry');
    const split=primary(id);
    split.nodes.at(-1).p.policy='split';
    assert.ok(wrong(split,id).length);
  }
  const chat=primary('chat');
  chat.edges.at(-1).calls=1;
  assert.ok(wrong(chat,'chat').some(v=>v.owner==='end'));
  for(const id of ['notify','chat','payment']){
    const d=primary(id);
    insert(d,d.edges.length-1,L.makeNode('extra','worker',0,0,'重复处理',{job:id==='payment'?'payment':'notify'}));
    assert.ok(wrong(d,id).some(c=>c.owner==='extra'&&c.field==='job'));
  }
  const product=primary('product');
  insert(product,2,L.makeNode('skip','redis',0,0));
  assert.ok(wrong(product,'product').some(c=>c.owner==='skip'));
  const suggest=primary('suggest');
  insert(suggest,2,L.makeNode('extra','redis',1,1));
  assert.ok(wrong(suggest,'suggest').length);
  const feed=primary('feed');
  insert(feed,1,L.makeNode('skip','cdn',0,0));
  assert.ok(wrong(feed,'feed').some(v=>v.owner==='skip'));
});
test('enforce storage, consistency, processing and acceptance semantics',()=>{
  const cases=[
    ['payment','end',{write:20}],['product','goods',{scan:1}],['short','end',{write:5}],
    ['image','convert',{job:'convert'}],['notify','jobs',{early:false}],
    ['feed','end',{job:'auth'}],['clicks','process',{keep:99}]
  ];
  for(const [id,target,params] of cases){
    const d=primary(id);Object.assign(node(d,target).p,params);
    assert.ok(wrong(d,id).length,id);
  }
  const image=primary('image');
  node(image,'original').tune={action:'get'};
  assert.ok(wrong(image,'image').some(c=>c.field==='action'));
  const small=primary('image');
  insert(small,0,L.makeNode('early','worker',0,0,'提前缩小',{job:'encode',kb:16}));
  assert.ok(wrong(small,'image').some(c=>c.owner==='early'&&c.field==='job'));
  const absent=wrong(L.interviewDesign('short'),'short');
  assert.ok(absent.some(c=>c.owner==='src'&&c.scope==='output'));
  const stock=primary('product');
  stock.nodes[2]=L.makeNode('end','dynamo',472,100,'库存',{write:0,scan:0});
  assert.ok(wrong(stock,'product').some(v=>v.field==='consistency'));
  node(stock,'end').tune={consistency:'strong'};assert.deepEqual(wrong(stock,'product'),[]);
  const pay=primary('payment');
  node(pay,'end').tune={flush:'defer'};assert.ok(wrong(pay,'payment').some(v=>v.field==='flush'));
  assert.throws(()=>L.checkInterview(pay,'constructor'));
});
test('losing a validator machine must leave a usable path, not just a decorative spare',()=>{
  const d=primary('payment');
  const h=host(d,['verify']);
  assert.ok(wrong(d,'payment').some(v=>v.scope==='place'));
  h.units=2;assert.deepEqual(wrong(d,'payment'),[]);
  const fake=L.interviewAlternative('payment');
  node(fake,'lb').tune.balance='weighted';
  fake.edges.find(e=>e.to==='verify').weight=99;
  assert.ok(wrong(fake,'payment').some(v=>v.scope==='place'));
  node(fake,'lb').tune.balance='healthy';assert.deepEqual(wrong(fake,'payment'),[]);
});

test('editing the local preview does not buy a lower arrival rate, free work or cheaper machines',()=>{
  const d=primary('short'),q=L.interviews.short;
  Object.assign(node(d,'src').p,{rps:1,kb:.01});
  const db=node(d,'end');
  Object.assign(db.p,{ms:.001,cv:0,fault:'all',at:0,down:1});
  db.tune={cpuPct:1};d.edges[0].delay=0;d.edges[0].kb=.1;
  d.goals={...L.goalDefaults,p95:500000,success:0,slo:0,budget:5000,hourly:0};
  d.flow.seed=1;
  const before=JSON.stringify(d),flags=new Set();
  const trial=L.interviewRun(d,q.id,L.interviewStages(q)[1],42,flags);
  assert.equal(node(trial,'src').p.rps,q.peak);assert.equal(node(trial,'src').p.kb,q.kb);
  assert.equal(node(trial,'end').p.ms,L.defaults('mysql').ms);
  assert.equal(node(trial,'end').p.fault,'off');
  assert.equal(node(trial,'end').tune.cpuPct,100);
  assert.equal(trial.goals.p95,q.ms);assert.equal(trial.flow.seed,42);
  assert.equal(trial.edges[0].delay,.4);assert.equal(trial.edges[0].kb,q.kb);
  assert.ok(flags.size>=3);assert.equal(JSON.stringify(d),before);
  const cached=L.interviewAlternative('short');node(cached,'cache').p.hit=100;
  const hits=L.interviewStages(q).map(v=>node(L.interviewRun(cached,q.id,v,42),'cache').p.hit);
  assert.deepEqual(hits,[80,80,20]);
});
test('larger payloads propagate to later hops including candidate retrieval',()=>{
  const simple=primary('short');
  simple.edges[0].kb=64;simple.edges[1].mbps=100;
  const result=L.benchmark(simple,'short');
  assert.ok(!result.performance&&result.stages[1].runs[0].throughput<200);
  const feed=primary('feed');
  feed.edges[0].kb=64;node(feed,'candidates').p.kb=0;
  node(feed,'end').p.lanes=6;feed.edges[1].mbps=128;
  assert.ok(L.benchmark(feed,'feed').stages[1].runs[0].throughput<250);
  const q=L.interviews.feed;
  node(feed,'src').p.policy='split';
  feed.nodes.push(L.makeNode('little','gateway',0,0));
  feed.edges.push(L.makeEdge('small','src','little',{kb:1}),L.makeEdge('merge','little','candidates'));
  feed.edges[1].mbps=1000;
  const floor=new Map();
  const d=L.interviewRun(feed,q.id,L.interviewStages(q)[1],42,new Set(),floor);
  const r=L.simulate(d,{quotaArrivals:true,payloadFloor:floor});
  assert.ok(floor.size>0);
  assert.equal(r.links.edge1.bytes/1024,r.links.edge0.count*64+r.links.small.count*16);
  close(L.analyze(d,floor).links.get('edge1').kb,40);
});
test('a healthy publisher cannot mask failed background delivery',()=>{
  for(const id of ['notify','image','clicks']){
    const d=primary(id);
    node(d,'end').p.error=100;
    const s=L.benchmark(d,id),r=s.stages[1].runs[0];
    assert.ok(r.published>0&&r.acked===0&&r.exhausted+r.pending===r.published,id);
    assert.equal(r.complete,0);assert.equal(r.useful,0);assert.equal(r.backend,null);
    assert.ok(!s.performance&&!s.pass&&s.unit===null);
  }
});
test('delivery joins exactly one receipt per request and detects repeated fan-out',()=>{
  const d=primary('chat');
  node(d,'end').p.error=1;
  d.nodes.push(L.makeNode('q','rabbit',0,0,'推送批次',{early:false,consumers:20,retries:2}));
  d.edges.at(-1).from='q';
  d.edges.push(L.makeEdge('handoff','socket','q'));
  assert.deepEqual(wrong(d,'chat'),[]);
  const r=L.benchmark(d,'chat').stages[1].runs[0];
  assert.equal(r.success,100);assert.ok(r.complete<r.sent);
  assert.ok(r.tests.some(t=>t.label.includes('重复交付')&&!t.pass&&t.value>0));
  const notify=primary('notify');
  node(notify,'jobs').p.retries=0;node(notify,'end').p.error=.1;
  const sample=L.benchmark(notify,'notify').stages[2].runs[1];
  assert.ok(sample.pass&&sample.exhausted>0);
  assert.equal(sample.complete+sample.exhausted,sample.published);
  assert.equal(sample.tests.at(-1).value,0);
});
test('a shared machine is charged once and a non-effective concurrency setting costs nothing extra',()=>{
  const d=primary('short');
  const h=host(d,['end','router']);
  const cost=()=>L.benchmark(d,'short');
  const s=cost();
  assert.equal(s.peak.hosts,1);assert.equal(s.peak.cores,h.cores);
  h.rate=42;close(cost().unit,s.unit);
  for(const id of ['suggest','feed']){
    const t=primary(id);
    if(id==='feed')host(t,['end'],'lambda',{min:2,max:20});
    const n=node(t,id==='feed'?'end':'cache');
    n.p.lanes=1;const a=L.benchmark(t,id);
    n.p.lanes=4096;const b=L.benchmark(t,id);
    assert.equal(a.unit,b.unit);assert.deepEqual(a.stages,b.stages);
  }
});
test('budget is separate from performance, cuts are retested and do not mutate the answer',()=>{
  const d=primary('short');node(d,'router').p.lanes=16;
  const before=JSON.stringify(d),events=[];
  const r=L.execute('interview',d,{id:'short'},evt=>events.push(evt));
  assert.ok(r.student.performance&&!r.student.economical&&!r.student.pass);
  assert.ok(events.some(v=>v.kind==='reduce'));
  assert.equal(events.filter(v=>v.kind==='student').length,6);
  assert.equal(r.reduction.step.owner,'router');
  const trial=L.applyReduction(d,r.reduction.step),replay=L.benchmark(trial,'short');
  assert.ok(replay.pass&&replay.unit<r.student.unit);
  assert.deepEqual(wrong(trial,'short'),[]);
  assert.equal(replay.unit,r.reduction.unit);assert.equal(JSON.stringify(d),before);
  assert.throws(()=>L.applyReduction(trial,r.reduction.step));
  const t=primary('short');node(t,'end').p.ms=8;
  const slow=L.execute('interview',t,{id:'short'});
  assert.ok(!slow.student.performance);assert.equal(slow.reduction,null);
  assert.equal(slow.student.stages[1].runs[0].cause.focus.owner,'end');
});

test('syllabus covers both volumes, original practice keys and importable examples',()=>{
  const syllabus=require('../web/playground/syllabus.json'),all=new Set();
  for(const vol of [1,2])assert.deepEqual(syllabus.filter(c=>c.vol===vol).map(c=>c.no),
    Array.from({length:vol===1?16:13},(_,i)=>i+1));
  assert.equal(syllabus.filter(c=>c.id).length,26);
  for(const c of syllabus){
    for(const tech of c.parts)assert.ok(Object.hasOwn(L.catalog,tech),tech);
    for(const k of [c.id,c.extra].filter(Boolean)){
      assert.ok(!all.has(k));all.add(k);
      assert.deepEqual(L.example('study-'+k),primary(k));
      const v=L.sizingExercise(k);
      assert.ok(v.value>0&&L.sizingExercise(k,v.value).pass);
      assert.ok(v.title&&v.unit&&v.why&&v.formula&&v.prompt);
    }
  }
  assert.deepEqual(all,new Set(Object.keys(L.interviews)));
  assert.equal(L.example('chat').name,'消息广播');
  assert.equal(L.example('study-chat').name,'在线群聊');
});
test('every new exercise rejects a direct wire, plus a bypass of required work',()=>{
  for(const q of Object.values(L.interviews).filter(q=>q.course)){
    const d=L.interviewDesign(q.id);
    d.edges.push(L.makeEdge('fast','src','end'));
    assert.ok(wrong(d,q.id).length,q.id+' direct');
    const bypass=primary(q.id);
    bypass.nodes[0].p.policy='split';
    bypass.edges.push(L.makeEdge('bypass','src','end',{weight:.01}));
    assert.ok(wrong(bypass,q.id).length,q.id+' alternate');
  }
});
test('shared rate limiting counts only real rejections and fixed and bucket limits differ',()=>{
  for(const [algo,expected] of [['fixed',500],['bucket',559]]){
    const n=node(primary('throttle'),'rate');n.tune.algorithm=algo;
    assert.deepEqual(L.limiterProbe(n),{admitted:expected,rejected:2000-expected});
  }
  const d=primary('throttle');node(d,'rate').p.limit=0;
  assert.ok(wrong(d,'throttle').some(c=>c.field==='limit'));
});
test('routing campaigns exercise stable ownership and hotspot demand',()=>{
  const d=primary('partition'),n=node(d,'router');
  const e=d.edges.filter(v=>v.from==='router');
  const ring=L.expansion(e,L.tune(n));
  assert.ok(ring.moved<ring.keys*.5);
  n.tune.skew=100;
  const r=L.simulate(d),a=L.analyze(d);
  assert.equal(Math.max(r.nodes.part0.arrived,r.nodes.part1.arrived),r.sent);
  assert.equal(Math.max(a.stat.get('part0').ratio,a.stat.get('part1').ratio),1);
  n.tune.routing='modulo';
  assert.ok(L.expansion(e,L.tune(n)).moved>ring.moved);
  assert.ok(wrong(d,'partition').some(c=>c.field==='routing'));
});
test('stable ID budgets are enforced per millisecond on each active machine',()=>{
  const d=L.reference('snowflake'),n=node(d,'nt');
  Object.assign(d.flow,{mode:'steady',arrival:'fixed',seconds:1});
  Object.assign(d.nodes[0].p,{rps:2000,kb:1});
  Object.assign(n.p,{copies:4,cv:0});n.tune={bits:7,batch:128};d.edges[0].delay=0;
  assert.equal(L.simulate(d).ok,2000);
  n.p.copies=1;
  const run=L.simulate(d);assert.equal(run.ok,1000);assert.equal(run.nodes.nt.faults.quota,1000);
  n.tune.batch=129;assert.equal(L.simulate(d).ok,0);
  n.tune={bits:20,batch:1};n.p.copies=5;assert.equal(L.analyze(d).bottleneck.cap,0);
});
test('component costs, limits and memory estimates use declared inputs',()=>{
  const geo=L.makeNode('geo','postgis',0,0),p=L.tune(geo);
  assert.equal(L.spatialChecks(p),400);p.radius=2;assert.equal(L.spatialChecks(p),1600);
  p.spatial='scan';assert.equal(L.spatialChecks(p),1000000);
  const route=L.makeNode('n','osrm',0,0),t={...L.tune(route),origins:16,destinations:32};
  close(L.extraWork(route,t),511*.03);
  close(L.workMB(route,t,'read',0),4/1024);
  const rank=L.makeNode('r','zset',0,0),z=L.tune(rank);
  assert.equal(L.maxSlots(rank,z),1);assert.equal(L.staticMemory(rank,z,0),100000*128/1048576);
  close(L.extraWork(rank,{...z,command:'range'})-L.extraWork(rank,z),.01);
  const mail=L.makeNode('m','smtp',0,0),s=L.tune(mail);
  close(L.cost(mail,1,s).ms,32);assert.equal(L.maxSlots(mail,{...s,perDomain:2}),2);
  const metrics=primary('metrics');
  metrics.hosts[0].storage=100;const report=L.benchmark(metrics,'metrics');
  assert.ok(report.stages[0].pass&&!report.stages[2].pass);
});
test('window level acknowledgements keep receipt cardinality and survive variant changes',()=>{
  for(const alt of [false,true]){
    const d=L.courseDesign('aggregate',true,alt);
    const swap=L.variantFor(d,'window',alt?'flink':'spark');
    const n=node(swap,'window');
    assert.equal(n.p.windowMs,100);assert.equal(n.tune.emit,'count');
    const peak=L.interviewRun(d,'aggregate',L.interviewStages(L.interviews.aggregate)[1],42);
    const a=L.analyze(peak),r=L.simulate(peak,{quotaArrivals:true,receipts:{expected:{end:1}},deliveryMs:700});
    close(a.stat.get('end').ratio,.01);
    assert.ok(a.bottleneck.cap>1000);assert.equal(r.receipts.complete,r.sent);
    assert.equal(r.nodes.window.included,r.sent);assert.equal(r.nodes.window.summaries,r.nodes.end.arrived);
    assert.ok(r.nodes.end.arrived<=61&&r.nodes.end.arrived>=60);
  }
  const d=primary('aggregate');node(d,'end').p.error=1;
  assert.ok(!L.benchmark(d,'aggregate').pass);
  const clicks=primary('clicks');Object.assign(node(clicks,'process').p,{windowMs:10});
  node(clicks,'process').tune={emit:'count'};
  assert.ok(wrong(clicks,'clicks').some(c=>c.field==='emit'));
});
test('common single node alternatives, hidden side effects and retry boundaries',()=>{
  const s=primary('scale'),v=node(s,'query');v.p.copies=1;
  s.nodes.push({...v,id:'query2'});
  s.edges.push(L.makeEdge('eQuery','entry','query2'),L.makeEdge('eBack','query2','cache'));
  assert.ok(wrong(s,'scale').length);
  node(s,'entry').tune={balance:'least'};assert.deepEqual(wrong(s,'scale'),[]);
  for(const id of ['board','ids','mail','kv']){
    const d=primary(id);insert(d,d.edges.length-1,{...node(d,'end'),id:'extra'});
    assert.ok(wrong(d,id).length,id);
  }
  for(const index of [1,2]){
    const d=primary('charge');
    insert(d,index,L.makeNode('queue','rabbit',0,0,'',{lanes:1,consumers:6,prefetch:4,retries:5,backoff:1,buffer:100}));
    node(d,'end').p.error=1;
    const r=L.benchmark(d,'charge');
    assert.equal(r.pass,index===2);
    if(index===1)assert.ok(r.stages[1].tests.find(v=>v.label==='重复交付的请求').value>0);
  }
});

test('Object storage may route each block to either group but cannot publish a block twice',()=>{
  const d=primary('objects');
  const group={...structuredClone(node(d,'data')),id:'another',name:'另一组'};
  d.nodes.push(group);
  d.edges.push(L.makeEdge('toB','gateway',group.id),L.makeEdge('publishB',group.id,'end'));
  assert.ok(wrong(d,'objects').length);
  node(d,'gateway').p.policy='split';
  assert.deepEqual(wrong(d,'objects'),[]);
  group.tune.parity=1;
  assert.ok(wrong(d,'objects').length);
});
