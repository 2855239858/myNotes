// Regression fixtures for the experiments linked from each standalone post.
const test=require('node:test');
const assert=require('node:assert/strict');
for(const name of ['model','traits','deployment','hardware','activities','experiments',
  'decisions','diagnostics','interviews','course','workshop','assessment','engine','note-examples'])
  require('../web/playground/'+name+'.js');
const L=globalThis.DesignLab;
const pairings=require('../web/playground/pairings.json');
// The article prints these values before opening the simulator. Keep the
// checked-in predictions independent of the simulation being verified.
const fixtures=require('../web/playground/note-results.json');
test('Every technology has a baseline and a same-family study partner',()=>{
  const types=Object.keys(L.catalog);
  assert.deepEqual(Object.keys(fixtures).sort(),types.sort());
  const pairs=new Set();
  for(const [a,b,question,answer] of pairings){
    assert.notEqual(a,b);
    assert.equal(L.catalog[a].family,L.catalog[b].family);
    const key=[a,b].sort().join('/');
    assert.ok(!pairs.has(key),key);pairs.add(key);
    assert.ok(question.endsWith('？')&&answer.length>=32,question);
  }
  for(const a of types)for(const b of types){
    if(a===b||L.catalog[a].family!==L.catalog[b].family)continue;
    assert.ok(pairs.has([a,b].sort().join('/')),a+' vs '+b);
  }
  for(const key of ['constructor','__proto__','bad-key','',null])assert.equal(L.noteExercise(key),null);
});
for(const [key,expected] of Object.entries(fixtures)){
  test(key+' · article figures survive graph serialization and a single comparison',()=>{
    const exercise=L.noteExercise(key),base=exercise.design;
    const json=JSON.stringify(base),trial=L.noteVariant(base,exercise);
    assert.equal(JSON.stringify(base),json);
    assert.ok(!L.noteChanged(base,exercise));
    assert.ok(L.noteChanged(trial,exercise));
    assert.deepEqual(L.noteExercise(key),exercise);
    const metrics=[base,trial].map(x=>{
      const d=L.validate(JSON.parse(JSON.stringify(x)));
      assert.deepEqual(L.preflight(d),[]);
      const r=L.simulate(d);
      assert.equal(r.sent,r.ok+r.failed+r.open);
      assert.equal(r.background.published,r.background.acked+r.background.pending+r.background.failed);
      return L.noteMetric(d,r,exercise);
    });
    assert.equal(exercise.action,expected.action);
    assert.ok(expected.initial.length && expected.why.length>30);
    for (const m of metrics) {
      assert.equal(m.label,expected.metric);
      assert.equal(m.unit,expected.unit);
    }
    assert.deepEqual(metrics.map(m=>Number(m.value.toFixed(m.places))),expected.values);
  });
}
test('Experiments preserve unrelated changes and reject missing or replaced targets',()=>{
  const ex=L.noteExercise('mysql'),d=L.validate(ex.design);
  d.nodes[0].p.rps=350;
  assert.equal(L.noteVariant(d,ex).nodes[0].p.rps,350);
  L.substitute(d,ex.target,'postgres');
  assert.throws(()=>L.noteVariant(d,ex),/更换/);
  assert.equal(L.noteMetric(d,L.simulate(d),ex),null);
  const host=L.noteExercise('lambda'),detached=L.validate(host.design);
  delete detached.hosts;delete detached.nodes[1].on;
  assert.throws(()=>L.noteVariant(detached,host),/更换/);
});

test('Article measurements follow the chosen outgoing link when another producer shares the destination',()=>{
  for(const [key,expected] of [['memcached',105],['flink',51]]){
    const ex=L.noteExercise(key),d=L.validate(ex.design);
    const i=d.nodes.findIndex(n=>n.id===ex.target);
    const sink=d.nodes[i+1].id;
    d.edges.push(L.makeEdge('extra',d.nodes[i-1].id,sink));
    const result=L.simulate(d);
    assert.ok(result.nodes[sink].arrived>expected);
    assert.equal(L.noteMetric(d,result,ex).value,expected);
  }
});

test('Changing an edge endpoint, detaching the host or bypassing dispatch invalidates only the article action',()=>{
  for(const key of ['lb','lambda','ring']){
    const ex=L.noteExercise(key),d=L.validate(ex.design);
    if(key==='lb'){
      const [,a,b]=d.edges;
      [a.id,b.id]=[b.id,a.id];
    }else if(key==='lambda')delete d.nodes.find(n=>n.id===ex.target).on;
    else d.nodes.find(n=>n.type==='ring').p.policy='parallel';
    assert.ok(!L.noteCompatible(d,ex));
    assert.throws(()=>L.noteVariant(d,ex),/更换/);
    assert.equal(L.noteMetric(d,L.simulate(d),ex),null);
  }
});

test('Every trial keeps the overview goals and counts the selected component’s own work',()=>{
  for(const pair of pairings){
    for(const [left,right] of [pair.slice(0,2),pair.slice(0,2).reverse()]){
      const d=L.reference(left);
      d.flow={...d.flow,seconds:2,mode:'steady',arrival:'fixed'};
      d.nodes[0].p.rps=20;
      d.goals={...L.goalDefaults,p95:25,success:98,slo:93};
      const snapshots=L.benchPair(d,{id:'nt',left,right});
      for(const row of snapshots){
        const n=row.type;
        assert.ok(!row.error, n+': '+row.error);
        assert.equal(row.sent,40,n);
        assert.deepEqual(row.scores.map(s=>s.target),[25,98,93]);
        assert.equal(row.scores[1].value,row.ok*100/row.sent);
        assert.equal(row.scores[2].value,row.timely);
        assert.ok([row.filtered,row.summaries,row.hits,row.reads,row.scans,row.writes,
          row.published,row.acked,row.exhausted,row.retried].every(Number.isFinite),n);
        if(d.edges.some(e=>e.from==='nt'))assert.ok(Number.isInteger(row.forwarded),n);
        else assert.equal(row.forwarded,null,n);
      }
    }
  }
  const sample=L.noteExercise('flink');
  const [one,two]=L.benchPair(sample.design,{id:sample.target,left:'flink',right:'spark',
    changes:{spark:{tune:{emit:'each'}}}});
  assert.equal(one.forwarded,51);
  assert.equal(one.summaries,one.forwarded);
  assert.equal(two.forwarded,2500);
  assert.equal(two.summaries,0);
});
