// Synthetic JSON work in an otherwise idle Node process. No file or network I/O.
// The timings and RSS describe this workload and runtime only.
'use strict';
const {performance}=require('node:perf_hooks');
const message=JSON.stringify({id:49,cart:Array.from({length:24},(_,i)=>({sku:i,priceCents:(i+1)*70,units:3}))});
let checksum=0;
function loop(count) {
  for(let i=0;i<count;i++) {
    const order=JSON.parse(message);
    const total=order.cart.reduce((sum,r)=>sum+r.priceCents*r.units,0);
    checksum+=JSON.stringify({id:order.id,total,valid:total>0}).length;
  }
}
loop(50000);
const batch=100000;
const samples=Array.from({length:5},()=>{
  const start=performance.now(),old=process.cpuUsage();
  loop(batch);
  const cpu=process.cpuUsage(old),elapsed=performance.now()-start;
  return {cpuUs:(cpu.user+cpu.system)/batch,elapsedUs:Math.round(elapsed*100000/batch)/100,
    rssMiB:process.memoryUsage.rss()/1048576};
});
console.log(JSON.stringify({node:process.version,platform:process.platform,arch:process.arch,
  bytes:Buffer.byteLength(message),warm:50000,batch,samples,checksum},null,2));
