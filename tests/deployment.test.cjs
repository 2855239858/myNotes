// node --test tests/deployment.test.cjs
const test=require('node:test');
const assert=require('node:assert/strict');
for (const file of ['model','traits','deployment','hardware','activities','experiments','decisions','engine'])
  require('../web/playground/'+file+'.js');
const L=globalThis.DesignLab;
const tech=require('../web/playground/technology.json');
const close=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,a+' != '+b);
const roundTrip=d=>L.validate(JSON.parse(JSON.stringify(d)));
const sum=(a,k)=>a.reduce((v,r)=>v+r[k],0);
function chain(...types){
  const d=L.example('empty');
  Object.assign(d.flow,{mode:'steady',seconds:3,drain:4,arrival:'fixed'});
  d.nodes.push(L.makeNode('s','http',0,0,'',{rps:20,kb:1}));
  for(const [i,type] of types.entries()){
    const n=L.makeNode('n'+(i+1),type,200*i+200,0,'',{ms:2,cv:0,copies:1,lanes:8});
    if(L.familyOf(n)==='db')Object.assign(n.p,{scan:0,write:0});
    d.edges.push(L.makeEdge('e'+(i+1),d.nodes.at(-1).id,n.id,{delay:0,mbps:8192}));
    d.nodes.push(n);
  }
  return d;
}
function attach(d,positions=[1],kind='server',settings={}){
  d.hosts??=[];
  const h=L.host('h'+(d.hosts.length+1),kind,'环境 '+(d.hosts.length+1),settings);
  d.hosts.push(h);for(const i of positions)d.nodes[i].on=[h.id];return h;
}
function check(d){
  const r=L.simulate(d);
  assert.equal(r.sent,r.ok+r.failed+r.open);
  for(const k of ['sent','ok','failed'])assert.equal(sum(r.timeline,k),r[k],k+' must sum across snapshots');
  assert.equal(r.timeline.at(-1).open,r.open);
  assert.ok(r.timely>=0&&r.timely<=r.ok);
  for(const n of d.nodes)if(L.isBroker(n)){
    const s=r.nodes[n.id];assert.equal(s.published,s.acked+s.depth+s.exhausted);
  }
  const b=r.background;assert.equal(b.published,b.acked+b.pending+b.failed);
  for(const trace of r.traces.flatMap(t=>Object.values(t))){
    assert.ok(trace.end>=trace.begin);
    for(const span of trace.spans) {
      if(span.done!=null)assert.ok(span.done>=span.arrival);
      if(span.start!=null)assert.ok(span.start>=span.arrival&&(span.done==null||span.done>=span.start));
    }
  }
  for(const m of r.resources.hosts){
    assert.ok(m.peak.mem<=m.limit.ram+1e-6,'RAM must not be overcommitted');
    for(const v of m.timeline){
      assert.ok(v.mem>=-1e-6&&v.mem<=m.limit.ram+1e-6);
      assert.ok(v.volume>=-1e-6);
      for(const k of ['cpu','io','rx','tx'])assert.ok(v[k]>=-1e-6&&v[k]<=1+1e-6);
    }
  }
  return r;
}
test('all 38 profiles have primary references, settings, a valid pair trial and unmodified input',()=>{
  const keys=Object.keys(L.catalog);
  assert.equal(keys.length,38);
  assert.deepEqual(Object.keys(tech).sort(),keys.slice().sort());
  const links=new Set();
  for(const type of keys){
    const v=tech[type];
    for(const k of ['purpose','model','guarantees','ops','scaling','resources','choose'])assert.ok(v[k]?.length>10,type+' '+k);
    assert.ok(v.sources.length>=2);
    for(const [name,url] of v.sources){assert.ok(name.length>1);assert.equal(new URL(url).protocol,'https:');links.add(url);}
    const d=L.reference(type),n=d.nodes.find(x=>x.id==='nt');
    const initial=JSON.stringify(d);
    assert.deepEqual(L.validateTuning(n,L.tune(n)),L.tune(n));
    assert.ok(Object.keys(L.fields(n)).length);
    const other=keys.find(key=>key!==type&&L.catalog[type].family===L.catalog[key].family);
    const rows=L.execute('technologies',d,{left:type,right:other});
    assert.equal(rows.length,2);assert.equal(rows[0].sent,rows[1].sent);
    for(const row of rows){assert.ok(!row.error,type+' '+row.error);assert.ok(Number.isFinite(row.throughput));}
    assert.equal(initial,JSON.stringify(d));
  }
  assert.ok(links.size>=130);
  const sample=require('../web/playground/sql-samples.json');
  assert.deepEqual(sample.queries.map(v=>v.id),[1,4,41]);
  for(const query of sample.queries)for(const db of ['mysql','postgres'])assert.equal(query[db].length,3);
  const measured=require('../web/playground/service-sample.json');
  assert.equal(Math.ceil(Math.max(...measured.samples.map(v=>v.rssMiB))),L.tune(L.makeNode('a','service',0,0)).rss);
});
test('default one host per instance, configurable packing, heterogeneous spread, 100 instances and provider-managed services',()=>{
  const d=chain('service','mysql','s3');
  d.nodes[1].p.copies=100;
  const plan=L.analyze(d).plan;
  assert.equal(plan.nodes.get('n1').count,100);
  assert.equal(plan.machines.size,101);
  assert.equal(plan.nodes.get('n3').hosts.length,0);
  const h1=attach(d,[1,2],'server',{cores:2,units:2});
  let p=L.analyze(d).plan;
  assert.equal(p.nodes.get('n1').count,2);assert.equal(p.machines.get('h1~0').members.length,51);
  const h2=attach(d,[],'server',{cores:8});
  d.nodes[1].p.copies=2;d.nodes[1].on=[h1.id,h2.id];
  p=L.analyze(d).plan;
  assert.deepEqual(p.nodes.get('n1').hosts,['h1~0','h2~0']);
  d.nodes[1].tune={cpuPct:40,workKB:50};
  d.goals={...L.goalDefaults,ordered:1,durable:1};
  assert.deepEqual(roundTrip(d),d);check(d);
  d.nodes[3].on=[h1.id];assert.throws(()=>roundTrip(d),/供应商/);
});
test('a function is portable and legacy probability-based v1 exports migrate to visible policies',()=>{
  const d=chain('lambda');
  assert.equal(L.analyze(d).plan.nodes.get('n1').type,'private');
  Object.assign(d.nodes[1].p,{coldMs:130,cold:2});
  const v=roundTrip(d);assert.equal(v.hosts[0].kind,'lambda');assert.equal(v.hosts[0].boot,130);
  assert.equal(v.nodes[1].on[0],v.hosts[0].id);assert.deepEqual(v,roundTrip(v));check(v);
  v.nodes[1].on=[];assert.equal(L.analyze(v).plan.nodes.get('n1').type,'private');
});
test('import rejects invalid hosts, placements, goals, tuning, bounds and ineligible workloads',()=>{
  for(const bad of [
    d=>d.nodes[1].on=['hMissing'],d=>d.hosts[0].ram=0,d=>d.hosts[0].victim=4,
    d=>d.hosts[0].reserve=d.hosts[0].ram,d=>d.nodes[1].tune={cpuPct:102},d=>d.nodes[1].tune={unknown:5},
    d=>d.nodes[1].tune=JSON.parse('{"__proto__":100}'),d=>d.goals={...L.goalDefaults,slo:-1},
    d=>d.hosts.push({...d.hosts[0]}),d=>d.hosts[0].kind='future',d=>d.nodes[1].on=['h1','h1'],
    d=>d.nodes[0].on=['h1'],d=>d.hosts[0].cores=Infinity,d=>d.hosts[0].min=90,
    d=>d.hosts[0].kind='run',d=>d.hosts[0].kind='lambda',d=>d.hosts[0].kind='keda'
  ]){
    const d=chain('mysql');attach(d);bad(d);assert.throws(()=>roundTrip(d));
  }
  const d=chain('worker');attach(d,[1],'keda');
  assert.match(L.preflight(d).join(''),/队列/);
  assert.throws(()=>L.validHost(L.host('h1','hpa','',{min:0})));
  assert.throws(()=>L.validHost(L.host('h1','lambda','',{podRAM:120})));
  assert.throws(()=>L.validHost(L.host('h1','run','',{podRAM:512,podCPU:4})));
});
test('CPU saturation produces queueing, not a crash. A second core removes most waiting',()=>{
  const d=chain('service','worker');d.nodes[0].p.rps=90;
  d.edges[1].from='s';
  for(const i of [1,2])d.nodes[i].p.ms=8;
  const h=attach(d,[1,2],'server',{cores:1});
  const one=check(d),m=one.resources.hosts[0];
  assert.ok(m.cpuDelay>1000&&one.p95>1000);assert.equal(m.oom+m.crashes,0);
  h.cores=2;
  const two=check(d);assert.ok(two.p95<10&&two.throughput>one.throughput);
  assert.ok(one.p95>two.p95*50);
  assert.equal(two.sent,one.sent);
  h.cores=1;d.nodes[1].tune={cpuPct:20};d.nodes[2].tune={cpuPct:20};
  assert.ok(check(d).p95<10);
});
test('component crash releases pending CPU to its colocated neighbor immediately',()=>{
  const d=chain('service','worker');d.nodes[0].p.rps=1;d.flow.seconds=1;
  Object.assign(d.nodes[1].p,{fault:'all',at:1,down:5,ms:5000});
  d.nodes[2].p.ms=50;Object.assign(d.edges[1],{from:'s',delay:1000});
  attach(d,[1,2],'server',{cores:1});
  const r=check(d);
  assert.ok(r.resources.workloads.n2.cpuWait<1e-6);
  assert.equal(r.nodes.n2.served,1);assert.ok(r.resources.hosts[0].timeline[1].cpu<.06);
});
test('boot-time and run-time RAM exhaustion, capped usage and shared recovery',()=>{
  const d=chain('service','worker');d.edges[1].from='s';
  const h=attach(d,[1,2],'server',{ram:89,cores:2,restart:1});
  let r=check(d),m=r.resources.hosts[0];
  assert.ok(m.blocked&&m.oom);assert.equal(r.failed,r.sent);
  assert.equal(L.analyze(d).bottleneck.cap,0);
  h.ram=95;
  for(const n of d.nodes.slice(1))n.tune={workKB:3072};
  r=check(d);m=r.resources.hosts[0];
  assert.ok(m.oom>=2&&m.crashes>=2&&m.maxDemand>95);assert.ok(r.resources.events.some(e=>e.type==='recover'));
  assert.ok(r.nodes.n1.faults.oom&&r.nodes.n2.faults.oom);
  h.ram=100;assert.equal(check(d).failed,0);
  h.units=2;h.ram=39;d.nodes[1].p.copies=2;
  assert.equal(L.analyze(d).bottleneck.cap,0);
});
test('a scheduled machine failure only takes its residents down and a packaged replica cannot mask it',()=>{
  const d=chain('worker');d.nodes[1].p.copies=3;
  const h=attach(d,[1],'server',{units:1,at:1,down:1,victim:1});
  const shared=check(d);
  assert.equal(shared.failed,20);assert.deepEqual(shared.nodes.n1.timeline.map(v=>v.up),[3,0,3]);
  assert.ok(L.inspect(d,L.analyze(d),shared).issues.some(v=>v.title.includes('共用')));
  h.units=3;
  const spread=check(d);assert.equal(spread.failed,0);assert.deepEqual(spread.nodes.n1.timeline.map(v=>v.up),[3,2,3]);
});
test('IOPS, disk and network limits have different effects, local links bypass the shared NIC',()=>{
  const d=chain('worker','worker');
  const h=attach(d,[1,2],'server',{cores:8});
  d.nodes[1].tune={ioOps:2,ioKiB:20};
  const baseline=check(d);
  h.iops=20;
  const iolimited=check(d);assert.ok(iolimited.p95>baseline.p95*10);
  assert.equal(L.analyze(d).bottleneck.kind,'共享磁盘');
  h.iops=3000;h.diskMB=.2;assert.ok(check(d).p95>1000);
  h.diskMB=125;
  h.nic=1;d.edges[1].kb=50;const local=check(d);
  assert.ok(local.p95<20);
  const h2=attach(d,[2],'server',{nic:1});const remote=check(d);
  assert.ok(remote.p95>1000&&remote.open>0);
  assert.equal(L.analyze(d).bottleneck.kind,'共享网卡');
  assert.ok(remote.resources.hosts[1].peak.rx>.9);
  h.nic=1000;h2.nic=1000;assert.equal(check(d).failed,0);
});
test('a descriptor shortage rejects work without killing the host',()=>{
  const d=chain('socket');
  d.nodes[1].tune={idle:8,socketKB:128};
  const h=attach(d,[1],'server',{files:8});
  const r=check(d);assert.equal(r.failed,r.nodes.n1.faults.files);assert.equal(r.failed,r.sent);
  assert.equal(r.resources.hosts[0].crashes,0);
  h.files=9;assert.equal(check(d).failed,0);
});
test('PostgreSQL work_mem trades memory for temp-file space, point reads use the configured hot set',()=>{
  const d=chain('postgres'),n=d.nodes[1];
  d.nodes[0].p.rps=5;Object.assign(n.p,{scan:100,rows:4});
  n.tune={workMB:2,sortMB:10};
  const h=attach(d,[1],'server',{diskMB:512,storage:.007});
  const full=check(d);
  assert.equal(full.failed,full.nodes.n1.faults.storage);assert.equal(full.sent,full.failed);
  h.storage=1;const spill=check(d);
  n.tune.workMB=10;const ram=check(d);
  assert.ok(spill.p95>ram.p95+30);
  assert.ok(spill.resources.hosts[0].peak.mem<ram.resources.hosts[0].peak.mem);
  n.p.scan=0;n.tune={activeMB:512,bufferMB:32};h.iops=10;
  const miss=check(d);n.tune.bufferMB=512;const cache=check(d);
  assert.ok(miss.p95>cache.p95+90);
  assert.equal(+L.tune(n).pageKB,8);assert.equal(+L.tune(L.makeNode('n','mysql',0,0)).pageKB,16);
});
test('database guarantees affect successful writes, latency, read costs and design warnings',()=>{
  const d=chain('mysql'),n=d.nodes[1];n.p.write=100;
  d.goals={...L.goalDefaults,durable:1};
  n.tune={flushMs:12};
  const sync=check(d);n.tune.flush='defer';
  const deferred=check(d);close(sync.p95-deferred.p95,12);
  assert.ok(L.inspect(d,L.analyze(d),deferred).issues.some(v=>v.level==='bad'&&v.title.includes('丢失')));
  const mongo=chain('mongo'),db=mongo.nodes[1];
  Object.assign(db.p,{copies:2,fault:'one',at:1,down:1,write:100});
  db.tune={voters:2,majority:'one',replicaMs:17};
  const local=check(mongo);db.tune.majority='majority';const confirmed=check(mongo);
  assert.equal(local.nodes.n1.faults.quorum,20);assert.equal(confirmed.failed,20);
  close(confirmed.p95-local.p95,17);
  db.tune.voters=8;assert.throws(()=>roundTrip(mongo));
  const cass=chain('cassandra'),wide=cass.nodes[1];
  Object.assign(wide.p,{copies:3,fault:'one',at:1,down:1,write:100});
  wide.tune={voters:3,writeCL:'majority'};assert.equal(check(cass).failed,0);
  wide.tune.writeCL='all';assert.equal(check(cass).failed,20);
  const lite=chain('sqlite'),p=lite.nodes[1].p;
  Object.assign(p,{write:100,hot:0,lanes:8,writeMs:120});
  assert.equal(roundTrip(lite).nodes[1].p.hot,100);assert.ok(check(lite).p95>1000);
});
test('DynamoDB rounds request units and consistency; impossible item sizes block capacity',()=>{
  const d=chain('dynamo'),n=d.nodes[1];n.tune={itemKB:16};
  assert.equal(L.dynUnits(n,L.tune(n),'scan'),100000);
  assert.equal(L.dynUnits(n,L.tune(n),'write'),16);
  assert.equal(roundTrip(d).nodes[1].p.rowBytes,16384);
  d.nodes[0].p.rps=1200;d.flow.seconds=1;
  const eventual=check(d);n.tune.consistency='strong';
  const strong=check(d);assert.equal(eventual.failed,0);assert.equal(strong.nodes.n1.faults.quota,450);
  n.tune.itemKB=401;assert.equal(L.analyze(d).bottleneck.cap,0);
  const big=check(d);assert.equal(big.nodes.n1.faults.payload,big.sent);
});
test('edge semantics, payload, HTTP connection setup and MQTT acknowledgment affect actual paths',()=>{
  const d=chain('gateway');d.nodes[0].tune={reuse:'fresh',handshake:25,header:1};
  d.nodes[1].tune={authMs:4,bodyKB:2};const r=check(d);close(r.p95,31.002);
  d.nodes[1].tune.bodyKB=1;assert.equal(check(d).failed,r.sent);
  const iot=chain('worker');iot.nodes[0]=L.makeNode('s','iot',0,0,'',{rps:4,kb:1});
  iot.nodes[0].tune={qos:'q2',rtt:80};close(check(iot).p95,162.001);
  const b=chain('lb','worker');
  b.nodes.push(L.makeNode('n3','service',1,1));b.edges.push(L.makeEdge('e3','n1','n3'));
  Object.assign(b.nodes[2].p,{fault:'all',at:0,down:5});
  const random=check(b);b.nodes[1].tune={balance:'healthy'};
  assert.ok(random.failed>0);assert.equal(check(b).failed,0);
});
test('cache key budgets and oversized entries alter downstream demand',()=>{
  for(const [type,tune,expected] of [['redis',{dataset:120,quota:30},25],['memcached',{maxItem:.5},0],['cdn',{bypass:100},0]]){
    const d=chain(type,'mysql');const n=d.nodes[1];n.p.hit=100;n.tune=tune;
    close(L.analyze(d).stat.get('n2').ratio,1-expected/100);
    const r=check(d);assert.equal(r.nodes.n2.arrived,r.sent-r.nodes.n1.hits);
    if(!expected)assert.equal(r.nodes.n2.arrived,r.sent);
  }
  const d=chain('redis');d.nodes[1].tune={clients:1};d.nodes[1].p.ms=80;
  assert.ok(check(d).nodes.n1.faults.quota>0);
});
test('Kafka versus RabbitMQ retention, RF traffic and quorum, ack frees per-replica storage',()=>{
  for(const type of ['kafka','rabbit']){
    const d=chain(type,'worker');d.nodes[1].p.copies=3;
    d.nodes[1].tune=type==='kafka'?{voters:3,minISR:2}:{queueType:'quorum'};
    const r=check(d);assert.equal(r.resources.workloads.n1.bytesWritten,3*r.sent*1024);
    for(const m of r.resources.hosts.slice(0,3)){
      close(m.volume,type==='kafka'?r.sent/1024:0);
      assert.ok(m.peak.rx>0||m.peak.tx>0);
    }
    if(type==='kafka'){
      d.nodes[1].tune.retention=1/3600;const short=check(d);
      assert.ok(short.resources.hosts[0].volume<r.resources.hosts[0].volume);
      d.nodes[1].tune.minISR=3;Object.assign(d.nodes[1].p,{fault:'one',at:1,down:1});
      assert.equal(check(d).nodes.n1.faults.quorum,20);
      d.nodes[1].tune.acks='one';assert.equal(check(d).failed,0);
    }
    const h=attach(d,[1],'server',{storage:.001,ram:8192});
    d.edges[0].kb=800;
    const full=check(d);assert.ok(full.nodes.n1.faults.storage>0);
    assert.ok(full.resources.hosts[0].peak.volume<=h.storage*1024);
  }
});
test('FIFO message groups and Pub/Sub ordering keys put real limits on delivery',()=>{
  const d=chain('sqs','worker');d.nodes[0].p.rps=400;
  d.nodes[1].tune={mode:'fifo',groups:1};d.nodes[2].p.ms=8;
  const fifo=check(d);assert.ok(fifo.nodes.n1.faults.quota>=297);
  assert.equal(L.dispatchSlots(d.nodes[1]),1);
  d.nodes[1].tune.groups=8;assert.ok(check(d).nodes.n1.peakBuffer<fifo.nodes.n1.peakBuffer);
  const pub=chain('pubsub','worker');pub.nodes[1].tune={ordered:1};pub.edges[0].kb=100;
  const limited=check(pub);assert.ok(limited.nodes.n1.faults.quota>0);
  pub.nodes[1].tune.ordered=4;assert.equal(check(pub).failed,0);
});
test('real object size and parity change retained storage; S3 honors its model bandwidth',()=>{
  const d=chain('minio');d.nodes[1].tune={action:'put',drives:8,parity:2};
  d.edges[0].kb=100;
  const r=check(d);close(r.resources.hosts[0].volume,60*100*8/6/1024);
  d.nodes[1].tune.parity=4;assert.ok(check(d).resources.hosts[0].volume>r.resources.hosts[0].volume);
  d.nodes[1].tune.parity=5;assert.throws(()=>roundTrip(d));
  const s=chain('s3');s.edges[0].kb=1024;Object.assign(s.nodes[1].p,{readMB:1,lanes:30});s.flow.seconds=4;
  const slow=check(s);assert.ok(slow.throughput<=1);assert.equal(L.analyze(s).bottleneck.cap,1);
});
test('vector quantization reduces memory but keeps originals; Elasticsearch schedules shard work across cores',()=>{
  const d=chain('vector'),n=d.nodes[1];n.tune={vectors:100000,dims:512};
  const full=check(d).resources.hosts[0];
  n.tune.precision='int8';const q=check(d).resources.hosts[0];
  assert.ok(q.peak.mem<full.peak.mem*.4);assert.ok(q.volume>full.volume);
  const e=chain('elastic');e.nodes[0].p.rps=50;
  Object.assign(e.nodes[1].p,{ms:10,lanes:1});e.nodes[1].tune={shards:8};
  const h=attach(e,[1],'server',{cores:8});
  const fast=check(e);assert.ok(fast.throughput>49);close(fast.p95,10+L.transfer(1,h.nic));
  h.cores=1;const slow=check(e);assert.ok(slow.throughput<14&&slow.p95>1000);
});
test('a failed Pod cannot block healthy colocated Pods or exceed the node limit',()=>{
  const d=chain('worker','service');d.edges[1].from='s';
  const h=attach(d,[1,2],'hpa',{cores:2,units:1,ram:1200,min:1,max:1,podRAM:512});
  d.nodes[1].tune={rss:2000};d.nodes[2].tune={rss:50};
  const r=check(d);assert.equal(r.resources.hosts[0].blocked,false);
  assert.equal(r.nodes.n1.served,0);assert.equal(r.nodes.n2.served,r.sent);
  d.nodes[1].tune={rss:500,workKB:20480};
  const overloaded=check(d);
  assert.equal(overloaded.nodes.n2.served,overloaded.sent);
  assert.ok(overloaded.resources.events.some(v=>v.type==='evict'));
  h.ram=800;
  const a=L.analyze(d);assert.equal(a.plan.nodes.get('n2').fit,0);
  assert.equal(a.bottleneck.cap,0);
});
test('CPU-driven HPA uses live replicas, fractional cores and node capacity',()=>{
  const d=chain('service'),n=d.nodes[1];
  Object.assign(n.p,{ms:100});d.flow.seconds=5;d.nodes[0].p.rps=18;
  const h=attach(d,[1],'hpa',{cores:2,units:1,period:10,min:1,max:4,podCPU:1.8});
  const a=check(d);assert.ok(a.throughput>17);
  close(L.analyze(d).bottleneck.cap,18);
  h.podCPU=1;const b=check(d);assert.ok(b.throughput<10);
  Object.assign(n.p,{ms:2,fault:'one',at:1,down:2});d.nodes[0].p.rps=10;
  const outage=check(d);assert.equal(outage.failed,20);
  assert.deepEqual(outage.nodes.n1.timeline.map(v=>v.up),[1,0,0,1,1]);
  const ex=L.example('elastic'),w=check(ex).resources.workloads.n2;
  assert.equal(w.peakOnline,4);assert.equal(w.desiredPeak,6);
  ex.hosts[0].units=5;assert.equal(check(ex).resources.workloads.n2.peakOnline,6);
});
test('HPA warm-up needs file descriptors and storage as well as CPU and memory',()=>{
  const d=chain('socket');
  Object.assign(d.nodes[1].p,{ms:40,lanes:3});d.nodes[1].tune={idle:70,socketKB:2};
  const h=attach(d,[1],'hpa',{min:1,max:3,units:1,cores:4,files:100,period:1,boot:10,target:40});
  const r=check(d);
  assert.equal(r.resources.workloads.n1.peakOnline,1);
  assert.ok(r.resources.hosts[0].errors.files>0);
  assert.equal(L.analyze(d).plan.nodes.get('n1').fit,1);
  assert.equal(L.sweep(d,{period:5,budget:15000,loss:0}).low,25);
  h.files=300;h.storage=.1;d.nodes[1].tune.volume=65;
  const full=check(d);assert.equal(full.resources.workloads.n1.peakOnline,1);
  assert.ok(full.resources.hosts[0].errors.storage>0);
  assert.equal(L.analyze(d).bottleneck.cap,25);
  h.min=3;
  assert.equal(check(d).resources.workloads.n1.peakOnline,1);
  assert.equal(L.analyze(d).bottleneck.cap,25);
});
test('scale-to-zero, FIFO deadlines, and downstream hold apply to Cloud Run',()=>{
  const d=chain('worker');d.nodes[0].p.rps=1;d.flow.seconds=1;
  const h=attach(d,[1],'run',{min:0,max:1,boot:2500,timeout:1});
  const cold=check(d);assert.equal(cold.failed,1);assert.equal(cold.nodes.n1.faults.timeout,1);
  assert.equal(cold.timeline[1].failed,1);assert.equal(cold.nodes.n1.started,0);
  h.timeout=4;const first=check(d);assert.equal(first.ok,1);assert.ok(first.p95>2500);
  h.min=1;assert.ok(check(d).p95<3);
  h.timeout=1;d.nodes[0].p.rps=25;d.nodes[1].p.ms=2700;
  const over=check(d);assert.equal(over.nodes.n1.faults.timeout,25);
  const p=chain('service','worker');p.nodes[0].p.rps=100;
  Object.assign(p.nodes[1].p,{lanes:32});p.nodes[1].tune={pool:1};p.nodes[2].p.ms=100;
  attach(p,[1],'run',{min:1,max:1,concurrency:32});
  assert.equal(L.analyze(p).plan.nodes.get('n1').lanes,1);
  assert.ok(check(p).throughput<10);
});
test('Lambda startup, CPU from memory, payload size and synchronous invocation quotas',()=>{
  const d=chain('service');d.nodes[0].p.rps=4;d.nodes[1].p.ms=20;
  const h=attach(d,[1],'lambda',{min:1,max:1,podRAM:1769});
  const a=check(d);h.podRAM=512;const b=check(d);
  assert.ok(b.p95>a.p95*3);assert.equal(roundTrip(d).hosts[0].concurrency,1);
  h.podRAM=1769;d.nodes[0].p.rps=20;
  const limited=check(d);assert.equal(limited.failed,30);
  d.nodes[0].p.kb=6145;const big=check(d);assert.equal(big.nodes.n1.faults.payload,big.sent);
  d.nodes[0].p.kb=1;d.nodes[0].p.rps=1;d.flow.seconds=1;
  h.min=0;h.boot=1200;h.timeout=1;
  const first=check(d);assert.equal(first.ok,1);assert.ok(first.p95>1200);
});
test('KEDA polling changes backlog and confirmation time even when foreground looks identical',()=>{
  const d=L.example('queueScale');
  const r=check(d);d.hosts[0].period=30;const s=check(d);
  close(r.p95,s.p95);assert.equal(s.sent,r.sent);assert.equal(r.background.pending,0);
  assert.ok(s.background.peak>10*r.background.peak);assert.ok(s.background.worstDelay>5*r.background.worstDelay);
  const rows=L.compare(d,{id:'h1',key:'period',values:[4,30]});
  assert.equal(rows[0].background.peak,r.background.peak);
});
test('same-graph trial changes one axis without mutating project, editable technology comparisons apply exactly what ran',()=>{
  const d=chain('mysql');const n=d.nodes[1];n.p.scan=50;
  const h=attach(d,[1],'server',{cores:1});
  const before=JSON.stringify(d);
  const rows=L.compare(d,{id:'n1',key:'tune.cpuPct',values:[25]});
  assert.equal(rows.length,2);
  const probes=L.compare(d,{id:h.id,key:'cores',values:[2,4]});assert.equal(probes.length,3);
  const changes={mysql:{p:{lanes:2}},postgres:{tune:{workMB:4,sortMB:10}}};
  const [left,right]=L.benchPair(d,{id:n.id,left:'mysql',right:'postgres',changes});
  assert.equal(left.lanes,2);assert.ok(right.issues.some(v=>v.includes('溢写')));
  const applied=L.variantFor(d,n.id,'postgres',changes);
  close(right.p95,check(applied).p95);assert.deepEqual(applied.nodes[1].on,n.on);
  assert.equal(JSON.stringify(d),before);
  assert.throws(()=>L.applyAxis(d,h.id,'__proto__',5));
});
test('user and business objectives use all offered requests and bill shared hosts once',()=>{
  const d=chain('worker','service');d.nodes[1].p.limit=0;
  d.goals={...L.goalDefaults,p95:3,success:99,slo:99,hourly:3,value:2,budget:.0001};
  const h=attach(d,[1,2],'server',{at:1,down:1});
  const r=check(d);assert.equal(r.timely,0);
  const view=L.inspect(d,L.analyze(d),r);
  assert.equal(view.amounts.items.length,1);assert.equal(view.amounts.exposure,r.failed*2);
  assert.ok(view.scores.every(v=>!v.pass));
  close(view.amounts.amount,r.observedMs*3/36e5);
  assert.ok(view.issues.some(v=>v.title.includes('预算')));
  h.units=2;h.rate=6;close(L.budget(d,L.analyze(d),r).amount,r.observedMs*12/36e5);
});
test('a blocked member of a heterogeneous group never contributes to the capacity sweep',()=>{
  const d=chain('service'),n=d.nodes[1];
  Object.assign(n.p,{copies:2,lanes:1,ms:10});n.tune={rss:1500};
  const a=attach(d,[1],'server',{ram:1024}),b=attach(d,[],'server',{ram:2048});n.on=[a.id,b.id];
  const m=L.analyze(d),c=m.plan.nodes.get('n1');
  assert.equal(c.slots.length,2);assert.equal(c.fit,1);assert.equal(c.count,2);
  assert.equal(m.bottleneck.cap,100);assert.equal(check(d).resources.workloads.n1.online,1);
  assert.equal(L.sweep(d,{period:5,budget:5000,loss:0}).low,100);
  b.ram=1200;assert.equal(L.analyze(d).bottleneck.cap,0);
});
test('application read throttling never reserves idle physical disk time, including after cancellation',()=>{
  const d=chain('minio','service');
  Object.assign(d.flow,{seconds:1,drain:11});
  Object.assign(d.nodes[0].p,{rps:10,kb:1024});
  Object.assign(d.nodes[1].p,{readMB:1,lanes:32});
  Object.assign(d.nodes[2].p,{ms:10,lanes:32});d.nodes[2].tune={ioKiB:1};
  Object.assign(d.edges[1],{from:'s',delay:1100});
  const h=attach(d,[1,2],'server',{diskMB:125,nic:8192});
  for(const fault of ['off','all']){
    Object.assign(d.nodes[1].p,{fault,at:1,down:10});
    const r=check(d);assert.equal(r.nodes.n2.served,10);
    // A single request overlaps a real 8 ms read when MinIO is online.
    assert.ok(r.nodes.n2.meanService<11);assert.ok(r.resources.hosts[0].ioDelay<8);
    if(fault==='all')assert.ok(r.resources.hosts[0].timeline.slice(1).every(x=>x.io<.001));
  }
  h.diskMB=1;d.nodes[1].p.fault='off';
  assert.ok(check(d).nodes.n2.meanService>100);
});
test('slow logical links leave gaps for unrelated transfers on a shared NIC',()=>{
  const d=chain('service','worker','worker');
  Object.assign(d.flow,{seconds:1,drain:12});
  Object.assign(d.nodes[0].p,{rps:10,kb:1024});
  Object.assign(d.nodes[1].p,{ms:1,lanes:32});
  d.edges[1].mbps=8.388608;Object.assign(d.edges[2],{from:'n1',kb:1});
  attach(d,[1],'server',{nic:8192});
  const r=check(d);
  assert.ok(r.links.e2.meanWait>4000);
  assert.ok(r.links.e3.meanWait<1&&r.links.e3.peak<2);
  assert.ok(r.resources.hosts[0].networkDelay<2);
  close(sum(r.resources.hosts[0].timeline,'tx')*1000,L.transfer(1025*10,8192));
});
test('timeouts leave already sent children observable without double-counting responses',()=>{
  const d=chain('service','worker');
  Object.assign(d.flow,{seconds:1,drain:3});d.nodes[0].p.rps=1;
  d.edges[1].delay=2000;d.nodes[2].p.ms=100;
  attach(d,[1],'run',{timeout:1,min:1,max:1});
  const r=check(d);
  assert.equal(r.failed,1);assert.equal(r.nodes.n1.faults.timeout,1);
  close(r.lastSeen,1500+L.transfer(1,8192));assert.ok(r.observedMs>=2602);
  assert.equal(r.nodes.n2.served,1);assert.equal(r.nodes.n2.timeline[2].in,1);
});
test('interrupted CPU intervals are removed exactly once when the host recovers',()=>{
  const d=chain('service');Object.assign(d.flow,{seconds:5,drain:5});d.nodes[0].p.rps=1;
  Object.assign(d.nodes[1].p,{ms:5000,lanes:2});
  attach(d,[1],'server',{cores:1,at:1,down:1});
  const r=check(d);close(sum(r.resources.hosts[0].timeline,'cpu')*1000,r.resources.workloads.n1.cpuMs);
});
test('a scale-to-zero environment with insufficient storage is rejected before queuing',()=>{
  for(const kind of ['run','lambda'])for(const min of [0,1]){
    const d=chain('service');attach(d,[1],kind,{min,max:1});d.nodes[1].tune={volume:550};
    const r=check(d);
    assert.equal(L.analyze(d).bottleneck.cap,0);
    assert.equal(r.failed,r.sent);assert.equal(r.open+r.nodes.n1.queued,0);
    assert.equal(r.resources.workloads.n1.coldStarts,0);
    assert.ok(r.resources.hosts[0].errors.storage);
  }
});
test('replica failure in flight invalidates the old epoch and never charges a phantom record',()=>{
  const d=chain('kafka','worker');
  Object.assign(d.flow,{seconds:1,drain:6});Object.assign(d.nodes[0].p,{rps:1,kb:1024});
  Object.assign(d.nodes[1].p,{copies:3,ms:2});d.nodes[1].tune={voters:3,minISR:3,acks:'all'};
  const h=attach(d,[1],'server',{units:3,diskMB:1,at:1,down:2,victim:2});
  let r=check(d);assert.equal(r.ok,0);assert.equal(r.nodes.n1.faults.quorum,1);
  close(sum(r.resources.hosts,'volume'),0);
  d.nodes[1].tune.minISR=2;
  r=check(d);assert.equal(r.ok,1);assert.deepEqual(r.resources.hosts.slice(0,3).map(v=>v.volume),[1,0,1]);
  close(r.resources.workloads.n1.bytesWritten,2*1048576);
  d.nodes[1].tune.acks='one';Object.assign(h,{units:1,down:0,victim:0,diskMB:512});
  const slow=attach(d,[],'server',{nic:4,at:1,down:1}),fast=attach(d,[]);
  d.nodes[1].on=[h.id,slow.id,fast.id];
  r=check(d);assert.equal(r.ok,1);assert.ok(r.observedMs>r.lastSeen);
  close(r.resources.workloads.n1.bytesWritten,2*1048576);
});
test('independent trials honor the current latency goal without changing either design',()=>{
  const d=chain('service');d.goals={...L.goalDefaults,p95:.001};
  const options={left:'service',right:'worker'};
  assert.ok(L.benchPair(d,options).every(r=>r.timely===0));
  d.goals.p95=5000;
  assert.ok(L.benchPair(d,options).every(r=>r.timely>99));
});
test('a host outage drains thousands of unfulfillable hot writes without recursive grants',()=>{
  const d=chain('cassandra');Object.assign(d.flow,{seconds:1,drain:3});
  d.nodes[0].p.rps=7500;
  Object.assign(d.nodes[1].p,{copies:2,lanes:4096,write:100,hot:100,writeMs:2000});
  d.nodes[1].tune={voters:2,writeCL:'all'};
  attach(d,[1],'server',{units:2,down:1,at:1,victim:1});
  const r=check(d);assert.equal(r.failed,7500);assert.equal(r.open,0);
  assert.equal(r.nodes.n1.faults.host,3750);assert.equal(r.nodes.n1.faults.quorum,3750);
});
test('loss during either host NIC interval fails delivery, propagation alone survives a restart',()=>{
  for(const i of [1,2]){
    const d=chain('service','worker');d.nodes[0].p.rps=1;d.flow.seconds=1;
    Object.assign(d.edges[1],{kb:1024});
    const h=attach(d,[i],'server',{nic:4,at:1,down:1});
    const lost=check(d);
    assert.equal(lost.failed,1);assert.equal(lost.nodes.n2.arrived,0);
    assert.equal(lost.links.e2.interrupted,1);assert.equal(lost.lastSeen,1000);
    assert.ok(L.inspect(d,L.analyze(d),lost).issues.some(v=>v.id==='e2'));
    h.nic=8192;d.edges[1].delay=2000;
    const ok=check(d);assert.equal(ok.ok,1);assert.equal(ok.links.e2.interrupted,0);
    assert.equal(ok.nodes.n2.arrived,1);
  }
});
test('an offline NIC never bypasses its rate limit, and canceled waits end at interruption',()=>{
  const d=chain('service');Object.assign(d.flow,{seconds:1,drain:3});
  Object.assign(d.nodes[0].p,{rps:1,kb:1024});d.edges[0].mbps=8.388608;
  const h=attach(d,[1],'server',{nic:1,at:0,down:0});
  assert.equal(check(d).open,1);
  h.down=1;const offline=check(d);
  assert.equal(offline.failed,1);assert.equal(offline.links.e1.interrupted,1);
  assert.equal(offline.nodes.n1.arrived,0);
  h.at=1;d.nodes[0].p.rps=3;
  const lost=check(d);assert.equal(lost.links.e1.interrupted,3);
  assert.ok(lost.links.e1.peak<=500);close(lost.links.e1.peak,500);
  close(lost.links.e1.meanWait,2000/9);
});
test('a lost slow follower wakes an ISR wait even when predicted completion was beyond drain',()=>{
  const d=chain('kafka','worker');
  Object.assign(d.flow,{seconds:1,drain:6});Object.assign(d.nodes[0].p,{rps:1,kb:1024});
  d.nodes[1].p.copies=3;d.nodes[1].tune={voters:3,minISR:2,acks:'all'};
  const fast=attach(d,[1],'server',{units:2}),slow=attach(d,[],'server',{nic:.5,at:1,down:10});
  d.nodes[1].on=[fast.id,slow.id];
  const yes=check(d);assert.equal(yes.ok,1);assert.equal(sum(yes.resources.hosts,'volume'),2);
  d.nodes[1].tune.minISR=3;
  const no=check(d);assert.equal(no.nodes.n1.faults.quorum,1);assert.equal(no.open,0);
  assert.equal(sum(no.resources.hosts,'volume'),0);
});
test('matched exercises separate disk bytes from IOPS and persistent logs from queued data',()=>{
  const initial=L.example('shop');
  for(const [left,right] of [['mysql','postgres'],['kafka','rabbit']]){
    const {changes}=L.pairedExercise(left,right);
    const rows=L.benchPair(initial,{left,right,changes});
    assert.ok(rows.every(v=>v.sent===10000&&!v.error));
    const [a,b]=rows;
    if(left==='mysql'){
      close(a.diskMiB,117.1875);close(b.diskMiB,58.59375);close(a.p95,b.p95);
      close(a.ioPeak,.375);close(b.ioPeak,.375);
      const d=L.reference(left);attach(d,[1],'server',{diskMB:4});
      const [x,y]=L.benchPair(d,{id:'nt',left,right,changes});
      assert.ok(x.loss>y.loss);
    }else{
      close(a.diskMiB,b.diskMiB);close(a.volume,58.59375);close(b.volume,0);
      assert.ok(rows.every(v=>v.peak===3&&v.hosts===3));
    }
    assert.deepEqual(initial,L.example('shop'));
  }
});
test('counter calibration converts CPU seconds and I/O deltas without double-charging or mutating the model',()=>{
  const d=chain('service');d.nodes[1].tune={workKB:500};
  const sample={count:2000,cpuSeconds:3,localMs:6,rss:130,extraMiB:100,extraOps:40};
  const calibrated=L.measuredVariant(d,'n1',sample),node=calibrated.nodes[1];
  assert.equal(node.p.job,'custom');assert.equal(node.p.ms,6);
  assert.deepEqual(node.tune,{workKB:500,cpuPct:25,rss:130,ioKiB:51.2,ioOps:.02});
  assert.deepEqual(d.nodes[1].tune,{workKB:500});assert.deepEqual(roundTrip(calibrated),calibrated);
  const r=check(calibrated),w=r.resources.workloads.n1;
  close(w.cpuMs,1.5*r.sent);close(w.diskMiB,100*r.sent/2000);
  assert.throws(()=>L.measuredVariant(d,'n1',{...sample,cpuSeconds:20}),/预算/);
  assert.throws(()=>L.measuredVariant(d,'n1',{...sample,count:0}),/次数/);
  assert.throws(()=>L.measuredVariant(d,'n1',{count:2}),/至少/);
  assert.throws(()=>L.measuredVariant(chain('s3'),'n1',sample),/可部署/);
  const e=chain('elastic');e.nodes[1].tune={shards:2};
  const measured=L.measuredVariant(e,'n1',{count:1000,cpuSeconds:2});
  assert.equal(measured.nodes[1].tune.cpuPct,50);
});
test('capacity sweeps use the requested deadline across all offered requests and seeds',()=>{
  const d=chain('worker');d.nodes[1].p.error=20;
  d.goals={...L.goalDefaults,p95:5000};
  const settings={period:2,budget:5,loss:50,repeats:3,slo:95};
  const strict=L.sweep(d,settings);
  for(const row of strict.records){
    assert.equal(row.onTime,Math.min(...row.runs.map(v=>v.onTime)));
    assert.ok(!row.pass||row.onTime>=95);
  }
  const loose=L.sweep(d,{...settings,slo:0});
  assert.ok(loose.low>strict.low);
  assert.ok(L.sweep(d,{...settings,budget:.1}).records.every(row=>!row.onTime));
  assert.throws(()=>L.sweep(d,{...settings,slo:101}),/按时/);
  assert.equal(d.goals.p95,5000);
});
test('mixed fault plans and overload remain causal and conserve requests, messages, and resource budgets',()=>{
  for(let seed=1;seed<=180;seed++){
    const hasBroker=seed%3===0;
    const d=hasBroker?chain('rabbit','worker','mysql'):chain('service','postgres');
    Object.assign(d.flow,{arrival:seed%2?'fixed':'poisson',seed,drain:3});
    d.nodes[0].p.rps=8+seed%17;
    const kind=['hpa','run','server','lambda','server'][seed%5];
    const index=hasBroker?2:1,n=d.nodes[index];if(hasBroker)d.nodes[1].p.early=!!(seed%2);
    Object.assign(n.p,{ms:50*(seed%11+1),fault:['off','all','one','slow'][seed%4],at:1,down:1,queue:seed%18});
    const h=attach(d,[index],kind,{units:1,cores:1+seed%3,min:kind==='hpa'?1:0,max:3,boot:(seed%7)*435,
      timeout:1,cool:1,period:1,ram:seed%9===0?50:1024,restart:1,down:seed%4===0?1:0,at:2});
    if(kind==='server'&&seed%2===0)d.nodes.at(-1).on=[h.id];
    n.tune={workKB:(seed%3)*4096};
    check(d);
  }
});
