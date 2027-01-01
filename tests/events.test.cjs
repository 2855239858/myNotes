// Keep a real design in these tests. Nothing here mocks the event calendar,
// resource scheduler, delivery receipts or workbook grading.
const test=require('node:test');
const assert=require('node:assert/strict');
for(const module of ['model','traits','deployment','hardware','activities','experiments','decisions',
  'diagnostics','interviews','course','workshop','assessment','engine','note-examples',
  'triggers','architecture','receipts','architecture-review','system-monitoring','system-ledgers',
  'system-orders','system-geo','system-streams','system-files','system-media','system-social',
  'system-discovery','system-entry','system-partitions'])require('../web/playground/'+module+'.js');
const L=globalThis.DesignLab,A=L.Arch,E=L.Events;
const live=d=>L.simulate(d,{trace:false,light:true});
const node=(d,id)=>d.nodes.find(n=>n.id===id);
const copy=A.copy;
const add=(d,from,to,opts={})=>E.connect(d,E.make('u'+(d.triggers?.length||0),from,to,opts));
function basic(rate=2,seconds=5){
  const d=L.example('empty');
  Object.assign(d.flow,{mode:'steady',seconds,arrival:'fixed',drain:4});
  d.nodes=[L.makeNode('src','http',0,0,'入口',{rps:rate}),
    L.makeNode('app','service',230,0,'处理',{ms:2,cv:0}),
    L.makeNode('gate','event',460,0,'事件输入'),L.makeNode('out','service',690,0,'通知',{ms:5,cv:0})];
  d.edges=[L.makeEdge('e1','src','app'),L.makeEdge('e2','gate','out')];
  return d;
}
function run(opts={},config=()=>{}){
  const d=basic();
  add(d,'app','gate',opts);config(d);
  const result=live(d);
  return {...result,event:result.events.u0};
}
test('manual assembly of every case, tier and A/B plan reproduces its full reference',()=>{
  let count=0;
  for(const id of Object.keys(A.lessons))for(const tier of [1,2,3])for(const v of ['a','b']){
    const original=A.designFor(id,tier,v);
    let d=A.blankFor(id,tier,v);
    assert.deepEqual([d.nodes.length,d.edges.length,d.triggers.length,d.hosts?.length||0],[0,0,0,0]);
    let step;
    while((step=A.steps(d).find(t=>!t.found&&t.ready))){
      A.addStep(d,step);
      // The same round-trip occurs on every UI edit, undo and import.
      d=L.validate(copy(d));
    }
    assert.deepEqual(d,original,id+'/'+tier+'/'+v);
    assert.ok(A.steps(d).every(t=>t.found));
    assert.deepEqual(L.preflight(d),[]);
    count++;
  }
  assert.equal(count,186);
});
test('transactional and publishing branches keep their order when checklist steps are taken backwards',()=>{
  for(const id of Object.keys(A.lessons)){
    let d=A.blankFor(id,2);
    for(;;){
      const step=A.steps(d).filter(t=>!t.found&&t.ready).at(-1);
      if(!step)break;
      A.addStep(d,step);d=L.validate(d);
    }
    const ref=A.designFor(id,2);
    for(const n of d.nodes)if(n.p.policy==='serial'){
      const order=d=>d.edges.filter(e=>e.from===n.id).map(e=>e.to);
      assert.deepEqual(order(d),order(ref),id+' / '+n.name);
    }
  }
});
test('all 186 references replay unchanged with no roles, case ID or grading code',()=>{
  for(const id of Object.keys(A.lessons))for(const tier of [1,2,3])for(const v of ['a','b']){
    const d=A.designFor(id,tier,v),p=L.validate(copy(A.portable(d)));
    assert.ok(!p.arch&&!p.nodes.some(n=>n.role));
    const r=live(d);
    delete r.lanes;delete r.journal;delete r.inputSeconds;delete r.review;
    assert.deepEqual(live(p),r,id+'/'+tier+'/'+v);
  }
});
test('legacy upgrades are one-shot and deleting a virtual edge never restarts an independent clock',()=>{
  for(const id of Object.keys(A.lessons))for(const tier of [1,2,3])for(const plan of ['a','b','start']){
    const d=copy(A.designFor(id,tier,plan));
    const n=d.triggers.length;
    delete d.triggers;delete d.arch.plan;
    for(const item of d.nodes)if(item.clock?.mode==='event')delete item.clock;
    const migrated=L.validate(d);
    assert.equal(migrated.triggers.length,n,id+' '+plan);
    migrated.triggers=[];
    assert.deepEqual(L.validate(copy(migrated)).triggers,[]);
  }
  const d=A.designFor('metrics',2);d.triggers=[];
  const r=live(d);
  assert.equal(r.lanes.alarm.sent,0);
  assert.ok(!r.review.pass&&A.gates(d).some(e=>e.includes('事件线')));
});
test('event modes, latency and size comparisons, cooldown and finite held time',()=>{
  for(const [opts,count] of [
    [{},10],[{mode:'once',copies:2},2],[{mode:'rising'},1],[{mode:'window'},5],
    [{mode:'window',count:3},0],[{enabled:false},0],[{copies:0},0],
    [{metric:'latency',compare:'gt',threshold:1},10],[{metric:'latency',threshold:100},0],
    [{metric:'size',compare:'gt',threshold:1000},0],[{metric:'arrive',count:3},8],
    [{metric:'queue',compare:'eq',threshold:0},10],[{metric:'processed',holdMs:1000},8],
    [{cooldownMs:900},5],[{afterMs:2000,untilMs:4000},4],[{mode:'once',holdMs:1000,delayMs:2000},1]
  ]){
    const {event,ok,sent}=run(opts);
    assert.equal(event.dispatched,count,JSON.stringify(opts));
    assert.equal(event.succeeded,count);
    assert.equal(ok,sent);assert.equal(sent,10+count);
  }
});
test('successful calls, processing completion, downstream refusal and cache outcomes are distinct',()=>{
  const fault=d=>{
    d.nodes.push(L.makeNode('db','mysql',0,0,'',{error:100}));
    d.edges.push(L.makeEdge('e3','app','db'));
  };
  for(const [metric,want] of [['success',0],['failure',10],['processed',10]]){
    const r=run({metric},fault);
    assert.equal(r.event.dispatched,want);
    assert.equal(r.failed,10);
  }
  for(const [metric,hit,want] of [['hit',100,10],['miss',100,0],['miss',0,10]]){
    assert.equal(run({metric},d=>{d.nodes[1]=L.makeNode('app','redis',0,0,'',{hit});}).event.dispatched,want);
  }
  for(const [metric,access,want] of [['write','read',0],['read','read',10],['scan','scan',10],['write','write',10]]){
    const r=run({metric},d=>{d.nodes[1]=L.makeNode('app','mysql',0,0);d.edges[0].access=access;});
    assert.equal(r.event.dispatched,want);
  }
});
test('producer confirmation and final queue delivery after retries do not substitute for each other',()=>{
  for(const [metric,want] of [['published',10],['success',10],['exhausted',10],['delivered',0]]){
    const r=run({metric},d=>{
      d.nodes[1]=L.makeNode('app','rabbit',0,0,'',{early:true,retries:1,backoff:5});
      d.nodes.push(L.makeNode('broken','worker',0,0,'',{error:100}));
      d.edges.push(L.makeEdge('e3','app','broken'));
    });
    assert.equal(r.event.dispatched,want);
    assert.equal(r.nodes.app.retried,10);
    assert.equal(r.background.failed,10);
  }
});
test('fixed windows count silence, distinguish missing evidence and handle simultaneous boundaries',()=>{
  const trace=d=>Object.assign(d.flow,{mode:'trace',trace:[2,2,2,0,0]});
  for(const [condition,expected] of [[{metric:'silent'},2],[{metric:'rate',threshold:2},3],
    [{metric:'errors',threshold:0},3],[{metric:'rate',compare:'lt',threshold:1},2]]){
    const {event}=run(condition,trace);
    assert.equal(event.dispatched,expected);
    assert.equal(event.unclosed,0);
  }
  const r=run({metric:'errors',windowMs:10000,threshold:95});
  assert.equal(r.event.fired,0);assert.equal(r.event.unclosed,1);
  assert.equal(r.truncated,0);
  const fault=run({metric:'errors',threshold:100},d=>{node(d,'app').p.error=100;});
  assert.equal(fault.event.dispatched,5);
});
test('a cancelled wait, a fire in the drain period, and an expired dispatch have separate counters',()=>{
  const interrupted=run({mode:'once',delayMs:500,untilMs:500,cancel:true});
  assert.equal(interrupted.event.cancelled,1);
  assert.equal(interrupted.event.dispatched,0);
  const delayed=run({mode:'once',delayMs:5200});
  assert.ok(delayed.event.firstDispatch>5000&&delayed.event.firstSuccess>delayed.event.firstDispatch);
  assert.equal(delayed.event.succeeded,1);assert.ok(delayed.drainMs>400);
  const expired=run({mode:'once',delayMs:9000});
  assert.equal(expired.event.expired,1);assert.equal(expired.event.open,0);
});
test('event-only connections run through real network and compute budgets, and capacity rejects clipping',()=>{
  const d=basic(20,2);
  d.nodes.length=2;d.edges=[];
  add(d,'src','app',{kb:128,mbps:1000000});
  const r=live(d);
  assert.deepEqual(L.preflight(d),[]);
  assert.equal(r.events.u0.network.bytes,40*128*1024);
  assert.equal(r.nodes.app.served,40);
  assert.ok(L.interviewCost(d,L.analyze(d),r).totals.links>200);
  for(const opts of [{maxEvents:1},{delayMs:60000}]){
    const v=copy(d);Object.assign(v.triggers[0],opts);
    const cap=L.sweep(v,{budget:100,period:2,slo:100,loss:0});
    assert.equal(cap.low,0);
    assert.ok(cap.records.every(x=>!x.pass&&x.truncated>0));
  }
});
test('feedback has depth and fan-out bounds without introducing a synchronous cycle',()=>{
  const d=basic(1,1);
  add(d,'app','gate');add(d,'out','gate',{copies:2,maxDepth:3});
  const r=live(d);
  assert.equal(r.nodes.out.arrived,7);
  assert.equal(r.events.u1.limited,8);
  assert.ok(r.sent===r.ok&&r.truncated===8);
  d.triggers[1].maxEvents=1;
  assert.equal(live(d).nodes.out.arrived,2);
  d.edges.push(L.makeEdge('e3','app','app'));
  assert.throws(()=>L.validate(d),/自己/);
});
test('per-input deduplication, time gates and gate freshness use evidence available at launch',()=>{
  for(const [unique,count] of [[false,30],[true,10]]){
    assert.equal(run({unique},d=>{d.edges[0].calls=3;}).event.dispatched,count);
  }
  const r=run({watch:'app',watchMetric:'success',ageMs:600});
  assert.equal(r.event.dispatched,9);
  assert.equal(run({watch:'app',ageMs:300}).event.dispatched,0);
  const a=A.designFor('metrics',3);
  assert.ok(live(a).journal.received>0);
  const n=node(a,'collect');
  Object.assign(n.p,{fault:'all',at:0,down:60});
  const down=live(a);
  assert.equal(down.lanes.tick.sent,12);assert.equal(down.lanes.alarm.sent,0);
});
test('fixed clocks and event nodes cannot steal CSV traffic or redistribute fractional arrivals',()=>{
  const d=basic();
  d.nodes.push(L.makeNode('other','http',0,0,'',{rps:2}));
  d.edges.push(L.makeEdge('e3','other','app'));
  Object.assign(d.flow,{mode:'trace',trace:[1,1,1,1,1]});
  add(d,'app','gate',{enabled:false});
  const r=live(d);
  assert.deepEqual(r.timeline.slice(0,5).map(t=>t.sent),[1,1,1,1,1]);
  const a=A.designFor('metrics',2);Object.assign(a.flow,{mode:'trace',trace:Array(60).fill(8)});
  const s=live(a);
  assert.deepEqual([s.lanes.dash.sent,s.lanes.src.sent,s.lanes.tick.sent],[480,4000,12]);
});
test('case parameters drive attached presets, manual edits survive export and change actual timings',()=>{
  const d=A.designFor('metrics',2),delay=live(d).journal.received;
  const linked=A.revise(d,{wait:5});
  assert.equal(linked.triggers[0].delayMs,5000);
  linked.triggers[0].delayMs=9000;
  const manual=L.validate(copy(A.revise(linked,{wait:2})));
  assert.equal(manual.triggers[0].delayMs,9000);
  assert.ok(Math.abs(live(manual).journal.received-delay-6000)<2);
  const x=A.designFor('exchange',2);
  x.triggers[0].windowMs=1000;
  const reference=A.revise(A.designFor('exchange',2),{snapshot:1});
  assert.equal(node(L.validate(x),'checkpoint').extraLoad.cpu,node(reference,'checkpoint').extraLoad.cpu);
  assert.equal(live(x).lanes.snap.sent,15);
  Object.assign(node(x,'match').p,{fault:'all',at:0,down:20});
  const recovered=live(x);
  // The durable log still replays in the drain after the matcher returns.
  assert.ok(recovered.events.v1.firstDispatch>=21000&&recovered.lanes.snap.sent>0);
  node(x,'match').p.down=30;
  assert.equal(live(x).lanes.snap.sent,0);
});
test('producer failures suppress the corresponding crawler, payment, booking and notification branches',()=>{
  for(const id of ['crawler','charge','hotel','chat','notify']){
    const d=A.designFor(id,2);
    const e=d.triggers[0];
    assert.ok(live(d).events[e.id].dispatched>0);
    node(d,e.from).p.error=100;
    const r=live(d);
    assert.equal(r.events[e.id].dispatched,0,id);
    if(id==='notify'){
      // Serial dispatch stops on the failed push. Silencing just its event
      // link, however, must leave the successful e-mail callback untouched.
      assert.equal(r.events[d.triggers[1].id].dispatched,0);
      node(d,e.from).p.error=0;e.enabled=false;
      assert.ok(live(d).events[d.triggers[1].id].dispatched>0);
    }
  }
});
test('grading cannot be gamed by replacing offered load, double-sending early or aggregating cancelled requests',()=>{
  for(const [id,from,to] of [['short','newLink','src'],['hotel','browse','src'],['charge','audit','src'],['vod','play','src'],['metrics','src','dash']]){
    const d=A.designFor(id,2);add(d,from,to,{mode:'once'});
    assert.ok(!A.measure(d).pass&&A.gates(d).some(m=>m.includes('题设外部')));
  }
  const alarm=A.designFor('metrics',2);
  add(alarm,'rule','alarm',{mode:'once'});
  assert.ok(!live(alarm).review.pass);
  for(const id of ['crawler','charge','hotel','chat','notify']){
    const d=A.designFor(id,2),e=d.triggers[0];
    e.afterMs=2000;
    for(let j=0;j<2;j++)E.connect(d,{...e,id:'early'+j,afterMs:0,untilMs:1000});
    assert.ok(!live(d).review.pass,id);
  }
  const pay=A.designFor('charge',2),e=pay.triggers[0];
  e.afterMs=2000;
  const attacks=[{afterMs:0,untilMs:1000},{afterMs:1000,untilMs:2000,delayMs:2500,cancel:true},
    {mode:'window',windowMs:1500,afterMs:0,untilMs:1000,copies:48}];
  for(const [i,opts] of attacks.entries())E.connect(pay,{...e,...opts,id:'extra'+i});
  assert.ok(!A.measure(pay).pass);
});
test('time-series event reads retain per-source work after detaching and incompatible substitutions pause safely',()=>{
  const d=A.designFor('metrics',2);
  d.edges=d.edges.filter(e=>!(e.from==='compact'&&e.to==='tsdb'));
  const read=add(d,'compact','tsdb',{access:'read'});
  const p=A.portable(d);
  assert.equal(live(d).events[read.id].firstSuccess,live(p).events[read.id].firstSuccess);
  const other=L.variantFor(d,'tsdb','elastic');
  assert.ok(other.triggers.every(e=>!e.enabled));
});
test('imports reject malformed or unsafe link definitions and resource overrides',()=>{
  const d=basic();add(d,'app','gate');
  for(const bad of [{from:'unknown'},{to:'missing'},{id:'e1'},{id:'__proto__'},{watch:'unknown'},
    {watchOrigin:'app'},{metric:'constructor'},{metric:'write'},{metric:'published'},{mode:'code'},
    {threshold:Infinity},{maxDepth:17},{copies:1001},{windowMs:0},{delayMs:-1},{maxEvents:0},{enabled:1},
    {compare:'toString'},{origin:'app'},{afterMs:10,untilMs:1},{access:'read'},{label:'a'.repeat(49)},{windowNode:'src'},{windowNode:'unknown'},{windowCpu:-1}]){
    const next=copy(d);Object.assign(next.triggers[0],bad);
    assert.throws(()=>L.validate(next),undefined,JSON.stringify(bad));
  }
  const next=copy(d);node(next,'app').work={cpu:-1};
  assert.throws(()=>L.validate(next),/开销/);
  assert.throws(()=>L.validate({...d,triggers:Array(65).fill(d.triggers[0])}),/64/);
});

test('all earlier article, component, gallery and single-path presets have ordinary editable representations',()=>{
  const cases=[
    Array.from({length:40},(_,i)=>L.activity(i+1).design),
    Object.keys(L.catalog).map(k=>L.noteExercise(k).design),
    Object.keys(L.interviews).map(k=>L.interviewDesign(k,true)),
    Object.keys(L.examples).filter(k=>!k.startsWith('study-')&&k!=='empty').map(k=>L.example(k))
  ];
  assert.deepEqual(cases.map(list=>list.length),[40,38,31,12]);
  for(const raw of cases.flat()){
    const d=L.validate(raw),free=L.example('empty');
    assert.deepEqual(L.preflight(d),[]);
    assert.ok(!d.arch&&!d.triggers?.length);
    for(const k of ['flow','goals','hosts','name'])if(k in d)free[k]=copy(d[k]);
    for(const n of d.nodes){
      const placed=L.makeNode(n.id,n.type,n.x,n.y,n.name,n.p);
      for(const k of ['tune','on','clock','work'])if(k in n)placed[k]=copy(n[k]);
      free.nodes.push(placed);
    }
    for(const e of d.edges)free.edges.push(L.makeEdge(e.id,e.from,e.to,e));
    assert.deepEqual(L.validate(free),d,d.name);
  }
});
test('actual service loss and recovery are transitions, not a separate synthetic stream',()=>{
  const configure=d=>Object.assign(node(d,'app').p,{fault:'all',at:1,down:2});
  for(const [metric,when] of [['unavailable',1000],['restored',3000]]){
    const {event}=run({metric},configure);
    assert.equal(event.dispatched,1);
    assert.equal(event.firstDispatch,when);
  }
  for(const delayMs of [1999,2000,2001,2500]){
    const {event}=run({metric:'unavailable',delayMs,cancel:true},configure);
    assert.equal(event.cancelled,+(delayMs>=2000));
    assert.equal(event.dispatched,+(delayMs<2000));
  }
  assert.equal(run({metric:'occupancy',threshold:0}).event.observed,10);
});
test('diagnostics point to the exact limiting event, its settings or the dormant target',()=>{
  const d=basic();add(d,'app','gate',{maxEvents:1});
  const report=d=>L.diagnose(d,L.analyze(d),live(d));
  const v=report(d).byEdge.get('u0').find(v=>v.code==='event.limit');
  assert.ok(v.targets.some(t=>t.key==='maxEvents'&&t.owner==='u0'));
  d.triggers[0].delayMs=60000;d.triggers[0].maxEvents=1000;
  assert.ok(report(d).byEdge.get('u0').find(v=>v.code==='event.expired').targets.some(t=>t.key==='drain'));
  d.triggers=[];
  assert.ok(report(d).byNode.get('gate').some(v=>v.code==='event.detached'));
});

test('a simultaneous host and component outage handoff does not fake a recovery',()=>{
  for(const hostFirst of [false,true]){
    const d=basic(2,7);
    d.hosts=[L.host('host1','server','host',{at:hostFirst?1:3,down:2})];
    node(d,'app').on=['host1'];
    Object.assign(node(d,'app').p,{fault:'all',at:hostFirst?3:1,down:2});
    add(d,'app','gate',{metric:'unavailable'});
    add(d,'app','gate',{metric:'restored'});
    const {u0,u1}=live(d).events;
    assert.deepEqual([u0.firstDispatch,u1.firstDispatch,u0.dispatched,u1.dispatched],[1000,5000,1,1]);
  }
});
test('graded checkpoints retain the CPU floor of the actual edited snapshot interval',()=>{
  const sample=(windowMs,cpu)=>{
    const d=A.designFor('exchange',2,'a');
    Object.assign(d.triggers[0],{windowMs,windowCpu:0});
    node(d,'checkpoint').work={cpu};
    return L.validate(d);
  };
  for(const [ms,cpu,floor] of [[10,0,300],[10000,0,.3],[2000,5,5]]){
    const d=sample(ms,cpu);
    for(const key of ['normal','peak','fault'])assert.equal(node(A.stage(d,key),'checkpoint').extraLoad.cpu,floor);
    assert.equal(node(d,'checkpoint').extraLoad.cpu,cpu);
  }
  const measured=A.measure(sample(10,0),'custom');
  assert.ok(measured.valid&&!measured.pass);
  assert.ok(measured.normalized.some(([,title,a,b])=>title==='额外 CPU ms'&&a===0&&b===300));
});

test('frequency-sensitive work is an editable property of a window, even on an unrelated free component',()=>{
  const d=A.portable(A.designFor('exchange',2));
  assert.equal(node(d,'checkpoint').extraLoad.cpu,.6);
  assert.equal(d.triggers[0].windowNode,'checkpoint');
  d.triggers[0].windowMs=1000;
  assert.equal(node(L.validate(copy(d)),'checkpoint').extraLoad.cpu,3);
  const free=basic();
  node(free,'out').work={cpu:1.5};
  const e=add(free,'app','gate',{mode:'window',windowMs:500,windowNode:'out',windowCpu:3});
  const cost=()=>node(L.validate(copy(free)),'out').extraLoad.cpu;
  assert.equal(cost(),7.5);
  const first=live(free).events.u0.firstSuccess;
  e.windowCpu=4;
  assert.equal(cost(),9.5);
  assert.ok(live(free).events.u0.firstSuccess>first);
  e.windowNode='app';
  assert.equal(cost(),1.5);
  assert.equal(node(L.validate(free),'app').extraLoad.cpu,8);
  e.enabled=false;
  assert.equal(node(L.validate(free),'app').extraLoad,undefined);
  const overridden=A.designFor('exchange',2);
  overridden.triggers[0].windowMs=10;
  node(overridden,'checkpoint').work={cpu:0};
  assert.equal(node(A.stage(overridden,'normal'),'checkpoint').extraLoad.cpu,300);
  overridden.triggers[0].windowNode='match';
  assert.equal(node(A.stage(overridden,'normal'),'checkpoint').extraLoad.cpu,300);
});
