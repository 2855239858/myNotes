(() => {
const quiz=document.querySelector('.quiz');
const $=s=>quiz.querySelector(s),all=s=>[...quiz.querySelectorAll(s)],rows=all('article'),checks=all('input'),key=quiz.dataset.key;
let order=[],pos=0,pending=false;
function store(read=false){
 try{if(read){const saved=JSON.parse(localStorage.getItem(key)||'[]');checks.forEach((c,i)=>c.checked=saved[i]===true)}
 else localStorage.setItem(key,JSON.stringify(checks.map(c=>c.checked)))}
 catch{$('#save').textContent='浏览器存储不可用，进度仅本次有效。'}
}
const visible=()=>all('article:not([hidden]) details');
function caption(){$('#expand').textContent=visible().every(d=>d.open)?'全部收起':'全部展开'}
function closeAll(){all('details').forEach(d=>d.open=false)}
function draw(){
 const mode=order.length>0,n=checks.filter(c=>c.checked).length;
 $('progress').value=n;$('#score').textContent=n+' / 30 · '+Math.round(n/30*100)+'%';
 rows.forEach((r,i)=>r.hidden=mode?order[pos]!==i:pending&&checks[i].checked);
 all('section').forEach(s=>{
 const a=[...s.querySelectorAll('input')];s.querySelector('span').textContent=a.filter(c=>c.checked).length+' / '+a.length;
 s.hidden=!s.querySelector('article:not([hidden])')});
 $('#notice').textContent=!mode&&pending&&n===30?'已完成全部 30 题。再次点击「只看未掌握」可查看全部题目。':'';
 $('#interview').textContent=mode?'退出模拟面试':'开始模拟面试';
 $('#filter').hidden=mode;$('#filter').setAttribute('aria-pressed',String(pending));
 $('#expand').hidden=mode||!visible().length;$('#controls').hidden=!mode;
 $('#prev').disabled=pos===0;$('#next').textContent=pos===29?'结束面试':'下一题';
 $('#position').textContent=(pos+1)+' / 30';caption()
}
store(true);draw();
window.addEventListener('storage',e=>{ if(e.key===key || e.key===null){store(true);draw()} });
window.addEventListener('pageshow',e=>{ if(e.persisted){store(true);draw()} });
checks.forEach(c=>c.onchange=()=>{store();draw()});
all('details').forEach(d=>d.ontoggle=caption);
$('#filter').onclick=()=>{pending=!pending;closeAll();draw()};
$('#expand').onclick=()=>{const v=visible(),open=v.some(d=>!d.open);v.forEach(d=>d.open=open);caption()};
$('#interview').onclick=()=>{
 if(order.length)order=[];
 else{order=rows.map((_,i)=>i);for(let i=29;i>0;i--){const j=Math.floor(Math.random()*(i+1));[order[i],order[j]]=[order[j],order[i]]}}
 pos=0;closeAll();draw()
};
$('#prev').onclick=()=>{pos--;closeAll();draw()};
$('#next').onclick=()=>{if(pos===29)return $('#interview').click();pos++;closeAll();draw()};
$('#reset').onclick=()=>{if(confirm('清除全部 30 题的掌握记录？')){checks.forEach(c=>c.checked=false);store();closeAll();draw()}};
$('#copy').onclick=async()=>{
 const text=rows.map((r,i)=>'- ['+(checks[i].checked?'x':' ')+'] '+r.querySelector('summary').textContent.slice(2)).join('\n');
 try{await navigator.clipboard.writeText(text);$('#notice').textContent='已复制 30 题及勾选状态。'}
 catch{const box=$('textarea');box.hidden=false;box.value=text;box.select();$('#notice').textContent='请手动复制已选中的清单。'}
};
})();
