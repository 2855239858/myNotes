"""Playwright acceptance tests. No external services are required.
Run from the repository root with Python 3.11+ and Playwright. Set LAB_CHROME
to the local Chrome/Chromium executable if not using Playwright's Chromium.
"""
import json
import os
from pathlib import Path
from shutil import which
import tempfile

from browser import local_site, sync_playwright

LAB = 'system-design-lab.html'
RESEARCH = 'system-design-research.html'
KEY = 'yunchuan.design.v1'


def page(browser, size=(1440, 900), theme='light', touch=False):
    w, h = size
    p = browser.new_page(viewport={'width': w, 'height': h}, color_scheme=theme,
                         has_touch=touch, is_mobile=touch)
    p.set_default_timeout(8000)
    p.errors = []
    p.on('pageerror', lambda e: p.errors.append(str(e)))
    p.on('response', lambda r: p.errors.append(str(r.status)+' '+r.url) if r.status >= 400 else None)
    return p


def finish(p):
    assert not p.errors, p.errors
    p.close()


def project(p):
    return p.evaluate('k=>JSON.parse(localStorage.getItem(k))', KEY)


def ready(p):
    p.wait_for_selector('#report:not([disabled])')
    p.wait_for_function("()=>document.querySelectorAll('#metrics strong').length===4")


def no_overflow(p):
    bad = p.evaluate("""()=>[...document.querySelectorAll(
        'html,body,.studio,.lab-head,.bar,.inspector-head,.chart-head,#monitor,#fields,#sheet,#sheet-content,.study'
    )].filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>[el.tagName,el.className,el.scrollWidth,el.clientWidth])""")
    assert not bad, (p.url, p.viewport_size, bad)


def set_field(p, owner, name, val):
    el=p.locator(f'[data-owner="{owner}"][data-edit="{name}"]')
    if el.evaluate("e=>e.tagName")== 'SELECT':
        el.select_option(str(val))
    else:
        el.fill(str(val))
        el.press('Tab')


def metrics(p):
    ready(p)
    return [v.strip() for v in p.locator('#metrics strong').all_text_contents()]


def test_monitor(b, base):
    p = page(b)
    p.goto(base)
    p.click('a[href="system-design-lab.html"]')
    original=metrics(p)
    assert '1,748' in original[3] and '4.16' in original[2]
    assert p.locator('.block').count()==6 and p.locator('.wire').count()==5
    assert p.locator('.part').count()>=25
    no_overflow(p)
    p.click('#trace-open')
    p.wait_for_selector('.trace-stage')
    assert p.locator('#trace-detail table tr').count()>=5
    for option in p.locator('#trace-kind option').all():
        p.select_option('#trace-kind',option.get_attribute('value'))
        assert p.locator('.stage-lane').count()>0
    p.keyboard.press('Escape')
    p.click('#baseline')
    set_field(p,'n4','scan',1)
    improved=metrics(p)
    assert '8.05' in improved[1] and '5,243' in improved[3]
    assert '99%'==p.inner_text('.comp-read')
    assert p.locator('.delta').count()==4
    p.click('#baseline')
    assert '2,306' in p.inner_text('#sheet-content')
    p.click('[data-action="restore"]')
    assert metrics(p)==original
    p.click('[data-flow-mode="steady"]')
    assert '0 %' in metrics(p)[2]
    p.click('[data-flow-mode="ramp"]')
    ready(p)
    p.click('#traffic')
    set_field(p,'flow','mode','wave')
    assert p.locator('#flow-preview').is_visible()
    set_field(p,'flow','length',6)
    assert project(p)['flow']['length']==6
    p.click('[data-flow-mode=spike]')
    ready(p)
    p.click('#run')
    p.wait_for_selector('#viewport.playing')
    p.click('#run')
    assert '继续' in p.inner_text('#run')
    p.keyboard.press('Escape')
    assert '运行模拟' in p.inner_text('#run')
    for key in ['queues','latency','rate']:
        p.click(f'[data-chart={key}]')
        assert p.locator('#chart .curve').count()>=1
    p.locator('#chart').click(position={'x':150,'y':30})
    assert p.locator('.chart-tip').is_visible()
    p.keyboard.press('ArrowRight')
    p.keyboard.press('Escape')
    p.click('#capacity')
    p.fill('[name=period]','4')
    p.click('#sweep-go')
    p.wait_for_selector('#sweep-result .explain')
    assert '通过' in p.inner_text('#sweep-table')
    assert p.locator('#sweep-table tbody tr').count()>=2
    no_overflow(p)
    p.click('#close-sheet')
    p.click('#templates')
    p.click('[data-example=order]')
    ready(p)
    p.click('#report')
    report=p.inner_text('#sheet-content')
    assert '停机与恢复' in report and '消息交接' in report and '回落' in report
    with p.expect_download() as csv:
        p.click('[data-action=csv]')
    content=Path(csv.value.path()).read_text(encoding='utf-8')
    assert content.startswith('second_start,sent,success,failed') and len(content.splitlines())>30
    p.keyboard.press('Escape')
    p.click('[data-node=n4] .node-face')
    set_field(p,'n4','at',7)
    assert '第 7 秒' in p.inner_text('#fault-hint')
    p.click('[data-action=repair]')
    assert project(p)['nodes'][3]['p']['fault']=='off'
    p.click('#undo')
    assert project(p)['nodes'][3]['p']['fault']=='all'
    p.click('#redo')
    assert project(p)['nodes'][3]['p']['fault']=='off'
    p.click('#undo')
    p.click('#undo')
    assert project(p)['nodes'][3]['p']['at']==10
    ready(p)
    p.click('[data-node=n3] .node-face')
    p.check('[data-edit=early]')
    assert '11.33' in metrics(p)[1]
    p.click('#report')
    assert '入口响应与后台交付' in p.inner_text('#sheet-content')
    assert '2,458' in p.inner_text('#sheet-content')
    p.click('[data-action=trace]')
    p.select_option('#trace-second','10')
    assert '后台已确认' in p.inner_text('#trace-detail')
    p.keyboard.press('Escape')
    p.click('#capacity')
    p.fill('[name=period]','2')
    p.click('#sweep-go')
    p.wait_for_selector('#sweep-result .explain',timeout=30000)
    assert '后台失败及未确认' in p.inner_text('#sweep-table')
    finish(p)
    print('Monitor, trace, replay, comparison, capacity, recovery and CSV passed.',flush=True)


def center(el):
    r=el.bounding_box()
    return r['x']+r['width']/2, r['y']+r['height']/2


def drag(p, start, end):
    p.mouse.move(*start)
    p.mouse.down()
    p.mouse.move(*end,steps=20)
    p.mouse.up()


def test_trials(b,base):
    p=page(b)
    p.goto(base+LAB)
    initial=metrics(p)
    original=project(p)
    p.click('[data-action=trials]')
    p.wait_for_selector('.trial-now')
    p.wait_for_function("()=>document.querySelector('#trial-go').innerText.includes('开始')")
    assert p.locator('.trial-row:not(.trial-head)').count()==5
    assert p.locator('#trial-choice').input_value()=='scan'
    assert '8.05 ms' in p.inner_text('#trial-rows')
    assert project(p)==original
    no_overflow(p)
    p.fill('#trial-values','101')
    p.click('#trial-go')
    p.wait_for_function("()=>document.querySelector('#trial-status').innerText.includes('100')")
    assert project(p)==original
    p.fill('#trial-values','1，3')
    p.click('#trial-go')
    p.click('[data-use="0"]')
    assert '8.05' in metrics(p)[1] and p.locator('#metrics .delta').count()==4
    assert project(p)['nodes'][3]['p']['scan']==1
    p.click('#undo')
    assert metrics(p)==initial and project(p)==original
    p.click('#capacity')
    p.fill('[name=period]','2')
    p.select_option('[name=repeats]','3')
    p.click('#sweep-go')
    p.wait_for_selector('#sweep-result .explain',timeout=30000)
    assert '42、43、44' in p.inner_text('#sweep-result')
    assert '到达 RPS' in p.inner_text('#sweep-table')
    assert project(p)==original
    no_overflow(p)
    p.keyboard.press('Escape')
    p.goto(base+RESEARCH+'#sqlite')
    p.click('a[href*="example=sqlite"]')
    ready(p)
    assert p.locator('[data-edit=scanMs]').input_value()=='3.335889'
    assert 'µs' in p.inner_text('#service-estimate')
    assert project(p)==original
    set_field(p,'n2','scan',.1)
    assert '0 %' in metrics(p)[2]
    finish(p)
    p=page(b,(375,812),'dark',True)
    p.goto(base+LAB)
    ready(p)
    p.tap('[data-node=n4] .node-face')
    p.tap('[data-action=trials]')
    p.wait_for_selector('.trial-now')
    no_overflow(p)
    p.tap('[data-use="1"]')
    ready(p)
    assert project(p)['nodes'][3]['p']['scan']==1
    finish(p)
    print('Parameter comparison, applying and undoing, multi-seed capacity and SQLite passed.',flush=True)


def test_builder(b,base):
    p=page(b,(1366,840),'dark')
    p.goto(base+LAB)
    ready(p)
    p.click('#templates')
    p.click('[data-example=empty]')
    p.click('[data-action=first]')
    p.locator('[data-type=service]').drag_to(p.locator('#viewport'),target_position={'x':620,'y':195})
    assert p.locator('.block').count()==2
    first=p.locator('[data-node=n1] .outlet')
    second=p.locator('[data-node=n2] .node-face')
    assert p.evaluate('pt=>document.elementFromPoint(...pt).dataset.pin',center(first))=='out'
    drag(p,center(first),center(second))
    ready(p)
    assert len(project(p)['edges'])==1
    p.click('#arrange')
    p.fill('#filter','ObjectDB')
    p.click('[data-type=objectdb]')
    p.keyboard.press('Escape')
    p.locator('[data-node=n2] .outlet').focus()
    p.keyboard.press('Enter')
    p.locator('[data-node=n3] .inlet').focus()
    p.keyboard.press('Enter')
    ready(p)
    assert project(p)['edges'][1]['to']=='n3'
    p.click('[data-node=n3] .node-face')
    set_field(p,'n3','refs',7)
    assert project(p)['nodes'][2]['p']['refs']==7
    set_field(p,'n3','type','mysql')
    assert project(p)['nodes'][2]['type']=='mysql'
    set_field(p,'n3','write',95)
    set_field(p,'n3','scan',25)
    assert project(p)['nodes'][2]['p']['write']==75
    p.click('[data-node=n3] .outlet')
    p.click('[data-node=n2] .node-face')
    assert len(project(p)['edges'])==2 and '环' in p.inner_text('#message')
    original=project(p)
    x,y=center(second)
    drag(p,(x,y),(x+8,y+75))
    assert project(p)['nodes'][1]['y']!=original['nodes'][1]['y']
    p.keyboard.press('Control+z')
    assert project(p)==original
    p.locator('[data-edge=e2] .edge-word').click()
    set_field(p,'e2','kb',33)
    assert p.inner_text('#edge-size')=='33'
    p.keyboard.press('Delete')
    assert len(project(p)['edges'])==1
    p.click('#undo')
    assert len(project(p)['edges'])==2
    p.click('#fit')
    p.click('#expand')
    assert p.locator('.studio.wide').count()==1
    p.click('#expand')
    p.click('[data-node=n2] .node-face')
    set_field(p,'n2','job','payment')
    assert project(p)['nodes'][1]['p']['ms']==35
    p.click('[data-action=rename]')
    dangerous='<img src=x onerror=alert(1)>'
    p.fill('#new-name',dangerous)
    p.click('#rename-form .solid')
    assert p.locator('[data-node=n2] strong').inner_text()==dangerous
    assert not p.locator('#main img').count()
    before=project(p)
    with p.expect_download() as dl:
        p.click('#export')
    with tempfile.TemporaryDirectory() as td:
        path=Path(td)/'design.json'
        dl.value.save_as(path)
        assert json.loads(path.read_text(encoding='utf-8'))==before
        p.click('#templates')
        p.click('[data-example=shop]')
        p.set_input_files('#import-file',path)
        p.wait_for_function('id=>document.querySelector("[data-node=n2] strong").textContent===id',arg=dangerous)
        assert project(p)==before
        p.reload()
        ready(p)
        assert project(p)==before
        for bad in ['{broken','{"version":9}',path.read_text(encoding='utf-8').replace('"n1"','"flow"')]:
            p.set_input_files('#import-file',{'name':'invalid.json','mimeType':'application/json','buffer':bad.encode()})
            p.wait_for_function("()=>document.getElementById('message').textContent.includes('导入失败')")
            assert project(p)==before
    p.click('#traffic')
    set_field(p,'flow','mode','trace')
    p.set_input_files('#trace-file',{'name':'rates.csv','mimeType':'text/csv','buffer':b'rps\n10\n20\n50\n0\n10\n'})
    p.wait_for_function("k=>JSON.parse(localStorage.getItem(k)).flow.seconds===5",arg=KEY)
    ready(p)
    p.click('#report')
    assert '90' in p.inner_text('.summary-strip')
    finish(p)
    print('Blank design, drag/drop, keyboard, preset changes, validation, import/export, CSV input passed.',flush=True)


def test_touch(b,base):
    for w,h in [(320,640),(390,844),(600,900),(700,840),(844,390),(1024,768)]:
        p=page(b,(w,h),'dark' if w==390 else 'light',True)
        p.goto(base+LAB)
        ready(p)
        no_overflow(p)
        if h<=560:
            p.tap('#collapse')
            assert p.is_visible('#chart')
            p.tap('#collapse')
        p.tap('[data-node=n4] .node-face')
        assert p.locator('#fields [data-edit=scan]').is_visible()
        p.tap('[aria-label="收起参数"]')
        p.tap('#templates')
        p.tap('[data-example=empty]')
        p.tap('[data-action=first]')
        if w<=900:p.tap('.open-palette')
        p.tap('[data-type=service]')
        p.tap('[data-node=n1] .outlet')
        p.tap('[data-node=n2] .node-face')
        ready(p)
        p.tap('#traffic')
        set_field(p,'flow','mode','trace')
        p.fill('#trace','0,10,15,20,15')
        p.tap('[data-action=trace-apply]')
        p.tap('[aria-label="收起参数"]')
        ready(p)
        p.tap('#report')
        assert p.locator('.summary-strip b').all_inner_texts()==['60','60','0','0']
        no_overflow(p)
        p.tap('#close-sheet')
        p.tap('#trace-open')
        no_overflow(p)
        p.tap('#close-sheet')
        p.tap('#more')
        p.tap('[data-action=theme]')
        p.tap('#close-sheet')
        p.goto(base+LAB+'?case=03')
        ready(p)
        no_overflow(p)
        p.tap('#case-run')
        ready(p)
        no_overflow(p)
        finish(p)
        print('Touch',w,h,'passed.',flush=True)


def test_cases(b,base):
    p=page(b,(1280,800))
    p.goto(base+'system-design.html')
    p.click('a[href="system-design-lab.html"]')
    ready(p)
    previous=project(p)
    p.goto(base+RESEARCH)
    assert p.locator('#cases article').count()==40
    p.click('[data-group=Q]')
    assert p.locator('#cases article:visible').count()==16
    p.fill('.study-filters input','Kafka')
    assert 0<p.locator('#cases article:visible').count()<16
    p.fill('.study-filters input','')
    p.click('[data-group=""]')
    links=p.locator('.case-end a').evaluate_all('els=>els.map(el=>el.href)')
    for i,link in enumerate(links,1):
        p.goto(link)
        ready(p)
        assert project(p)==previous
        assert p.is_visible('#case-run')
        p.click('#case-run')
        ready(p)
        assert p.locator('#case-run').inner_text()=='还原示例',i
        assert p.locator('.delta').count()==4
        assert project(p)==previous
        no_overflow(p)
    p.click('#case-run')
    ready(p)
    p.click('[data-action=save-preview]')
    assert project(p)!=previous
    p.click('#undo')
    assert project(p)==previous
    p.goto(base+'streaming-systems.html')
    p.click('a[href*="example=stream"]')
    ready(p)
    assert '实时数据管道' in p.inner_text('#project-name')
    assert project(p)==previous
    finish(p)
    p=page(b,(390,820),'dark',True)
    p.add_init_script("Object.defineProperty(window,'localStorage',{get(){throw Error('denied')}})")
    p.goto(base+'labs.html')
    p.click('a[href="system-design-lab.html"]')
    ready(p)
    assert '请导出保存' in p.text_content('#save-state')
    p.tap('#trace-open')
    assert p.is_visible('#trace-detail')
    finish(p)
    print('Research index, 40 experiments, draft isolation, entry links and storage denial passed.',flush=True)


if __name__=='__main__':
    import sys
    with local_site() as origin, sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.environ.get('LAB_CHROME') or which('chromium'))
        for group in [test_monitor,test_builder,test_touch,test_cases,test_trials]:
            if len(sys.argv)==1 or group.__name__.split('_')[1] in sys.argv[1:]:
                group(browser,origin)
        browser.close()
