// Shared reading paths. The standalone articles are regular HTML and open
// away from the current design, preserving its undo stack and draft.
const topicOf=id=>syllabus.find(s=>s.id===id||s.extra===id);
const courseName=(chapter,id)=>'卷'+(chapter.vol===1?'一':'二')+' · '+String(chapter.no).padStart(2,'0')+(id===chapter.extra?' 延伸':'');
const questionPath=id=>'system-design-lab.html?interview='+id;
const samplePath=id=>'system-design-lab.html?example=study-'+id;
const chapterPath=s=>'system-design-cases.html#v'+s.vol+'-'+s.no;
const readingPath=type=>'design-'+type+'.html';
const courseKeys=vol=>syllabus.filter(s=>s.vol===vol&&s.id).map(s=>s.id);
const courseLabel=vol=>['全部题目','卷一 · 13 题','卷二 · 13 题','配套练习 · 5 题'][vol];
function taskMatches(q,term){
  const s=topicOf(q.id);
  return [q.title,q.topic,s.title,s.text,q.id,...s.parts.flatMap(t=>[t,L.catalog[t].title,L.catalog[t].aka])]
    .join(' ').toLowerCase().includes(term.trim().toLowerCase());
}
function chapterExercise(q){
  const s=topicOf(q.id);
  return `<p class="study-route">${sourceLink(courseName(s,q.id)+' · '+s.title,chapterPath(s))}
    ${sourceLink('另开完整示例',samplePath(q.id))}</p>`;
}
function chapterExtension(q){
  const s=topicOf(q.id);
  return `<details class="drill-method chapter-extension"><summary>${icon('book')}同章延伸练习 · ${s.title}</summary>
    <h4>${esc(s.ask)}</h4><p>${esc(s.answer)}</p>
    <h4>从模拟路径扩展到完整系统</h4><p>${esc(s.architecture)}</p>
    <h4>再设计一次验证</h4><p>${esc(s.verify)}</p>
    <p>这里的扩展由你口述和自查，不计入自动评审。</p>
    <p class="study-route">${s.parts.map(t=>sourceLink(L.catalog[t].title,readingPath(t))).join('')}
    ${s.extra?sourceLink('接着练习 · '+L.interviews[q.id===s.extra?s.id:s.extra].title,questionPath(q.id===s.extra?s.id:s.extra)):''}</p></details>`;
}
function exampleCollections(){
  const groups=[1,2,3].map(v=>{
    const ids=v===3?syllabus.map(c=>c.extra).filter(Boolean):courseKeys(v);
    const cards=ids.map(id=>{
      const q=L.interviews[id],s=topicOf(id);
      return `<button class="example" data-example="study-${id}"><span class="emblem teal">${emblemIcon(s.parts[0])}</span>
        <span><b>${esc(q.title)}</b><small>${courseName(s,id)} · ${q.topic}</small></span></button>`;
    }).join('');
    return `<details class="course-samples"><summary>${courseLabel(v).replace('题','例')}${icon('chevron')}</summary><div class="examples">${cards}</div></details>`;
  });
  return `<div class="course-intro"><b>System Design Interview</b>${sourceLink('逐章导读','system-design-cases.html')}</div>
    ${groups.join('')}<div class="course-intro"><b>基础示例与部署练习</b></div>`;
}
function emblemIcon(type){return icon(L.catalog[type].icon);}

function bestPeer(t){
  const pair=pairings.find(p=>p[0]===t||p[1]===t);
  return pair[0]===t?pair[1]:pair[0];
}
function pairAdvice(types,practice=false){
  const matched=pairings.find(p=>types.includes(p[0])&&types.includes(p[1]));
  const [title,explain]=matched?matched.slice(2):['先对齐两个方案的职责',
    '两者都归在「'+L.groups[L.catalog[types[0]].family]+'」，但输入、确认点和故障后的责任可能不同。先看两列的接口承诺，再决定能否用相同流量比较。'];
  const reply=`<p>${esc(explain)}</p>`;
  return `<div class="design-question"><small>${practice?'口述练习 · 两种方案如何选择':matched?'选型分界':'同类比较'}</small>
    <strong>${esc(title)}</strong>${practice?'<details class="pair-reply"><summary>看选型思路</summary>'+reply+'</details>':reply}</div>`;
}
function articleLink(t,short=false){
  const title=L.catalog[t].title;
  return `<a class="read-component" data-post="${t}" aria-label="阅读 ${esc(title)} 独立笔记"
    href="${readingPath(t)}" target="_blank" rel="noopener">${icon('book')}${short?'深入阅读':esc(title)+' 详解'}${icon('external')}</a>`;
}
function relatedCase(chapter){
  if(!chapter)return sourceLink('对象关联读取案例','system-design-lab.html?example=object');
  return `<strong>${esc(chapter.title)}</strong><p>${esc(chapter.text)}</p>
    <div class="study-route">${sourceLink('看示例',samplePath(chapter.id))}${sourceLink('去练习',questionPath(chapter.id))}</div>`;
}
function relatedPractice(types,duo){
  const scenario=t=>syllabus.find(c=>c.id&&c.parts[0]===t)||syllabus.find(c=>c.id&&c.parts.includes(t));
  const [a,b]=types.map(scenario);
  const trial=t=>{
    const ex=L.noteExercise(t);
    return `<b>${esc(L.catalog[t].title)}</b><p>${esc(ex.question)}</p>
      <div class="study-route">${sourceLink('实验 · '+ex.action,'system-design-lab.html?experiment='+t)}</div>`;
  };
  return `<h3>各做一次实验 · 两列使用各自的业务条件</h3>${duo(trial)}
    <h3>换到一道架构题</h3>${a===b?relatedCase(a):duo(t=>relatedCase(scenario(t)))}`;
}
function compareArchitect(types,duo){
  const lines={contract:'接口承诺与状态边界',design:'设计取舍',risk:'不合适的场景',size:'怎样估算容量',diagnosis:'故障时先查什么'};
  const placement=t=>{
    const n=L.makeNode('sample',t,0,0);
    return L.isSource(n)?'外部输入，不占应用服务器。':L.managed.has(t)?'供应商管理运行环境。请核对账号、分区或前缀级配额。':
      Object.keys(L.platforms).filter(k=>!L.hostReason(n,L.host('hTest',k))).map(k=>L.platforms[k][0]).join('、');
  };
  return pairAdvice(types)+Object.entries(lines).map(([key,label])=>`<h3>${label}</h3>${duo(t=>esc(componentCards[t][key]))}`).join('')+
    `<h3>可选部署 · 限画布支持的模型</h3>${duo(placement)}
      ${relatedPractice(types,duo)}
      <button class="solid try-pair" data-topic="params">${icon('sliders')}检查两列参数</button>`;
}
function reportSource(type){
  const {role,summary,url}=componentCards[type].evidence;
  return `<b>${esc(L.catalog[type].title)} · ${esc(role)}</b>
    <p>${esc(summary)}</p>${sourceLink('查看候选人自述',url)}`;
}
function compareInterview(types,duo){
  return pairAdvice(types,true)+`<p>先说清成功条件，提出取舍，再给一个能推翻自己选择的反例。这里的追问由本站编写，公开面经见独立笔记。</p>
    <h3>面试官继续追问</h3>${duo(t=>`<div class="tech-probe"><b>${esc(L.catalog[t].title)}</b>
      <p>${esc(componentCards[t].ask)}</p><details><summary>展开回答要点</summary><p>${esc(componentCards[t].answer)}</p></details></div>`)}
    <h3>如何说明方案成立</h3>${duo(t=>esc(componentCards[t].diagnosis))}
    <h3>公开面经提到了什么</h3>${duo(reportSource)}
    <p>以上内容按发帖者自述整理，未经雇主核实。候选人的方案与面试官的要求分开标注，相关场景可用不同技术解决。</p>
    <h3>沿着一个具体问题读下去</h3>${duo(t=>`<p>${esc(componentCards[t].title)}</p>${articleLink(t,true)}`)}
    ${relatedPractice(types,duo)}`;
}
