// node --test tests/diagnostics.test.cjs
const {test}=require('node:test');
const assert=require('node:assert/strict');
for(const file of ['model','traits','deployment','hardware','activities','experiments','decisions','diagnostics','engine'])
  require('../web/playground/'+file+'.js');
const L=globalThis.DesignLab;
function sample(type,rps=12){
  const d=L.reference(type);
  d.nodes[0].p.rps=rps;
  d.nodes[1].p.copies=1;
  Object.assign(d.flow,{mode:'steady',seconds:2,drain:2,arrival:'fixed'});
  return d;
}
function place(d,kind,props,who=[1]){
  const h=L.host('h'+((d.hosts?.length||0)+1),kind,'同名环境',props);
  (d.hosts??=[]).push(h);
  for(const i of who)(d.nodes[i].on??=[]).push(h.id);
  return h;
}
function check(d,run=true){
  const clean=L.validate(d),a=L.analyze(clean),r=run?L.simulate(clean):null;
  const before=structuredClone([clean,a,r]);
  const i=L.diagnose(clean,a,r);
  assert.deepEqual([clean,a,r],before,'diagnosis changed design, placement or results');
  return i;
}
const issue=(report,code,id)=>{
  const item=report.issues.find(x=>x.code===code&&(!id||x.id===id));
  assert.ok(item,'no '+code+' for '+id);return item;
};
const keys=v=>v.targets.map(t=>t.key);
const owners=v=>v.targets.map(t=>t.owner);
test('host rules share key pairs with the importer; several conflicts survive a single edit',()=>{
  const h=L.host('h1','hpa','测试',{units:1,victim:2,min:4,max:2,ram:100,reserve:100});
  assert.deepEqual(L.hostConflicts(h).map(v=>v.keys),[['reserve','ram'],['victim','units'],['min','max']]);
  assert.throws(()=>L.validHost(h),/100 MiB/);
  const run=L.host('h2','run','',{podCPU:8,podRAM:512});
  assert.deepEqual(L.hostConflicts(run)[0].keys,['podRAM','podCPU']);
  assert.throws(()=>L.validHost(run),/4096.*512/);
  run.podRAM=4096;assert.deepEqual(L.hostConflicts(L.validHost(run)),[]);
  const n=sample('minio').nodes[1];
  assert.deepEqual(L.tuningConflict(n,{parity:5,drives:8}).keys,['parity','drives']);
  assert.throws(()=>L.validateTuning(n,{parity:5,drives:8}),/最多允许 4/);
});
test('links, disconnected inputs and missing queue metric can be located before a run',()=>{
  const d=sample('service');
  d.nodes[0].p.policy='split';d.edges[0].weight=0;
  d.nodes.push(L.makeNode('nt2','rabbit',0,0,d.nodes[1].name));
  place(d,'keda',{});
  const i=check(d,false);
  assert.deepEqual(issue(i,'graph.weight').targets[0],{scope:'edge',owner:'ei',key:'weight'});
  assert.equal(issue(i,'graph.keda').id,'nt');
  assert.equal(issue(i,'graph.output').id,'nt2');
  assert.equal(issue(i,'graph.detached').id,'nt2');
  assert.equal(i.issues.filter(v=>v.blocking).length,L.preflight(d).length);
  assert.equal(issue(check(L.example('empty'),false),'graph.source').targets[0].scope,'palette');
});
test('different occupants of identically configured machines preserve distinct shortfalls',()=>{
  const d=sample('service');
  d.nodes[1].tune={rss:110};d.nodes[1].p.copies=2;
  d.nodes.push(L.makeNode('other','worker',300,0,'同名'));
  d.nodes[2].tune={rss:50};
  d.edges.push(L.makeEdge('e2','nt','other'));
  place(d,'server',{ram:100,units:2},[1,2]);
  for(const simulate of [false,true]){
    const i=check(d,simulate);
    for(const [id,expected,hasB] of [['h1~0',/160 \/ 100 MiB，缺 60 MiB/,true],['h1~1',/110 \/ 100 MiB，缺 10 MiB/,false]]){
      const v=i.byUnit.get(id).find(x=>x.code==='machine.oom');
      assert.equal(v.host,id);assert.match(v.evidence,expected);
      assert.equal(owners(v).includes('other'),hasB);
      assert.ok(keys(v).includes('ram'));
    }
  }
});
test('several hard startup limits give different metrics even after the first rejection',()=>{
  const d=sample('socket');
  d.nodes[1].tune={idle:100,volume:1200,rss:100};
  place(d,'server',{ram:50,files:80,storage:1});
  for(const i of [check(d,false),check(d)]){
    assert.equal(issue(i,'machine.oom').meter,'ram');
    assert.match(issue(i,'machine.storage').evidence,/1,200 \/ 1,024 MiB/);
    assert.match(issue(i,'machine.files').evidence,/100 \/ 80 个/);
  }
});
test('Pod placement keeps separate CPU, memory and start-time disk constraints',()=>{
  const d=sample('service');
  const h=place(d,'hpa',{units:1,cores:2,ram:2000,podCPU:1,podRAM:1000,min:1,max:6,storage:1});
  d.nodes[1].tune={volume:800};
  const v=issue(check(d,false),'pods');
  assert.match(v.title,/1 \/ 6/);assert.match(v.evidence,/共 2 个.*1,600 MiB.*1,024 MiB/);
  for(const key of ['storage','cores','podRAM'])assert.ok(keys(v).includes(key));
  h.cores=8;h.storage=8;
  const mem=issue(check(d,false),'pods');
  assert.ok(!keys(mem).includes('cores')&&keys(mem).includes('ram'));
  h.min=h.max=1;
  assert.ok(!check(d,false).issues.some(v=>v.code==='period'||v.code==='pods'));
});
test('unstartable serverless volumes and container RAM point at their own budgets',()=>{
  for(const kind of ['run','lambda']){
    const d=sample('service');
    d.nodes[1].tune={volume:550};
    place(d,kind,{min:0,max:1,podRAM:512});
    for(const i of [check(d,false),check(d)]){
      const v=issue(i,'startup');
      assert.ok(keys(v).includes('volume'));assert.match(v.evidence,/550 \/ 512/);
      assert.equal(keys(v).includes('podRAM'),kind==='run');
    }
    const down=issue(check(d),'fault.down');
    assert.ok(keys(down).includes('volume')&&!keys(down).includes('boot'));
  }
  const d=sample('service');
  d.nodes.push(L.makeNode('other','worker',300,0,'同名'));
  d.nodes[1].tune={rss:700};d.nodes[2].tune={rss:750};
  d.edges.push(L.makeEdge('e2','ns','other'));
  place(d,'hpa',{units:1,cores:2,min:1,max:1,podRAM:512,ram:1200},[1,2]);
  const i=check(d);
  for(const [id,value] of [['nt',700],['other',750]]){
    const v=issue(i,'fault.down',id);
    assert.ok(keys(v).includes('podRAM')&&!keys(v).includes('ram'));
    assert.equal(v.targets.find(x=>x.key==='rss').owner,id);
    assert.ok(v.evidence.includes(value+' / 512'));
  }
});
test('per-message limits name the offending link even when its traffic share is tiny',()=>{
  const d=sample('sqs',500);
  d.nodes[0].p.kb=1;
  d.nodes.push(L.makeNode('big','http',300,0,'图片请求',{kb:2048,rps:1}));
  d.edges.push(L.makeEdge('biglink','big','nt'));
  for(const [i,kind] of [[check(d,false),'payload'],[check(d),'fault.payload']]){
    const v=issue(i,kind);
    assert.match(v.evidence,/图片请求.*2,048.*1,024/);
    assert.ok(owners(v).includes('biglink')&&!owners(v).includes('ei'));
  }
});
test('actual refused allocations have a different meaning from admitted usage peaks',()=>{
  const d=sample('kafka',500);
  place(d,'server',{storage:.001});
  const i=check(d);
  assert.match(issue(i,'machine.storage').evidence,/申请峰值.*当时还差/);
  assert.ok(keys(issue(i,'fault.storage')).includes('storage'));
  const svc=sample('service');
  svc.nodes[1].tune={workKB:20480,rss:45};
  place(svc,'server',{ram:60});
  const oom=issue(check(svc),'machine.oom');
  assert.ok(keys(oom).includes('workKB'));
  assert.match(oom.evidence,/申请峰值/);
});
test('diagnostics locate replica and guarantee settings, not just the requested goal',()=>{
  for(const type of ['sqlite','mongo','rabbit','kafka']){
    const d=sample(type);d.goals={...L.goalDefaults,strong:1,durable:1};
    if(type==='rabbit')d.nodes[1].tune={queueType:'quorum'};
    const i=check(d,false),keysFor=keys(issue(i,'durable'));
    assert.ok(keysFor.includes(type==='sqlite'?'type':'copies'));
    if(type==='mongo')assert.equal(issue(i,'mongo').targets[0].key,'type');
    if(type==='kafka')assert.ok(keysFor.includes('voters')&&keysFor.includes('minISR'));
  }
  const d=sample('kafka',2);
  d.nodes[1].p.copies=2;d.nodes[1].tune={heap:1500,minISR:2,voters:2};
  place(d,'server',{ram:1024});place(d,'server',{ram:2048});
  const i=check(d,false);
  assert.ok(!i.issues.some(v=>v.code==='pages'));
  assert.ok(keys(issue(i,'quorum')).includes('minISR'));
  d.nodes[1].tune.minISR=3;
  assert.match(issue(check(d,false),'copies').evidence,/3 > .*2/);
});
test('a write-only database does not direct learners to point-read latency',()=>{
  const d=sample('mysql',500);
  Object.assign(d.nodes[1].p,{scan:0,write:100,writeMs:3,lanes:1});
  const v=issue(check(d,false),'bound');
  assert.ok(keys(v).includes('writeMs')&&!keys(v).includes('ms'));
  const svc=sample('service',10);Object.assign(svc.nodes[1].p,{lanes:1,ms:100.1});
  assert.match(issue(check(svc,false),'bound').evidence,/10 > .*9.99/);
});
test('close budgets retain a visible difference and point to the actual price source',()=>{
  const d=sample('service',10);
  d.goals={...L.goalDefaults,hourly:1.8,budget:.00099999997};
  const v=issue(check(d),'budget');
  assert.match(v.evidence,/¥0\.001 > ¥0\.00099999997/);
  assert.deepEqual(keys(v),['budget','hourly','copies']);
  place(d,'server',{rate:2});
  assert.deepEqual(keys(issue(check(d),'budget')),['budget','units','rate']);
  const cloud=sample('service',10);
  cloud.goals={...d.goals};
  place(cloud,'run',{min:1,max:1,rate:2,perCall:.5});
  assert.deepEqual(keys(issue(check(cloud),'budget')),['budget','rate','perCall']);
});
test('same-name controls are identifiable and untested guarantees are informational',()=>{
  const d=sample('dynamo');
  d.nodes[0].name=d.nodes[1].name='交易';
  assert.equal(L.diagnosticName(d,d.nodes[0]),'交易（ns）');
  assert.equal(L.diagnosticName(d,d.nodes[1]),'交易（nt）');
  d.goals={...L.goalDefaults,strong:1};
  d.nodes[1].p.write=100;
  assert.equal(issue(check(d,false),'strong').level,'info');
  assert.match(issue(check(d),'strong').detail,/本轮未执行读取/);
  d.nodes[1].p.write=0;
  assert.equal(issue(check(d),'strong').level,'bad');
  const sql=sample('sqlite');
  sql.nodes[1].p.write=0;sql.goals={...L.goalDefaults,durable:1};
  assert.equal(issue(check(sql),'durable').level,'info');
});
test('startup and later runtime OOMs do not blame each other’s hosts',()=>{
  const d=sample('service');
  d.nodes[1].p.copies=2;
  d.nodes[1].tune={workKB:20480,rss:80};
  place(d,'server',{ram:90});place(d,'server',{ram:50});
  const i=check(d);
  const start=issue(i,'startup'),runtime=issue(i,'fault.oom');
  assert.match(start.evidence,/80 \/ 50 MiB，缺 30 MiB/);
  assert.ok(owners(start).includes('h2')&&!owners(start).includes('h1'));
  assert.ok(owners(runtime).includes('h1')&&!owners(runtime).includes('h2'));
});
test('existing presets and every catalog item resolve to real, addressable settings',()=>{
  const designs=[...Object.keys(L.examples).map(k=>L.example(k)),
    ...Object.keys(L.catalog).map(k=>L.reference(k)),...Array.from({length:40},(_,i)=>L.activity(i+1).design)];
  for(const d of designs){
    const clean=L.validate(d),a=L.analyze(clean);
    const i=L.diagnose(clean,a,null);
    for(const v of i.issues){
      assert.ok(v.code&&v.targets.length,JSON.stringify([d.name,v]));
      for(const {scope,owner,key} of v.targets){
        const n=clean.nodes.find(n=>n.id===owner);
        if(scope==='host')assert.ok(key in a.plan.groups.get(owner));
        if(scope==='tune')assert.ok(key in L.fields(n));
        if(scope==='part')assert.ok(key==='type'||key in n.p);
        if(scope==='edge')assert.ok(key in clean.edges.find(e=>e.id===owner));
        if(scope==='flow')assert.ok(key in d.flow);
        if(scope==='goal')assert.ok(key in L.goalDefaults);
      }
    }
  }
});
