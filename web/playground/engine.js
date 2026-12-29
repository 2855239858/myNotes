/* Seeded, open-loop discrete-event simulation. One root owns one final result
 * regardless of cache hits, fan-out, retries or the number of successful leaves. */
(() => {
  'use strict';
  const L=globalThis.DesignLab;
  const {assert,limits,familyOf,isSource,isBroker,serial,scanIO,pointMs,transfer,dispatchSlots}=L;
  function random(seed,text) {
    for (let k=0;k<text.length;k++) seed=Math.imul(seed^text.charCodeAt(k),16777619);
    return ()=>{
      let z=seed=(seed+0x6D2B79F5)|0;
      z=Math.imul(z^z>>>15,z|1);z^=z+Math.imul(z^z>>>7,z|61);
      return ((z^z>>>14)>>>0)/4294967296;
    };
  }
  // Mean-preserving log-normal service time with user-selected coefficient of variation.
  function jitter(cv,rng) {
    if (!cv) return ()=>1;
    const variance=Math.log1p((cv/100)**2),sigma=Math.sqrt(variance);
    return ()=>Math.exp(sigma*Math.sqrt(-2*Math.log(1-rng()))*Math.cos(2*Math.PI*rng())-variance/2);
  }
  class Calendar {
    heap=[];
    seq=0;
    add(t,fn) {
      const h=this.heap;
      assert(h.length<limits.pending,'同时在途的事件过多，请缩短输入时长或减少扇出。');
      const event={t,fn,index:this.seq++};
      let i=h.length;
      while(i>0) {
        const parent=(i-1)>>1;
        if(h[parent].t<=t) break;
        h[i]=h[parent];i=parent;
      }
      h[i]=event;
    }
    before(a,b) {return a.t===b.t?a.index<b.index:a.t<b.t;}
    pop() {
      const h=this.heap,e=h[0],tail=h.pop();
      if (h.length) {
        let i=0;
        while (i*2+1<h.length) {
          let j=i*2+1;
          if (j+1<h.length&&this.before(h[j+1],h[j])) j++;
          if (this.before(tail,h[j])) break;
          h[i]=h[j];i=j;
        }
        h[i]=tail;
      }
      return e;
    }
  }
  class FIFO {
    q=[];offset=0;
    get size(){return this.q.length-this.offset;}
    push(item){this.q.push(item);}
    take(){
      const first=this.q[this.offset];this.q[this.offset++]=undefined;
      if(this.offset>=512&&2*this.offset>=this.q.length) {this.q=this.q.slice(this.offset);this.offset=0;}
      return first;
    }
  }
  const quantile=(sorted,q)=>sorted.length?sorted[Math.ceil(sorted.length*q)-1]:null;
  function emptySecond() {
    return {sent:0,ok:0,failed:0,open:0,waiting:0,published:0,acked:0,p95:null};
  }
  function simulate(input,options={}) {
    const d=L.validate(input);
    const issues=L.preflight(d);
    assert(!issues.length,issues[0]);
    const g=L.graph(d), f=d.flow, a=L.analyze(d);
    const base=options.rate??a.base;
    const inputCount=a.offered.reduce((v,r)=>v+r,0)*(base/a.base);
    const tooLarge='单轮最多模拟 '+limits.arrivals.toLocaleString('en-US')+' 个入口请求，请缩短输入时长或降低速率。';
    assert(inputCount<=limits.arrivals,tooLarge);
    const timeline=[],latencies=[],current=[],cal=new Calendar();
    const stop=(f.seconds+f.drain)*1000;
    // Keep a bounded sample, independent of the random stream. Timelines
    // annotate the actual events, never schedule work or alter the workload.
    const sampleLimit=options.rate||options.trace===false?0:Math.min(64,Math.floor(3200/f.seconds));
    const samples=Array.from({length:f.seconds},()=>[]);
    let now=0,second=emptySecond(),sent=0,ok=0,failed=0,visits=0,emitted=0,liveCalls=0,lastSeen=0,openPeak=0;
    const background={enabled:d.nodes.some(n=>n.p.early),published:0,acked:0,failed:0,
      pending:0,peak:0,last:0,totalDelay:0,worstDelay:0,loss:0};
    const at=(t,fn)=>{if(t<stop)cal.add(t,fn);};
    const wires=new Map(d.edges.map(e=>[e.id,{e,free:0,count:0,bytes:0,wait:0,transmit:0,peak:0}]));
    const states=new Map(d.nodes.map(n=>{
      const p=n.p;
      return [n.id,{n,p,kind:familyOf(n),links:g.out.get(n.id).map(e=>wires.get(e.id)),
        route:random(f.seed,n.id+'route'),mix:random(f.seed,n.id+'mix'),errors:random(f.seed,n.id+'errors'),
        hotDraw:random(f.seed,n.id+'hot'),
        vary:jitter(p.cv,random(f.seed,n.id+'duration')),active:new Set(),waiting:new FIFO(),
        ready:new FIFO(),acks:new FIFO(),windows:new Set(),pumping:false,dispatching:false,
        depth:0,inflight:0,online:p.copies||0,slowed:false,
        instances:Array.from({length:p.copies||0},()=>({used:0,disk:0})),hotQueue:new FIFO(),lockHolder:null,
        updateTime:0,busyTime:0,possible:0,loadTime:0,slotTime:0,peakUsage:0,secondIn:0,
        rateWindow:-1,accepted:0,arrived:0,served:0,serviceTime:0,waitTime:0,started:0,
        faults:{full:0,down:0,error:0,limit:0,overflow:0,crash:0},timeline:[],
        hits:0,filtered:0,reads:0,writes:0,scans:0,published:0,acked:0,retried:0,exhausted:0,
        peakWait:0,peakBuffer:0,lastClear:null}];
    }));
    const brokers=[...states.values()].filter(s=>isBroker(s.n));
    const update=s=>{
      const elapsed=now-s.updateTime;
      if(elapsed>0) {
        s.busyTime+=s.active.size*elapsed;
        s.possible+=s.online*s.p.lanes*elapsed;
        s.updateTime=now;
      }
    };
    function snapshot() {
      let waiting=0;
      for(const s of states.values()) {
        if (!isSource(s.n)) update(s);
        const usage=s.possible?s.busyTime/s.possible:0;
        s.peakUsage=Math.max(s.peakUsage,usage);
        s.loadTime+=s.busyTime;s.slotTime+=s.possible;
        const backlog=s.waiting.size+s.depth+s.windows.size;
        waiting+=backlog;
        s.timeline.push({in:s.secondIn,q:backlog,usage,active:s.active.size,up:s.online,slow:s.slowed});
        s.secondIn=0;s.busyTime=0;s.possible=0;
      }
      current.sort((x,y)=>x-y);
      second.p95=quantile(current,.95);current.length=0;
      second.open=sent-ok-failed;second.waiting=waiting;
      timeline.push(second);second=emptySecond();
    }
    function countIn(s){s.arrived++;s.secondIn++;}
    function route(s,kb,done,trace,owner) {
      if (!s.links.length) return done(true);
      let targets=s.links;
      if(s.p.policy==='split') {
        // Distribute competing consumers' work among online subscribers.
        // Ordinary weighted routers retain their configured weights.
        if (isBroker(s.n)) targets=targets.filter(w=>states.get(w.e.to).online&&w.e.weight>0);
        const total=targets.reduce((sum,w)=>sum+w.e.weight,0);
        let pick=total*s.route();
        const chosen=targets.find(w=>(pick-=w.e.weight)<0)||targets.find(w=>w.e.weight>0);
        targets=[chosen];
      }
      function send(w,finish) {
        assert(++emitted<=limits.visits,'下游调用过多，请减少调用倍数或缩短时长。');
        assert(++liveCalls+background.pending<=limits.pending,'同时等待结果的调用过多，请减少并发输入、调用倍数或队列长度。');
        const e=w.e, size=e.kb||s.p.kb||kb, wire=transfer(size,e.mbps), wait=Math.max(0,w.free-now);
        w.wait+=wait;w.free=now+wait+wire;w.transmit+=wire;
        w.count++;w.bytes+=size*1024;w.peak=Math.max(w.peak,wait);
        let span;
        if(trace&&trace.spans.length<48) {
          span={edge:e.id,node:e.to,kb:size,sent:now,startWire:now+wait,arrival:w.free+e.delay};
          trace.spans.push(span);
        } else if(trace) trace.clipped=true;
        at(w.free+e.delay,()=>receive(states.get(e.to),size,result=>{
          if(span) {span.result=result;span.done=now;}
          liveCalls--;finish(result);
        },trace,span));
      }
      if(targets.length===1&&targets[0].e.calls===1) return send(targets[0],done);
      if (serial(s.n)) {
        let index=0,repeat=0;
        function next(success) {
          if (owner?.cancelled) return;
          if (!success||index===targets.length) return done(success);
          const w=targets[index];
          if (++repeat===w.e.calls) {repeat=0;index++;}
          send(w,next);
        }
        next(true);
      } else {
        let left=targets.reduce((sum,w)=>sum+w.e.calls,0),success=true;
        const join=result=>{success=success&&result;if(--left===0)done(success);};
        for (const w of targets) for(let i=0;i<w.e.calls;i++) send(w,join);
      }
    }
    // A durable queue keeps accepted messages until every required downstream call
    // has returned. The publisher and the consumer have separate capacity limits.
    function dispatch(s) {
      if(s.dispatching||!s.online||!s.ready.size) return;
      const down=w=>!states.get(w.e.to).online;
      if(s.p.policy==='split'?s.links.every(w=>!w.e.weight||down(w)):s.links.some(down)) return;
      const max=dispatchSlots(s.n);
      s.dispatching=true;
      while (s.ready.size&&s.inflight<max) {
        const msg=s.ready.take();s.inflight++;
        function confirm(success) {
          if(!s.online) {s.acks.push(()=>confirm(success));return;}
          if(!success&&msg.attempt<s.p.retries) {
            msg.attempt++;s.retried++;
            at(now+s.p.backoff,()=>{s.inflight--;s.ready.push(msg);dispatch(s);});
            return;
          }
          s.inflight--;s.depth--;
          if(success) {s.acked++;second.acked++;} else s.exhausted++;
          if (!s.depth) s.lastClear=now;
          msg.done(success);
          dispatch(s);
        }
        if(msg.span) {msg.span.release??=now;msg.span.attempts=msg.attempt+1;}
        route(s,msg.kb,confirm,msg.trace);
      }
      s.dispatching=false;
    }
    function fail(s,why,done,span) {
      if(span)span.fault=why;
      s.faults[why]++;done(false);
    }
    // A publish confirmation releases only this path's caller. The delivery
    // retains a separate completion and remains visible through the drain.
    function trackDelivery(span) {
      const start=now,b=background;
      b.published++;b.pending++;b.peak=Math.max(b.peak,b.pending);
      if(span)span.early=true;
      return success=>{
        b.last=now;b.pending--;
        if(span){span.confirmed=now;span.delivered=success;}
        if(success){
          b.acked++;b.totalDelay+=now-start;
          b.worstDelay=Math.max(b.worstDelay,now-start);
        } else b.failed++;
      };
    }
    function forward(s,job,done) {
      const {n,p}=s;
      if(isBroker(n)) {
        if(s.depth>=p.buffer) return fail(s,'overflow',done,job.span);
        s.ready.push({kb:job.kb,done:p.early?trackDelivery(job.span):done,attempt:0,trace:job.trace,span:job.span});
        s.depth++;s.published++;second.published++;
        s.peakBuffer=Math.max(s.peakBuffer,s.depth);
        if(p.early)done(true);
        return dispatch(s);
      }
      if (s.kind==='cache') {
        const hit=s.mix()*100<p.hit;
        if(job.span)job.span.action=hit?'缓存命中':'未命中';
        if(hit){s.hits++;return done(true);}
      }
      if (s.kind==='stream'&&s.mix()*100>=p.keep) {
        if(job.span)job.span.action='已过滤';
        s.filtered++;return done(true);
      }
      if (p.windowMs>0) {
        s.windows.add(job);
        return at(Math.ceil(now/p.windowMs)*p.windowMs,()=>{
          if(s.windows.delete(job)) {
            if(job.span)job.span.release=now;
            route(s,job.kb,done,job.trace);
          }
        });
      }
      route(s,job.kb,done,job.trace,s.p.hold?job:null);
    }
    function serviceTime(s,job) {
      const {n,p}=s;
      let work=p.ms,io=0,locked=false;
      const factor=s.slowed?p.slow:1;
      if (s.kind==='db') {
        // Anchor scans and writes at opposite ends. Changing one share only
        // exchanges work with point reads. Hot-key draws never shift this mix.
        const x=s.mix()*100;
        if(x<p.scan) {
          s.scans++;
          if(job.span)job.span.action='全表扫描';
          if(p.scanMs) work=p.scanMs;
          else io=scanIO(p);
        } else if (x>=100-p.write) {
          work=p.writeMs;s.writes++;
          locked=p.hot>0&&s.hotDraw()*100<p.hot;
          if(job.span)job.span.action=locked?'热点写入':'写入';
        } else {
          s.reads++;work=pointMs(p);
          if(job.span)job.span.action='点查';
        }
      } else if(s.kind==='store') io=job.kb*1000/(1024*p.readMB);
      else if(n.type==='click') io=scanIO(p);
      else if(n.type==='lambda'&&s.mix()*100<p.cold) {
        work+=p.coldMs;
        if(job.span)job.span.action='冷启动';
      }
      else if(p.units) work*=p.units;
      work*=s.vary()*factor;
      job.hot=locked;
      if(io) {
        // A single sequential I/O lane per instance. The slot stays occupied
        // while its scan waits for bandwidth, even with many worker slots.
        const instance=s.instances[job.replica];
        instance.disk=Math.max(now,instance.disk)+io*factor;
        return instance.disk-now+work;
      }
      return work;
    }

    function release(s,job) {
      update(s);
      s.active.delete(job);s.instances[job.replica].used--;
      startWaiting(s);
    }
    // A single contended record serializes writers. Cancelled jobs must not
    // leave phantom reservations after a replica crashes.
    function grantLock(s) {
      while (!s.lockHolder&&s.hotQueue.size) {
        const {job,run}=s.hotQueue.take();
        if (!job.cancelled) {s.lockHolder=job;run();}
      }
    }
    function start(s,job) {
      update(s);
      let replica=0;
      for(let i=1;i<s.online;i++) if(s.instances[i].used<s.instances[replica].used) replica=i;
      job.replica=replica;s.instances[replica].used++;s.active.add(job);
      if(job.span) {job.span.start=now;job.span.replica=replica+1;}
      s.started++;s.waitTime+=now-job.arrival;
      const elapsed=serviceTime(s,job),begin=now;
      const run=()=>at(now+elapsed,()=>{
        if (job.cancelled) return;
        if(job.span)job.span.finished=now;
        if (job.hot) {s.lockHolder=null;grantLock(s);}
        s.served++;s.serviceTime+=now-begin;
        if (s.p.error&&s.errors()*100<s.p.error) {
          release(s,job);return fail(s,'error',job.done,job.span);
        }
        if(s.p.hold) forward(s,job,result=>{
          if(job.cancelled) return;
          release(s,job);job.done(result);
        });
        else {release(s,job);forward(s,job,job.done);}
      });
      if (job.hot) {s.hotQueue.push({job,run});grantLock(s);}
      else run();
    }
    function startWaiting(s) {
      if (s.pumping) return;
      s.pumping=true;
      while(s.waiting.size&&s.active.size<s.online*s.p.lanes) start(s,s.waiting.take());
      s.pumping=false;
    }
    function receive(s,kb,done,trace,span) {
      assert(++visits<=limits.visits,'处理次数达到浏览器保护上限，请减少输入。');
      countIn(s);
      if (!s.online) return fail(s,'down',done,span);
      if (s.p.limit>0) {
        const sec=Math.floor(now/1000);
        if(s.rateWindow!==sec){s.rateWindow=sec;s.accepted=0;}
        if(s.accepted>=s.p.limit) return fail(s,'limit',done,span);
        s.accepted++;
      }
      const job={kb,done,arrival:now,cancelled:false,trace,span};
      if(s.active.size<s.online*s.p.lanes) start(s,job);
      else if(s.waiting.size>=s.p.queue) fail(s,'full',done,span);
      else {s.waiting.push(job);s.peakWait=Math.max(s.peakWait,s.waiting.size);}
    }
    // Faults take effect before arrivals and completions at the same timestamp.
    for(const s of states.values()) {
      const p=s.p;
      if(!p.fault||p.fault==='off') continue;
      at(p.at*1000,()=>{
        if(p.fault==='slow') {s.slowed=true;return;}
        update(s);s.online=p.fault==='one'?p.copies-1:0;
        for(let k=s.online;k<p.copies;k++) s.instances[k].disk=0;
        for(const job of [...s.active]) if(job.replica>=s.online) {
          job.cancelled=true;s.active.delete(job);s.instances[job.replica].used--;
          fail(s,'crash',job.done,job.span);
        }
        for(const job of s.windows) if(job.replica>=s.online) {
          s.windows.delete(job);
          fail(s,'crash',job.done,job.span);
        }
        if(s.lockHolder?.cancelled) {s.lockHolder=null;grantLock(s);}
        if (!s.online) while (s.waiting.size) {
          const job=s.waiting.take();fail(s,'crash',job.done,job.span);
        }
      });
      at((p.at+p.down)*1000,()=>{
        update(s);s.online=p.copies;s.slowed=false;
        while(s.acks.size) s.acks.take()();
        startWaiting(s);for (const b of brokers) dispatch(b);
      });
    }
    function launch(s) {
      const begin=now;
      assert(++sent<=limits.arrivals,tooLarge);
      countIn(s);s.served++;second.sent++;
      openPeak=Math.max(openPeak,sent-ok-failed);
      let trace;
      if(second.sent<=sampleLimit) {
        trace={id:sent,source:s.n.id,begin,spans:[],end:stop,result:null};
        samples[Math.floor(now/1000)].push(trace);
      }
      route(s,s.p.kb,success=>{
        if(trace){trace.end=now;trace.result=success;}
        lastSeen=now;
        if(success) {
          ok++;second.ok++;latencies.push(now-begin);current.push(now-begin);
        } else {failed++;second.failed++;}
      },trace);
    }
    // Arrival streams are independent of all service-time and routing draws.
    // Round each global trace bucket once. Give spare arrivals to the sources
    // with the largest cumulative deficit so tiny rates do not vanish.
    let carry=0;
    const deficit=g.roots.map(()=>0);
    const quotas=a.offered.map(value=>{
      const exact=value*base/a.base+carry;
      const count=Math.floor(exact+1e-9);
      carry=exact-count;
      let spare=count;
      const assigned=g.roots.map((n,i)=>{
        const share=count*n.p.rps/a.base,whole=Math.floor(share);
        deficit[i]+=share-whole;spare-=whole;
        return whole;
      });
      const ranked=g.roots.map((_,i)=>i).sort((x,y)=>deficit[y]-deficit[x]);
      for (let i=0;i<spare;i++) {assigned[ranked[i]]++;deficit[ranked[i]]--;}
      return assigned;
    });
    for (const [sourceIndex,n] of g.roots.entries()) {
      const s=states.get(n.id),rng=random(f.seed,'arrive'+n.id);
      const share=n.p.rps/a.base;
      for (let i=0;i<f.seconds;i++) {
        const r=a.offered[i]*share*base/a.base;
        if(!r) continue;
        const count=quotas[i][sourceIndex];
        at(i*1000,()=>{
          if(f.arrival==='fixed') {
            // Stream events instead of filling the calendar a second in advance.
            let index=0;
            const tick=()=>{launch(s);if(++index<count)at(i*1000+(index+.5)*1000/count,tick);};
            if(count) at(i*1000+500/count,tick);
          } else {
            const schedule=()=>{
              const when=now-1000*Math.log(1-rng())/r;
              if(when<(i+1)*1000) at(when,()=>{launch(s);schedule();});
            };
            schedule();
          }
        });
      }
    }
    let boundary=1000;
    while(cal.heap.length) {
      const event=cal.pop();
      while(boundary<=event.t) {now=boundary;snapshot();boundary+=1000;}
      now=event.t;event.fn();
    }
    while(boundary<=f.seconds*1000||(boundary<=stop&&(sent>ok+failed||background.pending||
      Math.max(lastSeen,background.last)>=boundary-1000))) {
      now=boundary;snapshot();boundary+=1000;
    }
    const nodes={};
    for (const [id,s] of states) {
      const {arrived,served,started,faults,hits,filtered,reads,writes,scans,published,acked,retried,exhausted,
        peakWait,peakBuffer,peakUsage,depth,inflight,lastClear,timeline}=s;
      nodes[id]={arrived,served,started,faults,hits,filtered,reads,writes,scans,published,acked,retried,exhausted,
        dropped:Object.values(faults).reduce((sum,n)=>sum+n,0),peakWait,peakBuffer,peakUsage,depth,inflight,lastClear,timeline,
        meanWait:started?s.waitTime/started:0,meanService:served?s.serviceTime/served:0,usage:s.slotTime?s.loadTime/s.slotTime:0,
        queued:s.waiting.size,windows:s.windows.size,busy:s.active.size};
    }
    const links={};
    for(const [id,w] of wires) links[id]={count:w.count,bytes:w.bytes,meanWait:w.count?w.wait/w.count:0,peak:w.peak,transmit:w.transmit};
    latencies.sort((x,y)=>x-y);
    const finished=timeline.slice(0,f.seconds).reduce((sum,i)=>sum+i.ok,0);
    const open=sent-ok-failed;
    assert(open>=0,'入口请求计数不守恒');
    const traces=samples.map(batch=>{
      const ok=batch.filter(t=>t.result===true).sort((x,y)=>(x.end-x.begin)-(y.end-y.begin));
      return Object.fromEntries(Object.entries({slow:ok.at(-1),fast:ok[0],failed:batch.find(t=>t.result===false),
        open:batch.find(t=>t.result===null),scan:batch.find(t=>t.spans.some(v=>v.action==='全表扫描'))}).filter(([,t])=>t));
    });
    assert(background.published===background.acked+background.failed+background.pending,'后台消息计数不守恒');
    if(background.published)background.loss=(background.failed+background.pending)*100/background.published;
    return {sent,ok,failed,open,openPeak,finished,throughput:finished/f.seconds,traces,sampleLimit,stop,background,
      loss:sent?(failed+open)*100/sent:0,failRate:sent?failed*100/sent:0,
      p50:quantile(latencies,.5),p95:quantile(latencies,.95),p99:quantile(latencies,.99),
      lastSeen,drainMs:open?null:Math.max(0,lastSeen-1000*f.seconds),timeline,nodes,links};
  }
  function sweep(input,settings,report=()=>{}) {
    const d=L.validate(input),{budget,loss,period,repeats=1}=settings;
    assert(Number.isInteger(period)&&[1,3,5].includes(repeats),'请使用整数秒和 1、3 或 5 轮复测。');
    for (const [key,value] of Object.entries({budget,loss,period})) {
      const [lo,hi]=L.ranges[key];
      assert(Number.isFinite(value)&&value>=lo&&value<=hi,'压测目标超出范围');
    }
    const issues=L.preflight(d);assert(!issues.length,issues[0]);
    d.flow={...d.flow,mode:'steady',seconds:period,drain:Math.min(300,Math.max(5,Math.ceil(budget/1000)+1))};
    for (const n of d.nodes) if(!isSource(n)) n.p.fault='off';
    const a=L.analyze(d);
    const perRoot=[...a.links.values()].reduce((total,e)=>total+e.ratio,0);
    const maxRate=Math.max(1,Math.floor(Math.min(500000,1250000/Math.max(1,perRoot))/period));
    let high=Math.max(1,Math.min(maxRate,Math.ceil(a.bottleneck.cap*1.25))),low=0;
    const records=[],startSeed=d.flow.seed;
    const seeds=Array.from({length:repeats},(_,i)=>1+(startSeed-1+i)%L.ranges.seed[1]);
    function probe(rate) {
      const over=rate>a.bottleneck.cap+1e-9;
      const runs=seeds.map(seed=>{
        d.flow.seed=seed;
        const {sent,ok,failed,open,p95,throughput,loss:bad,timeline,background}=simulate(d,{rate});
        return {seed,sent,failed,open,endOpen:timeline[period-1].open,p95,throughput,loss:bad,
          backgroundLoss:background.loss,pass:!over&&ok>0&&p95<=budget&&bad<=loss&&background.loss<=loss};
      });
      const sum=k=>runs.reduce((s,r)=>s+r[k],0),max=k=>Math.max(...runs.map(r=>r[k]));
      const pass=runs.every(r=>r.pass);
      const row={rate,sent:sum('sent'),failed:sum('failed'),open:sum('open'),endOpen:max('endOpen'),
        p95:runs.some(r=>r.p95==null)?null:max('p95'),throughput:sum('throughput')/repeats,
        loss:max('loss'),backgroundLoss:max('backgroundLoss'),over,pass,runs};
      records.push(row);report(row);
      return pass;
    }
    while(probe(high)) {
      low=high;
      if (high===maxRate) break;
      high=Math.min(high*2,maxRate);
    }
    // Finite-duration, bounded search. Noise or non-monotone SLOs can produce
    // isolated passes, so report actual probes and the remaining uncertainty.
    for(let k=0;k<10&&high-low>1;k++) {
      const mid=Math.floor((high+low)/2);
      if(probe(mid)) low=mid;else high=mid;
    }
    if(!low&&high>1) {if(probe(1))low=1;else high=1;}
    return {records,low,high,limited:low===maxRate,maxRate,settings,seeds};
  }
  function execute(op,d,settings,report) {
    if(op==='sweep')return sweep(d,settings,report);
    if(op==='compare')return L.compare(d,settings,report);
    return simulate(d);
  }
  Object.assign(L,{simulate,sweep,execute});
  if (typeof document!=='undefined') L.workerURL=document.currentScript?.src;
  else if(typeof self!=='undefined'&&self.postMessage) self.onmessage=event=>{
    const {op,design,settings}=event.data;
    try {
      const result=execute(op,design,settings,probe=>self.postMessage({probe}));
      self.postMessage({result});
    } catch(e) {self.postMessage({error:e.message});}
  };
})();
