let surface='map';
const historyControls=()=>`<button class="plain" data-action="undo" ${undo.length?'':'disabled'} title="撤销" aria-label="撤销上次修改">${icon('undo')}</button><button class="plain" data-action="redo" ${redo.length?'':'disabled'} title="重做" aria-label="恢复上次修改">${icon('redo')}</button>`;
function refreshSurface(reset=false){
  paintHints();
  if(surface==='deploy')renderDeployment();
  if(surface==='overview')renderOverview(reset);
}
function changeSurface(view) {
  if(!['map','deploy','overview'].includes(view))return;
  if(sheet.open)closeSheet();
  hidePeek();hidePanels();setMode('select');
  if(studio.classList.contains('wide'))$('#expand').click();
  stopPlay();
  const changed=surface!==view;
  surface=view;studio.dataset.surface=view;
  $('#deployment').hidden=view!=='deploy';$('#overview').hidden=view!=='overview';
  for(const el of all('#lab-nav [data-view]'))el.setAttribute('aria-pressed',String(el.dataset.view===view));
  if(view==='map'){
    if(changed)requestAnimationFrame(()=>{if(autoFit)fitView();renderChart();});
  }else refreshSurface(changed);
}
function openNode(id,fold){
  if(!getNode(id)&&!getEdge(id))return;
  changeSurface('map');choose(id);
  requestAnimationFrame(()=>{
    if(autoFit)fitView();
    ensureVisible(id);
    if(fold){
      const el=fields.querySelector('[data-fold="'+fold+'"]');
      if(el){el.open=true;fields.scrollTop=el.offsetTop-fields.offsetTop;}
    }
  });
}
function initViews(){
  initSelection();initPlacement();
  document.addEventListener('click',e=>{
    const btn=e.target.closest('button');
    if(!btn||btn.disabled)return;
    const x=btn.dataset;
    if(x.view)changeSurface(x.view);
    if(x.lens){lens=x.lens;renderOverview(true);$('[data-lens="'+lens+'"]').focus({preventScroll:true});}
    if(x.openNode)openNode(x.openNode);
    if(x.tech)showTechnology(x.tech,x.for);
    if(x.place)placementDialog(x.place);
    if(x.createEnv!==undefined)platformPicker(x.createEnv);
    if(x.platform)hostForm(x.platform,null,x.for);
    if(x.editEnv)hostForm(hostById(x.editEnv).kind,x.editEnv);
    if(x.removeEnv)removeEnv(x.removeEnv);
    if(x.enroll)enroll(x.enroll);
    if(x.transfer){closeSheet();placeOn(x.transfer,x.dest);}
    if(x.insertAt){const type=$('#add-from-catalog').value;closeSheet();addComponent(type,null,null,x.insertAt);}
    if(x.createPart)addComponent(x.createPart);
    if(x.trialEnvironment)showTrials(x.trialEnvironment);
    if(x.resources)resourceDialog(x.resources,x.unit);
    if(x.goals!==undefined)goalsDialog();
    if(x.measure)calibrationDialog(x.measure);
  });
  const qs=new URLSearchParams(location.search);
  if(qs.get('view')==='overview'&&L.own(labels,qs.get('lens')))lens=qs.get('lens');
  if(qs.has('view'))changeSurface(qs.get('view'));
  const [left,right]=(qs.get('compare')||'').split(',');
  if(L.own(L.catalog,left))showTechnology(left,'',right,qs.get('topic')||'decision',qs.get('trial')==='matched');
}
