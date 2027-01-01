"""Classic single-path workbook (tier=0), including saved progress. Use LAB_CHROME if needed."""
import json
import os
import sys
from pathlib import Path
from shutil import which
from tempfile import TemporaryDirectory

from playground_browser import (LAB, finish, local_site, page, project, ready,
                                set_field, sync_playwright)
from deployment_browser import check_width, open_view

PREFIX = 'yunchuan.design.interview.v1.'


def stored(p, task='short'):
    return p.evaluate('key=>JSON.parse(localStorage.getItem(key))', PREFIX + task)


def step(p, key):
    p.click('.drill-tabs [data-drill="'+key+'"]')


def submit(p, ok):
    p.click('#interview-submit')
    p.wait_for_selector('#sheet[open] #review-result', timeout=25000)
    assert p.get_attribute('#review-result', 'data-ok') == str(ok).lower(), p.inner_text('#sheet')
    check_width(p)


def focused(p, selector):
    p.wait_for_function("""sel=>{
      const el=document.activeElement, rect=el.getBoundingClientRect();
      return el.matches(sel) && rect.y>=0 && rect.bottom<=innerHeight+1 &&
        el.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));
    }""", arg=selector)


def short_design(p, touch=False):
    act=p.tap if touch else p.click
    if p.viewport_size['width']<=900:
        act('.open-palette')
    p.fill('#filter','gateway')
    act('#library [data-type=gateway]')
    if touch:
        port=p.locator('[data-node=src] .outlet').bounding_box()
        assert port['width']>=32 and port['height']>=30, port
    for a,b in [('src','n1'),('n1','end')]:
        act('[data-node='+a+'] .outlet')
        act('[data-node='+b+'] .node-face')
    assert p.locator('#lines [data-edge]').count()==2
    check_width(p)


def test_workbook(b,base):
    p=page(b)
    p.goto(base+LAB)
    ready(p)
    # Put a nondefault edit and undo history into the free workspace.
    set_field(p,'n4','scan',1)
    ready(p)
    original=project(p)
    p.click('#hint-switch')
    assert p.get_attribute('#hint-switch','aria-checked')=='false'
    p.click('#interview-open')
    p.click('[data-book-tier="0"]')
    assert p.locator('[data-task]').count()==31
    for level,count in [(1,7),(2,13),(3,11),(0,31)]:
        p.click('.book-levels [data-level="'+str(level)+'"]')
        assert p.locator('[data-task]').count()==count
    p.click('[data-task=short]')
    assert '?interview=short' in p.url and p.locator('.drill-anchor').count()==2
    assert not p.is_visible('#reply-traffic')
    for question in ['scope','traffic','goals']:
        p.click('[data-ask='+question+']')
        assert p.is_visible('#reply-'+question)
    assert '3 / 3' in p.inner_text('#ask-count')
    step(p,'estimate')
    for name,value in [('avg','300'),('peak','1000'),('band','1.17')]:
        p.fill('#estimate-'+name,value)
    p.press('#estimate-band','Enter')
    assert p.locator('.estimate-mark[data-ok=true]').count()==2
    p.fill('#estimate-peak','1200')
    assert not p.locator('.estimate-mark').count()
    p.press('#estimate-peak','Enter')
    assert p.locator('.estimate-mark[data-ok=true]').count()==3
    p.click('#sizing-detail summary')
    p.fill('#estimate-sizing-value','1200')
    p.press('#estimate-sizing-value','Enter')
    assert '估算偏高' in p.inner_text('#sizing-result')
    p.fill('#estimate-sizing-value','960')
    p.press('#estimate-sizing-value','Enter')
    assert '估算合理' in p.inner_text('#sizing-result')
    step(p,'build')
    p.click('#sheet .drill-foot [data-drill=canvas]')
    assert not p.is_visible('#hint-count')
    p.keyboard.press('Delete')
    assert p.locator('.drill-anchor').count()==2
    submit(p,False)
    assert '先补齐业务路径' in p.inner_text('#review-result')
    assert not p.locator('.drill-rounds').count()
    p.click('#close-sheet')
    short_design(p)
    for view in ('deploy','overview','map'):
        open_view(p,view)
        assert p.is_visible('#interview-submit')
        check_width(p)
    submit(p,False)
    assert '超出预算' in p.inner_text('#review-result') and '6 / 6' in p.inner_text('#review-result')
    assert p.locator('.solution-cost tbody tr').count()==3
    p.click('#review-result [data-drill=cost]')
    focused(p,'.drill-economy h3')
    p.click('[data-drill=apply-cut]')
    assert stored(p)['draft']['nodes'][-1]['p']['lanes']==2
    p.keyboard.press('Control+z')
    assert stored(p)['draft']['nodes'][-1]['p']['lanes']==16
    p.keyboard.press('Control+y')
    submit(p,True)
    assert stored(p)['attempts']==3 and stored(p)['passed']
    before=stored(p)['draft']
    for i in range(3):
        p.click('[data-round="'+str(i)+'"]')
        assert p.locator('.raw-round').count()==2
        p.locator('.raw-round summary').first.click()
        assert '调用明细' in p.inner_text('#review-round')
    step(p,'debrief')
    text='先核对映射，再决定是否引入缓存。<b>测试</b>'
    p.fill('[data-note=decision]',text)
    p.click('.drill-notes+details summary')
    p.check('[data-self-check="0"]')
    with TemporaryDirectory() as directory:
        with p.expect_download() as info:
            p.click('[data-drill=notes]')
        md=Path(directory)/'notes.md'
        info.value.save_as(md)
        record=md.read_text(encoding='utf8')
        assert text in record and '通过验收' in record and '1,200' in record
    step(p,'reference')
    p.click('[data-solution=second]')
    p.click('#sheet [data-drill=copy]')
    assert p.locator('#cards .block').count()==4
    p.click('[data-node=cache] .node-face')
    set_field(p,'cache','hit',70)
    submit(p,True)
    assert '参考副本' in p.inner_text('#review-result')
    p.click('#close-sheet')
    p.click('#interview-bar [data-drill=resume]')
    assert p.locator('.block').count()==3
    assert stored(p)['draft']==before and stored(p)['attempts']==3
    p.click('#interview-open')
    assert p.locator('.book-progress progress').get_attribute('value')=='1'
    p.click('[data-task=image]')
    p.click('#close-sheet')
    assert p.locator('.drill-anchor').count()==3 and not p.locator('#lines [data-edge]').count()
    p.click('#interview-open')
    p.click('[data-task=short]')
    assert p.locator('#lines [data-edge]').count()==2
    step(p,'debrief')
    assert p.input_value('[data-note=decision]')==text
    assert p.is_checked('[data-self-check="0"]')
    p.click('#close-sheet')
    p.click('.ib-exit')
    assert p.url==base+LAB and project(p)==original
    assert not p.locator('.drill-anchor').count()
    p.click('#undo')
    assert project(p)!=original
    p.goto(base+LAB+'?interview=short&tier=0')
    step(p,'estimate')
    assert p.input_value('#estimate-peak')=='1200' and p.locator('.estimate-mark[data-ok=true]').count()==3
    assert p.input_value('#estimate-sizing-value')=='960' and p.is_visible('#sizing-result')
    step(p,'build')
    p.click('#sheet [data-drill=reset]')
    assert not stored(p)['draft']['edges']
    p.click('.ib-topic')
    step(p,'review')
    p.click('#sheet [data-drill=grade]')
    p.click('#sheet [data-drill=best]')
    assert stored(p)['draft']==before
    finish(p)
    print('Workbook, undo, scoring, independent templates and notes passed.',flush=True)


def test_matrix(b,base):
    p=page(b,(1280,800),'dark')
    p.goto(base+LAB+'?interview=library&tier=0')
    check_width(p)
    ids=p.locator('[data-task]').evaluate_all('els=>els.map(e=>e.dataset.task)')
    assert len(ids)==31
    for task in ids:
        p.click('[data-task='+task+']')
        step(p,'build')
        check_width(p)
        step(p,'reference')
        p.wait_for_selector('.drill-map',timeout=18000)
        assert p.locator('.solution-cost tbody tr').count()==2
        for variant in ['primary','second']:
            p.click('[data-solution='+variant+']')
            assert '六轮通过' in p.inner_text('.drill-model')
            if task=='payment' and variant=='second':
                assert '最少在途请求' in p.inner_text('.drill-map')
            assert p.locator('.drill-stages [data-ok=true]').count()==3
            p.click('[data-round="2"]')
            assert p.locator('#review-round tbody tr[data-ok=false]').count()==0
            check_width(p)
        p.click('#sheet [data-drill=copy]')
        assert p.locator('#cards .block').count()>=3
        if task in ('notify','payment'):
            submit(p,True)
            if task=='notify':
                p.click('[data-round="2"]')
                p.locator('.raw-round summary').first.click()
                assert '未确认' in p.inner_text('#review-round')
            p.click('#close-sheet')
        p.click('#interview-bar [data-drill=resume]')
        assert not p.locator('#lines [data-edge]').count()
        assert not stored(p,task)
        p.click('#interview-open')
    assert p.locator('.book-progress progress').get_attribute('value')=='0'
    finish(p)
    print('31 prompts and 62 reference designs, switching and copy isolation passed.',flush=True)


def test_screen(b,base):
    for size in [(320,626),(390,844),(844,390),(1024,768)]:
        touch=size[0]<700
        p=page(b,size,'dark',touch)
        p.goto(base+LAB+'?interview=short&tier=0&hints=off')
        assert not p.is_visible('#hint-count')
        step(p,'estimate')
        for name,value in [('avg','300'),('peak','1000'),('band','0.1')]:
            p.fill('#estimate-'+name,value)
        p.press('#estimate-band','Enter')
        focused(p,'#estimate-workload button[type=submit]')
        p.click('#sizing-detail summary')
        p.fill('#estimate-sizing-value','960')
        p.press('#estimate-sizing-value','Enter')
        focused(p,'#estimate-sizing button[type=submit]')
        assert p.is_visible('#sizing-result')
        check_width(p)
        p.click('#close-sheet')
        short_design(p,touch)
        submit(p,False)
        p.click('#review-result [data-drill=cost]')
        p.click('[data-drill=apply-cut]')
        submit(p,True)
        p.click('#close-sheet')
        p.click('#interview-open')
        check_width(p)
        p.click('[data-task=payment]')
        p.click('#close-sheet')
        submit(p,False)
        p.locator('.review-reason [data-drill-jump]').first.click()
        focused(p,'#fields [data-action=link]')
        check_width(p)
        finish(p)
    print('Desktop, narrow, touch, landscape, keyboard and field focus passed.',flush=True)


def test_persistence(b,base):
    context=b.new_context(viewport={'width':1366,'height':840})
    context.set_default_timeout(10000)
    p=context.new_page()
    p.errors=[]
    context.on('weberror',lambda evt:p.errors.append(str(evt.error)))
    p.goto(base+LAB+'?interview=short&tier=0')
    other=p.context.new_page()
    other.set_default_timeout(10000)
    other.goto(base+LAB+'?interview=library&tier=0')
    p.click('#close-sheet')
    short_design(p)
    first=stored(p)
    other.click('[data-task=short]')
    assert stored(p)==first and other.locator('#lines [data-edge]').count()==2
    step(other,'debrief')
    other.fill('[data-note=api]','another tab')
    p.click('.ib-topic')
    step(p,'debrief')
    p.fill('[data-note=api]','this tab')
    assert '另一标签页' in p.inner_text('#drill-storage')
    assert stored(p)['notes']['api']=='another tab'
    p.click('#close-sheet')
    p.click('.ib-topic')
    step(p,'debrief')
    assert p.input_value('[data-note=api]')=='this tab'
    other.close()
    finish(p)
    context.close()

    p=page(b,(390,844),'light',True)
    p.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('offline')}})")
    p.goto(base+LAB+'?interview=notify&tier=0')
    assert '仅本页' in p.inner_text('#drill-storage')
    step(p,'debrief')
    p.fill('[data-note=follow]','测试')
    step(p,'reference')
    p.wait_for_selector('.drill-map',timeout=18000)
    p.click('[data-solution=second]')
    p.click('#sheet [data-drill=copy]')
    p.click('#interview-bar [data-drill=resume]')
    p.click('.ib-topic')
    step(p,'debrief')
    assert p.input_value('[data-note=follow]')=='测试'
    finish(p)
    print('Concurrent tabs, stale data and blocked browser storage passed.',flush=True)


def test_import(b,base):
    p=page(b)
    p.goto(base+LAB+'?interview=payment&tier=0')
    p.click('#close-sheet')
    free=project(p)
    wrong={'name':'自由画布'}
    p.set_input_files('#import-file',{'name':'free.json','mimeType':'application/json',
        'buffer':json.dumps(free or wrong).encode()})
    p.wait_for_function("()=>/保留|导入失败/.test(document.querySelector('#message').textContent)")
    assert not stored(p,'payment') and p.locator('.drill-anchor').count()==2
    p.click('.ib-ref')
    p.wait_for_selector('.drill-map',timeout=18000)
    p.click('[data-solution=second]')
    p.click('#sheet [data-drill=copy]')
    with TemporaryDirectory() as directory:
        with p.expect_download() as info:
            p.click('#export')
        f=Path(directory)/'copy.json'
        info.value.save_as(f)
        # A large import must finish in the same board where it was started.
        p.evaluate("""()=>{const original=File.prototype.text;
          File.prototype.text=function(){return new Promise(resolve=>{
            window.releaseImport=()=>resolve(original.call(this));
          })}}""")
        p.set_input_files('#import-file',str(f))
        p.wait_for_function("()=>typeof window.releaseImport==='function'")
        p.click('#interview-bar [data-drill=resume]')
        p.evaluate("()=>window.releaseImport()")
        p.wait_for_function("()=>document.querySelector('#message').textContent.includes('画布已变更')")
        assert not stored(p,'payment')
        p.reload()
        p.click('#close-sheet')
        p.set_input_files('#import-file',str(f))
        p.wait_for_selector('[data-node=lb]')
        submit(p,True)
        assert stored(p,'payment')['passed']
    finish(p)
    print('Import validation, delayed file read, export and round trip passed.',flush=True)


if __name__=='__main__':
    with local_site() as origin, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('LAB_CHROME') or which('chromium'))
        for group in [test_workbook,test_matrix,test_screen,test_persistence,test_import]:
            if len(sys.argv)==1 or group.__name__.split('_')[1] in sys.argv[1:]:
                group(browser,origin)
        browser.close()
