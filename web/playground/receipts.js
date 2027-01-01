/* Measure outcomes when the last required effect actually completes. An
 * enqueue ACK, cache shortcut and a durable write are separate observations.
 * Keep tickets only while the corresponding event is live. */
(() => {
  'use strict';
  const L=globalThis.DesignLab,A=L.Arch;
  const at95=a=>a.length?a.sort((x,y)=>x-y)[Math.ceil(a.length*.95)-1]:null;
  const parse=need=>need.map(expr=>expr.split('|').map(x=>{
    const [role,num]=x.split(':');return {role,n:+num||1};
  }));
  const each=(r,fn)=>{if(Array.isArray(r))for(const item of r)each(item,fn);else if(r)fn(r);};
  function observe(d){
    const spec=A.specOf(d),lanes=new Map();
    const tests=new Map(),required=new Map(),journal={};
    const triggered=new Set(spec.lanes.filter(l=>l.triggered).map(l=>l.key));
    // A successful producer invocation creates a private branch token.
    // Segments from different renditions can finish out of order, but a
    // sibling branch cannot claim another rendition's conversion.
    const pairs=spec.pairs||{},paired=new Set(Object.values(pairs));
    const branches=new WeakMap();
    function descend(trace,role){
      if(!trace||!pairs[role])return trace;
      const child=Object.create(trace);
      branches.set(child,{key:pairs[role],used:false});
      return child;
    }
    let emit;
    for(const lane of spec.lanes){
      const {key,name,ms,api=ms,goal}=lane;
      const row={key,name,ms,api,goal,sent:0,accepted:0,delivered:0,good:0,missing:0,late:0,
        failed:0,duplicates:0,miss:{},counts:{},physical:{},precedence:{},beforeAck:{},lag:[],wait:[],perSecond:[]};
      lanes.set(key,row);tests.set(key,parse(lane.need));
      required.set(key,Object.fromEntries(tests.get(key).flat().map(v=>[v.role,v.n])));
    }
    function launch(trace,n,begin){
      const row=lanes.get(n.role);
      if(!row)return;
      row.sent++;
      // Non-enumerable so sampled traces sent back to the UI do not carry
      // a reference to the entire run or leak internal bookkeeping.
      Object.defineProperty(trace,'activity',{value:{row,begin,pending:0,ack:null,done:false,failed:false,
        hits:Object.create(null),first:Object.create(null),last:Object.create(null),ready:Object.create(null),dispatch:Object.create(null),sizes:Object.create(null)}});
    }
    function dispatch(trace,role,now){
      if(role)each(trace?.activity,t=>t.dispatch[role]??=now);
    }
    function record(trace,role,now,kb,sentAt){
      if(!role)return;
      // One batched write may vouch for hundreds of members. Charge
      // and count the physical operation once per participating flow.
      if(paired.has(role)){
        const branch=branches.get(trace);
        if(!branch||branch.key!==role||branch.used)
          each(trace?.activity,t=>{t.row.unpaired=(t.row.unpaired||0)+1;});
        else branch.used=true;
      }
      const physical=Array.isArray(trace?.activity)?new Set():null;
      each(trace?.activity,t=>{
        if(!physical?.has(t.row)){
          t.row.physical[role]=(t.row.physical[role]||0)+1;
          physical?.add(t.row);
        }
        const count=t.hits[role]=(t.hits[role]||0)+1;
        if(count===1)t.first[role]=now;
        t.last[role]=now;
        // An authorized retry may read the same prerequisite again. Compare
        // with the first full set (e.g. all video renditions), not a later retry.
        if(count===(required.get(t.row.key)[role]||1))t.ready[role]=now;
        if(kb!=null)t.sizes[role]=Math.min(t.sizes[role]??Infinity,kb);
        const raw=role.replace(/_(write|read|scan|put|get)$/,'');
        // A PUT and a later GET can target the same object store. Keep
        // each operation's own dispatch time when evaluating precedence.
        if(raw!==role)t.dispatch[role]=Math.min(t.dispatch[role]??Infinity,sentAt??t.dispatch[raw]);
        t.row.counts[role]=(t.row.counts[role]||0)+1;
      });
    }
    function finish(t,now){
      if(t.done||t.pending||t.ack===null)return;
      t.done=true;
      const row=t.row;
      if(t.failed){
        const protectedRole=spec.lanes.find(v=>v.key===row.key).protect;
        if(t.policy&&t.dispatch[protectedRole]!=null)row.leaked=(row.leaked||0)+1;
        if(t.policy&&t.dispatch[protectedRole]==null&&t.ack-t.begin<=row.api){
          row.protected=(row.protected||0)+1;
          row.good++;return;
        }
        row.failed++;return;
      }
      const rules=tests.get(row.key);
      let missing=false;
      for(const any of rules)if(!any.some(({role,n})=>(t.hits[role]||0)>=n)){
        const k=any.map(v=>v.role).join('|');row.miss[k]=(row.miss[k]||0)+1;missing=true;
      }
      const lane=spec.lanes.find(v=>v.key===row.key);
      for(const [k,min] of Object.entries(lane.min||{})){
        if(t.hits[k]&&!(t.sizes[k]>=min-1e-8)){
          row.miss[k]=(row.miss[k]||0)+1;row.undersized=(row.undersized||0)+1;missing=true;
        }
      }
      // Some jobs may carry the complete content or a pointer. Check
      // actual bytes and causal evidence on each ticket, never an average.
      const bad=lane.evidence?.(t);
      if(bad){row.miss[bad]=(row.miss[bad]||0)+1;missing=true;}
      if(missing){row.missing++;return;}
      if(lane.once?.some(k=>t.hits[k]>1)){row.duplicates++;return;}
      // Count *all* causally ordered outcomes. The small evidence sample
      // below is for inspection only. Concurrent starts cannot earn credit
      // by making the second operation arbitrarily slow.
      for(const left of Object.keys(t.ready))for(const right of Object.keys(t.dispatch)){
        if(t.ready[left]<=t.dispatch[right]){
          const k=left+'>'+right;
          row.precedence[k]=(row.precedence[k]||0)+1;
        }
      }
      for(const k of Object.keys(t.ready))if(t.ready[k]<=t.ack)
        row.beforeAck[k]=(row.beforeAck[k]||0)+1;
      const elapsed=now-t.begin;
      row.delivered++;row.lag.push(elapsed);
      spec.react?.({key:row.key,begin:t.begin,now,emit,journal,hits:t.hits});
      if(elapsed<=row.ms&&t.ack-t.begin<=row.api)row.good++;
      else row.late++;
      const sec=Math.floor(now/1000);
      row.perSecond[sec]=(row.perSecond[sec]||0)+1;
      // Keep one illustration, preferring a counterexample. The rubric
      // uses the complete counters above, independent of the retained example.
      const broken=lane.before.find(([a,b])=>!(t.ready[a]<=t.dispatch[b]));
      if(!row.example||!row.example.broken&&(broken||elapsed>row.example.elapsed))
        row.example={begin:t.begin,ack:t.ack,end:now,elapsed,broken,dispatch:t.dispatch,
          hits:t.hits,first:t.first,last:t.last};
    }
    function accept(trace,success,now){
      each(trace.activity,t=>{
        t.ack=now;t.failed||=!success;
        if(success){t.row.accepted++;t.row.wait.push(now-t.begin);}
        finish(t,now);
      });
    }
    function asyncWork(trace){
      const a=trace?.activity;
      each(a,t=>t.pending++);
      return (success,now)=>each(a,t=>{
        t.pending--;t.failed||=!success;finish(t,now);
      });
    }
    function batch(trace,members){
      const result={...trace};
      Object.defineProperty(result,'activity',{value:members.map(([item])=>item.trace?.activity)});
      return result;
    }
    function report(){
      for(const row of lanes.values()){
        row.p95=at95(row.lag);row.ack95=at95(row.wait);
        row.ratio=row.sent?100*row.good/row.sent:0;
        row.open=row.sent-row.failed-row.delivered-row.missing-row.duplicates-(row.protected||0);
        delete row.lag;delete row.wait;
      }
      return Object.fromEntries(lanes);
    }
    function refuse(trace,role){
      each(trace?.activity,t=>{
        const lane=spec.lanes.find(l=>l.key===t.row.key);
        if(role&&lane.refusal===role)t.policy=true;
      });
    }
    return {launch,record,dispatch,descend,accept,asyncWork,batch,report,journal,refuse,
      triggered:n=>triggered.has(n.role),listen:fn=>{emit=fn;}};
  }
  A.observe=observe;
})();
