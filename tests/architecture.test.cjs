// Run with node --test tests/architecture.test.cjs. Keep the simulation
// imports in the same order as the static browser + Web Worker bundle.
const test=require('node:test');
const assert=require('node:assert/strict');
for(const name of ['model','traits','deployment','hardware','activities','experiments','decisions',
  'diagnostics','interviews','course','workshop','assessment','engine','note-examples',
  'triggers','architecture','receipts','architecture-review','system-monitoring','system-ledgers',
  'system-orders','system-geo','system-streams','system-files','system-media','system-social',
  'system-discovery','system-entry','system-partitions'])require('../web/playground/'+name+'.js');
const L=globalThis.DesignLab,A=L.Arch;
const reading=require('../web/playground/architecture-reading.json');
const book=require('../web/playground/syllabus.json');
const ids=Object.keys(A.lessons);
const by=(d,k)=>d.nodes.find(n=>n.role===k);
const edge=(d,a,b)=>d.edges.find(e=>e.from===a&&e.to===b);
const live=d=>L.simulate(d,{trace:false,light:true});
const failures=r=>r.checks.filter(x=>!x.pass).map(x=>x.title+' '+x.actual);
const near=(x,y,tolerance=1e-5)=>assert.ok(Number.isFinite(x)&&Math.abs(x-y)<tolerance,x+' ≠ '+y);

test('chapter index, citations, open questions and replies agree with the live scenarios',()=>{
  assert.equal(book.length,29);
  assert.equal(ids.length,31);
  assert.deepEqual(Object.keys(reading).sort(),[...ids].sort());
  assert.deepEqual(Object.keys(L.interviews).sort(),[...ids].sort());
  assert.equal(book.filter(c=>ids.includes(c.id)).length,26);
  assert.equal(book.filter(c=>ids.includes(c.extra)).length,5);
  assert.equal(new Set(ids.map(k=>reading[k].reply)).size,31);
  for(const id of ids){
    const item=reading[id];
    for(const key of ['gap','journey','incident','ask','reply'])assert.ok(item[key]?.length>12,id+' '+key);
    assert.ok(item.sources.length>=2);
    for(const [label,url] of item.sources)assert.ok(label&&new URL(url).protocol==='https:');
  }
});

for(const id of ids)test('three tiers · two alternative placements/decisions · three scored rounds: '+id,()=>{
  let prev=0;
  for(let level=1;level<=3;level++){
    const d=A.designFor(id,level),b=A.designFor(id,level,'b');
    const start=A.designFor(id,level,'start');
    assert.equal(start.edges.length,0);
    assert.ok(A.gates(start).length>0);
    assert.ok(d.nodes.length>=prev);prev=d.nodes.length;
    assert.notDeepEqual(d,b);
    for(const solution of [d,b]){
      assert.deepEqual(L.validate(JSON.parse(JSON.stringify(solution))),solution);
      const s=A.specOf(solution);
      assert.ok(s.lanes.length>=2&&s.criteria.length&&s.controls.length>=2);
      assert.ok(s.anchors.length>s.lanes.length&&s.variants.every(v=>v.length>8));
      assert.ok(by(solution,s.hazard.key));
      assert.deepEqual(A.gates(solution),[]);
      assert.deepEqual(A.requirements(solution,s).map(x=>x.title),s.criteria.map(c=>c.title));
    }
    const before=JSON.stringify(d);
    const report=A.assess(d,{id,level,reference:true});
    assert.equal(JSON.stringify(d),before);
    assert.ok(report.best>0&&Number.isFinite(report.budget));
    assert.equal(report.refs.length,2);
    for(const [index,r] of report.refs.entries()){
      const spec=A.specOf(index?b:d);
      const key=[id,level,r.label].join(' ');
      assert.deepEqual(r.errors,[],key);
      assert.deepEqual(r.rounds.map(x=>x.round),['normal','peak','fault']);
      const goals=A.requirements(index?b:d);
      for(const round of r.rounds){
        assert.deepEqual(failures(round),[],key+' '+round.round);
        assert.ok(round.story.length>0&&round.facts.length>0,key);
        assert.deepEqual(round.checks.filter(c=>c.group==='safety').map(({title,expected})=>({title,expected})),goals);
        assert.equal(round.lanes.length,spec.lanes.length);
        for(const lane of round.lanes){
          const k=key+' '+lane.name;
          assert.equal(lane.sent,lane.delivered+lane.missing+lane.failed+lane.duplicates+lane.open+(lane.protected||0),k);
          assert.equal(lane.good,lane.delivered-lane.late+(lane.protected||0),k);
          near(lane.ratio,lane.good/lane.sent*100);
          assert.ok(lane.ratio+1e-8>=lane.goal,k);
        }
        assert.ok(round.cost.total>0&&round.unit>0);
        if(round.round==='fault')assert.ok(round.incident?.name,key);
      }
      assert.ok(r.passed,key+' costs '+r.unit+' vs '+r.budget);
      assert.ok(r.points>=85&&r.points<=100);
      assert.equal(r.detail.reduce((z,c)=>z+c.weight,0),100);
    }
    assert.ok(report.refs.some(x=>x.points===100));
  }
});

const bad={
  metrics:['group','raw'],charge:['retry','new'],wallet:['reserve','read'],payment:['state','last'],
  exchange:['priority','size'],hotel:['range','each'],board:['update','max'],places:['distance','box'],
  nearby:['acl','start'],maps:['closure','stale'],mq:['ack','before'],aggregate:['key','none'],
  clicks:['key','id'],objects:['publish','first'],drive:['conflict','last'],image:['guard','finish'],
  vod:['gate','any'],video:['adapt','fixed'],mail:['retry','all'],chat:['cursor','max'],
  notify:['consent','enroll'],feed:['gate','snapshot'],short:['alias','blind'],suggest:['ban','later'],
  crawler:['policy','allow'],scale:['miss','each'],product:['source','cache'],throttle:['outage','open'],
  partition:['move','snapshot'],kv:['repair','direct'],ids:['clock','ignore']
};
test('one independent counterexample per case changes an observable business result',()=>{
  assert.deepEqual(Object.keys(bad).sort(),[...ids].sort());
  const unexpected=[];
  for(const [id,[key,value]] of Object.entries(bad)){
    const d=A.designFor(id,2);d.arch.settings[key]=value;
    const r=live(d).review;
    if(r.pass||!r.checks.some(c=>!c.pass&&c.group==='safety'&&c.fix&&c.actual&&c.expected))
      unexpected.push([id,key,value,failures(r)]);
  }
  assert.deepEqual(unexpected,[]);
});

test('monitoring: global samples, independent timers, per-cell costs and true notification times',()=>{
  for(const [index,rate] of [10000/15,5000000/15,100000000].entries()){
    const level=index+1,d=A.designFor('metrics',level),s=A.specOf(d);
    const r=live(d),t=r.journal;
    assert.equal(s.lanes.length,level+3);
    near(s.sampleRate,rate);
    near(r.review.facts.find(f=>f.label==='成功写入').value,rate);
    assert.ok(t.sample>4000+s.settings.scrape*1000&&t.sample<t.pending&&t.pending<t.fire);
    assert.ok(t.fire+s.settings.wait*1000<t.received);
    near(r.review.facts.find(f=>f.label==='首次送达').value,(t.received-4000)/1000);
    assert.equal(r.lanes.tick.sent,12);
    assert.equal(r.lanes.alarm.sent,1);
    assert.equal(r.nodes.channel.served,1);
    assert.ok(r.review.pass);
  }
  const d=A.designFor('metrics',2);
  d.arch.settings.tags=5;
  const high=live(d);
  assert.ok(!high.review.pass);
  assert.ok(high.review.facts.find(x=>x.label==='活跃序列').value===25000000);
  d.arch.settings.tags=1;
  d.arch.settings.group='mute';
  assert.equal(live(d).lanes.alarm.sent,0);
  d.arch.settings.group='service';
  edge(d,'router','channel').calls=3;
  const repeated=live(d);
  assert.equal(repeated.nodes.channel.served,3);
  assert.equal(repeated.review.facts.find(f=>f.label==='渠道收到').value,3);
  assert.equal(repeated.review.pass,false);
  edge(d,'router','channel').calls=1;
  by(d,'compact').p.policy='parallel';
  assert.ok(live(d).review.checks.some(c=>!c.pass&&c.title==='历史数据可查'));
});

test('same commit obligations for free run, capacity sweep and the workbook',()=>{
  const d=A.designFor('payment',2);
  const w=L.makeNode('counting','flink',0,0,'汇总',{windowMs:22,ms:.1,keep:100});
  w.tune={emit:'count'};
  d.nodes.push(w);
  const target=edge(d,'merge','books');
  target.to='counting';delete target.access;
  d.edges.push(L.makeEdge('after','counting','books',{access:'write'}));
  const r=live(d);
  assert.ok(r.review.checks.some(c=>!c.pass&&c.actual.includes('计数窗口')));
  assert.equal(A.measure(d,'测试').valid,false);
  const sweep=L.sweep(d,{period:3,loss:1,budget:100,slo:95,repeats:1});
  assert.equal(sweep.low,0);
  assert.ok(sweep.records.every(row=>!row.pass));
});

test('a denial arriving after an expensive dispatch is never credited as protection',()=>{
  const d=A.designFor('throttle',2);
  edge(d,'limit','api').from='entry';
  const r=live(d);
  assert.equal(r.lanes.src.protected||0,0);
  assert.ok(r.lanes.src.leaked>0);
  assert.ok(r.review.checks.some(c=>c.title==='先限流再调用'&&!c.pass));
  const graded=A.assess(d,{id:'throttle',level:2}).student;
  assert.equal(graded.passed,false);
  assert.ok(graded.points<=79);
});

test('correct operation, data size, order and durability are required even at very low latency',()=>{
  const negative=[
    ['image',d=>{edge(d,'convert','original').access='write';}],
    ['image',d=>{edge(d,'convert','original').kb=.1;}],
    ['image',d=>{by(d,'convert').p.policy='parallel';}],
    ['exchange',d=>{edge(d,'checkpoint','disk').access='read';}],
    ['exchange',d=>{edge(d,'checkpoint','disk').kb=.5;}],
    ['chat',d=>{by(d,'history').tune={flush:'defer'};}],
    ['drive',d=>{edge(d,'upload','chunks').calls=1;}],
    ['drive',d=>{by(d,'sync').p.policy='parallel';}],
    ['charge',d=>{edge(d,'accept','rail').calls=2;}],
    ['wallet',d=>{by(d,'debit').p.policy='parallel';}],
    ['kv',d=>{d.arch.settings.tombstone=26;}],
    ['metrics',d=>{d.arch.settings.scrape=20;}]
  ];
  for(const [id,change] of negative){
    const d=A.designFor(id,2);change(d);
    const result=live(d);
    assert.ok(!result.review.pass,id+' '+change.toString());
  }
  for(const v of ['a','b']){
    const d=A.designFor('drive',2,v),r=live(d);
    const e=edge(d,'upload','chunks');
    near(r.links[e.id].bytes/r.lanes.src.sent,1024*1024);
    assert.equal(r.lanes.src.counts.chunks_put,r.lanes.src.sent*(v==='a'?8:16));
  }
});

test('a shared host removes all live occupants, yet ignores idle autoscaling reservations',()=>{
  for(const units of [1,2]){
    const d=A.designFor('hotel',3);
    d.hosts=[L.host('h1','server','共同部署',{units})];
    for(const n of d.nodes.filter(n=>n.type==='service'))n.on=['h1'];
    const r=A.measure(L.validate(d),'同机试验'),failure=r.rounds[2];
    assert.equal(r.pass,units===2);
    assert.equal(failure.incident.kind,'host');
    assert.equal(failure.incident.replicas,8/units);
    assert.equal(failure.incident.members.length,4);
    const share=failure.lanes.find(l=>l.key==='src').ratio;
    if(units===1)assert.ok(share<75);else assert.equal(share,100);
  }
  const d=A.designFor('scale',3);
  d.hosts=[L.host('h1','hpa','节点池',{min:2,max:8,units:2,cores:8,period:30,boot:50})];
  by(d,'api').on=['h1'];
  const r=L.simulate(A.stage(d,'fault'),{round:'fault',quotaArrivals:true});
  assert.equal(r.review.incident.replicas,1);
});

test('explicit reads, scans and writes affect the same physical database and provisioned quotas',()=>{
  const base={
    format:'myNotes-system-design',version:1,name:'路径加权',
    flow:{...L.profile(),arrival:'fixed',mode:'steady',seconds:4},
    nodes:[L.makeNode('x','http',0,0,'查',{rps:90}),L.makeNode('y','event',0,0,'存',{rps:10}),
      L.makeNode('db','mysql',0,0,'库',{ms:1,writeMs:4,scanMs:20,scan:0,write:100,cv:0})],
    edges:[L.makeEdge('read','x','db',{access:'read'}),L.makeEdge('write','y','db',{access:'write'})]
  };
  for(const scan of [false,true]){
    base.edges[0].access=scan?'scan':'read';
    const d=L.validate(base),r=live(d),p=L.analyze(d).stat.get('db');
    assert.equal(p.mix.write,10);
    assert.equal(p.mix.scan,scan?90:0);
    near(p.ms,(scan?20:1)*.9+4*.1);
    assert.equal(r.nodes.db[scan?'scans':'reads'],360);
    assert.equal(r.nodes.db.writes,40);
  }
  base.nodes.splice(1,2,L.makeNode('db','dynamo',0,0,'云表',{write:0,scan:0,cv:0,ms:1,writeMs:1}));
  base.nodes[0].p.rps=2000;base.edges.pop();
  for(const op of ['read','write']){
    base.edges[0].access=op;
    const d=L.validate(base);
    assert.equal(L.analyze(d).stat.get('db').local,op==='write'?1000:6000);
    const r=live(d);
    if(op==='write')assert.ok(r.nodes.db.faults.quota>3500);
    else assert.equal(r.failed,0);
  }
});

test('workbook fixes workload and cost floors, keeps economics conditional on correctness',()=>{
  const d=A.designFor('hotel',2);
  d.flow.seconds=1;by(d,'src').p.rps=1;by(d,'book').p.ms=.001;
  const t=A.stage(d,'peak');
  assert.equal(t.flow.seconds,12);assert.equal(by(t,'src').p.rps,42);
  assert.ok(by(t,'book').p.ms>.001);
  const bulk=A.designFor('hotel',2);
  by(bulk,'book').p.copies=30;
  const {student,cut}=A.assess(bulk,{id:'hotel',level:2});
  assert.equal(student.pass,true);
  assert.equal(student.passed,false);assert.ok(student.points<=79);
  assert.ok(cut?.change>0&&cut.copies===29);
  const broken=A.designFor('hotel',2);
  broken.arch.settings.guard='blind';
  const res=A.assess(broken,{id:'hotel',level:2});
  assert.equal(res.student.detail.at(-1).points,0);
  assert.ok(!res.cut);
});

test('v1 persistence restores derived allocations and stable schedules while rejecting incompatible fields',()=>{
  for(const id of ['metrics','drive','kv','charge','board']){
    const a=A.designFor(id,3,'b');
    const before=JSON.stringify(a);
    const copy=L.validate(JSON.parse(before));
    assert.deepEqual(live(copy).review,live(a).review);
    assert.equal(JSON.stringify(a),before);
  }
  const old=L.example('shop');
  assert.ok(!L.validate(A.copy(old)).arch);
  assert.ok(!live(old).review);
  const invalid=[
    d=>d.arch.level=4,d=>d.arch.id='unknown',d=>d.arch.version=42,d=>d.arch.settings.tags=99,
    d=>d.arch.settings.hold=-1,d=>d.arch.settings.eval=1.5,d=>d.arch.settings.fake=1,
    d=>by(d,'rule').role='tsdb',d=>by(d,'tick').clock.every=0,
    d=>by(d,'tick').clock.offset=60,d=>d.edges[0].access='untyped'
  ];
  for(const edit of invalid){
    const d=A.designFor('metrics');edit(d);assert.throws(()=>L.validate(d));
  }
  const d=A.designFor('charge');
  assert.throws(()=>A.assess(d,{id:'image',level:2}));
  d.nodes.push({...by(d,'rail'),id:'sameRole'});
  assert.ok(A.gates(d).some(x=>x.includes('只绑定')));
});

test('capacity changes dashboard traffic, leaves sampling and alert clocks fixed',()=>{
  const d=A.designFor('metrics',2);
  by(d,'query').p.lanes=1;by(d,'query').p.ms=55;
  const probe=L.sweep(d,{period:60,loss:2,budget:500,slo:90,repeats:1});
  assert.ok(probe.low>0&&probe.high>probe.low);
  const counts=probe.records.map(row=>Object.fromEntries(row.runs[0].lanes.map(l=>[l.key,l.sent])));
  for(const item of counts)assert.deepEqual([item.src,item.tick,item.archive],[4000,12,4]);
  assert.deepEqual(counts.slice(0,2).map(k=>k.dash),[480,960]);
});

test('sparse aggregate probes do not rule out a larger passing workload',()=>{
  const d=A.designFor('aggregate',1);
  by(d,'src').p.rps=1;by(d,'read').p.rps=1;
  by(d,'dedup').p.lanes=1;by(d,'dedup').p.ms=6;
  const result=L.sweep(d,{period:12,loss:1,budget:100,slo:95,repeats:1});
  assert.equal(result.records[0].pass,false);
  assert.ok(result.low>2&&result.records.some(r=>r.rate===result.low&&r.pass));
});

test('causal counterexamples fail even with all effects present and a low latency',()=>{
  const image=A.designFor('image',2,'b');
  edge(image,'jobs','convert').to='thumb';
  edge(image,'retry','convert').to='thumb';
  const output=edge(image,'convert','thumb');
  Object.assign(output,{from:'thumb',to:'convert',kb:128});
  delete output.access;
  const exchange=A.designFor('exchange',2);
  for(const e of exchange.edges)for(const k of ['from','to'])
    e[k]=({log:'match',match:'log'})[e[k]]||e[k];
  for(const d of [image,exchange]){
    const x=live(d).review;
    assert.equal(x.pass,false);
    assert.ok(x.checks.some(c=>!c.pass&&c.group==='contract'&&c.title.includes('先后关系')));
    const main=x.lanes.find(l=>l.key==='src');
    assert.ok(main.pass&&main.example.broken.length===2);
    const [a,b]=main.example.broken.map(k=>main.example.steps.find(x=>x.key===k));
    assert.ok(a.end>b.sent);
    assert.ok(A.measure(d,'counterexample').rounds.every(r=>!r.pass));
  }
});

test('a sampled timeline never determines the outcome, and batch writes are counted once',()=>{
  const d=A.designFor('aggregate',2);
  const r=live(d),src=r.lanes.src;
  assert.ok(r.review.pass);
  assert.equal(src.physical.totals_write,r.nodes.window.summaries);
  assert.equal(src.counts.totals_write,src.delivered);
  assert.equal(r.nodes.totals.served,src.physical.totals_write+r.lanes.repair.physical.totals_write+
    r.lanes.read.physical.totals_read);
  assert.ok(src.physical.totals_write<src.delivered);
  const example=r.review.lanes[0].example;
  assert.ok(example.ack<example.elapsed);
  for(const step of example.steps){
    assert.ok(step.sent>=0&&step.sent<=step.first&&step.first<=step.end&&step.end<=example.elapsed);
  }
  edge(d,'window','totals').from='dedup';
  const bypass=live(d);
  assert.ok(!bypass.review.pass);
  assert.ok(bypass.lanes.src.physical.totals_write>bypass.nodes.window.summaries);
  const pay=live(A.designFor('payment',3));
  assert.ok(pay.lanes.src.delivered>128);
  assert.equal(pay.lanes.src.beforeAck.inbox_write,pay.lanes.src.delivered);
});

test('monitoring compares target-minutes, and an oversized store fails the freshness check',()=>{
  const d=A.designFor('metrics',2,'b'),base=A.measure(d,'base');
  d.arch.settings.scrape=3;
  const fast=A.measure(d,'fast');
  for(const x of [base,fast]){
    assert.ok(x.pass);assert.equal(x.basis,'每千目标分钟');
    near(x.total,x.rounds.reduce((s,r)=>s+r.cost.total*r.cells,0));
    assert.ok(x.rounds.every(r=>r.units===10000));
    near(x.unit,x.total/30);
  }
  assert.ok(fast.rounds[0].lanes[0].good===5*base.rounds[0].lanes[0].good);
  assert.ok(fast.total>base.total&&fast.unit>base.unit);
  const big=A.designFor('metrics',2);
  big.arch.settings.tags=5;
  const noRoom=live(big).review;
  assert.equal(noRoom.unit,null);
  assert.equal(noRoom.lanes[0].good,0);
  assert.equal(noRoom.checks.find(x=>x.title==='样本完整与新鲜').pass,false);
  near(noRoom.facts.find(f=>f.label==='每区热块').value,402.331352);
  big.arch.settings.cells='20';
  const rescued=live(big).review;
  assert.ok(rescued.pass);
  near(rescued.facts.find(f=>f.label==='每区热块').value,201.165676);
});

test('falsifying calibration cannot buy a pass, and top ten requires ten readable candidates',()=>{
  const hotel=A.designFor('hotel',2),book=by(hotel,'book');
  book.p.copies=16;
  const baseline=A.measure(hotel,'regular');
  book.tune={cpuPct:0,rss:1};
  const scored=A.assess(hotel,{id:'hotel',level:2,optimize:false}).student;
  near(scored.unit,baseline.unit);
  assert.equal(scored.points,79);
  assert.ok(scored.subtotal>scored.points);
  assert.ok(scored.normalized.some(([,k,v,baseline])=>k==='CPU 占比 %'&&v===0&&baseline===100));
  assert.ok(scored.pass&&!scored.passed&&!scored.efficient);
  assert.equal(book.tune.cpuPct,0);
  const board=A.designFor('board',2,'b'),rank=by(board,'rank');
  assert.equal(rank.tune.returned,15);
  for(const key of ['members','returned']){
    const trial=A.copy(board);
    by(trial,'rank').tune[key]=1;
    const check=live(trial).review.checks.find(c=>c.title==='跨榜完整性');
    assert.ok(!check.pass&&check.actual.includes('1 位'));
  }
});

test('all visible choices explain a trade-off and every one-change trial moves evidence',()=>{
  function signals(result){
    const r=result.review;
    return [r.checks.map(c=>[c.title,c.pass,c.actual]),r.story,r.facts.map(f=>[f.label,f.value]),
      r.lanes.map(l=>[l.key,l.ratio,l.p95,l.ack95]),r.unit,r.fleetCost];
  }
  for(const id of ids){
    const s=A.blueprint(id,3);
    for(const [lane,paths]of Object.entries(s.dependencies)){
      const required=new Set(s.lanes.find(x=>x.key===lane).need.map(k=>k.split(':')[0]));
      for(const path of paths)for(const k of A.split(path))assert.ok(required.has(k),id+'/'+lane+'/'+k);
    }
    for(const level of [1,2,3])for(const variant of ['a','b']){
      const d=A.designFor(id,level,variant),key=[id,level,variant].join('/'),before=JSON.stringify(d);
      const spec=A.specOf(d),fields=A.decisionFields(spec);
      assert.ok(fields.every(c=>c.note?.length>8),key);
      const trials=spec.trials.filter(([k,v])=>fields.some(f=>f.key===k)&&v!==spec.settings[k]);
      assert.ok(trials.length,key);
      const raw=signals(live(d));
      for(const [k,v,prompt] of trials){
        const copy=A.revise(d,{[k]:v});
        assert.ok(prompt.length>12);
        assert.equal(JSON.stringify(d),before);
        assert.deepEqual(copy.arch.settings,{...d.arch.settings,[k]:v});
        assert.notDeepEqual(signals(live(copy)),raw,key+'/'+k);
      }
    }
  }
});

test('parallel renditions allow overlap but every stored segment has its own conversion',()=>{
  const vod=A.designFor('vod',1),normal=live(vod);
  assert.ok(normal.review.pass);
  const {steps}=normal.review.lanes.find(l=>l.key==='src').example;
  assert.ok(steps.find(t=>t.key==='segments_put').sent<steps.find(t=>t.key==='encode').end);
  Object.assign(edge(vod,'encode','segments'),{from:'fan',calls:2,kb:64});
  const bad=live(vod);
  assert.equal(bad.lanes.src.counts.segments_put,bad.lanes.src.counts.encode);
  assert.equal(bad.lanes.src.unpaired,bad.lanes.src.counts.encode);
  assert.ok(!bad.review.pass);
  assert.ok(A.measure(vod,'early write').rounds.every(r=>!r.pass));
  const repeat=A.designFor('vod',1);
  edge(repeat,'encode','segments').calls=2;
  assert.ok(!live(repeat).review.pass);
});

test('business rules and recovery are judged independently on the same records',()=>{
  const d=A.revise(A.designFor('exchange',2),{priority:'size'});
  const r=live(d).review;
  assert.equal(r.checks.find(c=>c.title==='价格、时间和数量守恒').pass,false);
  assert.equal(r.checks.find(c=>c.title==='快照与可恢复日志').pass,true);
  assert.match(r.story.at(-1)[2],/剩余 5 · 成交 6 · 撤销 0/);
  const gap=live(A.revise(A.designFor('chat',2),{cursor:'gap'})).review;
  assert.match(gap.story[0][2],/最大序号 83 · 连续进度 81 · 缺 82/);
  assert.ok(gap.pass);
});

test('comparing technology replacements preserves the role or explicitly loses its IO semantics',()=>{
  const d=A.designFor('metrics',2),original=A.copy(d);
  const [same,other]=L.benchPair(d,{id:'tsdb',left:'prometheus',right:'elastic'});
  assert.ok(same.arch.passed&&same.arch.compatible&&!same.resetIO);
  assert.equal(same.arch.basis,'每千目标分钟');
  assert.ok(!other.arch.passed&&!other.arch.compatible&&other.resetIO>0);
  assert.deepEqual(d,original);
  edge(d,'collect','log').access='write';
  assert.throws(()=>L.validate(d),/连线目标/);
  const app=A.designFor('image',2);
  edge(app,'put','original').access='scan';
  assert.throws(()=>L.validate(app),/全表扫描/);
  const ok=A.designFor('hotel',2);
  const swapped=L.variantFor(ok,'orders','mysql');
  assert.equal(by(swapped,'orders').type,'mysql');
  assert.ok(swapped.edges.some(e=>e.to==='orders'&&e.access==='write'));
});
