// node --test tests/interview.test.cjs
const test=require('node:test');
const assert=require('node:assert/strict');
for(const name of ['model','traits','deployment','hardware','activities','experiments',
  'decisions','diagnostics','interviews','assessment','engine'])require('../web/playground/'+name+'.js');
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
  assert.equal(Object.keys(L.interviews).length,10);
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
