"""Playwright acceptance tests for the diagnostic overlay and practice switch."""
import os
import sys
from shutil import which

from deployment_browser import complete, check_width, open_view
from playground_browser import (LAB, KEY, finish, local_site, metrics, page, project,
                                ready, set_field, sync_playwright)

HINT_KEY = 'yunchuan.design.hints.v1'


def focused(p, selector):
    p.wait_for_function('s=>document.activeElement.matches(s)', arg=selector)
    assert p.locator(selector).first.is_visible()
    assert p.evaluate("""()=>{const el=document.activeElement, r=el.getBoundingClientRect();
        return el===document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)}"""), selector


def toggle(p, state):
    p.locator('#hint-switch').press('Space')
    assert p.get_attribute('#hint-switch', 'aria-checked') == str(state).lower()
    if not state:
        assert not p.locator('#hint-count:visible,.issue-list:visible,.hint-strip:visible,.node-alert:visible').count()
        assert not p.locator('#main [data-signal]:visible').count()


def test_modes(b, base):
    p = page(b)
    launches = []
    p.on('worker', lambda worker: launches.append(worker.url))
    p.goto(base+LAB)
    before = metrics(p)
    saved = project(p)
    assert p.locator('#hint-count').is_visible()
    assert p.get_attribute('#hint-switch','role') == 'switch'
    assert p.locator('#fields [data-edit=scan][data-signal=risk]').count() == 1
    assert p.locator('#metrics [data-signal]').count() == 3
    p.click('#baseline')
    p.click('#chart', position={'x':125,'y':32})
    cursor = p.inner_text('#run-state')
    count = len(launches)
    toggle(p,False)
    assert metrics(p) == before and p.inner_text('#run-state') == cursor
    assert project(p) == saved and p.locator('#undo').is_disabled()
    assert p.locator('.delta').count() == 4
    assert p.evaluate('k=>localStorage.getItem(k)', HINT_KEY) == 'off'
    toggle(p,True)
    assert metrics(p) == before and p.inner_text('#run-state') == cursor
    assert len(launches) == count and project(p) == saved
    p.click('#hint-count')
    p.click('[data-practice]')
    assert not p.is_visible('#sheet') and not p.is_visible('#hint-count')
    p.click('#report')
    assert '试着' not in p.inner_text('#sheet') and '组件工作量' in p.inner_text('#sheet')
    assert not p.locator('#sheet .report-mark').count()
    p.keyboard.press('Escape')
    p.click('#capacity')
    assert '限制因素' not in p.inner_text('#sheet') and '受限于' not in p.inner_text('#sheet')
    assert p.is_visible('#sweep-go')
    p.fill('#sweep-form [name=period]','3')
    p.click('#sweep-go')
    p.wait_for_selector('#sweep-result .explain',timeout=30000)
    assert '通过' in p.inner_text('#sweep-table') and '限制因素' not in p.inner_text('#sheet')
    p.keyboard.press('Escape')
    open_view(p,'overview')
    assert '配置与运行诊断' not in p.inner_text('#overview')
    p.click('[data-lens=user]')
    assert not p.locator('.issue-list:visible,.flagged:visible').count()
    assert '未达到' not in p.inner_text('#overview')
    p.reload()
    ready(p)
    assert not p.is_visible('#hint-count') and project(p) == saved
    p.goto(base+LAB+'?example=shop&hints=on')
    ready(p)
    assert p.is_visible('#hint-count')
    assert p.evaluate('k=>localStorage.getItem(k)', HINT_KEY) == 'off'
    p.goto(base+LAB+'?example=shop&hints=off')
    ready(p)
    toggle(p,True)
    assert 'hints=on' in p.url and project(p) == saved
    p.reload()
    assert metrics(p) == before and p.is_visible('#hint-count')
    finish(p)
    print('Practice and hints share runs, cursor, baseline and design without editing history.',flush=True)


def test_location(b, base):
    p = page(b)
    p.goto(base+LAB)
    ready(p)
    p.click('#report')
    marks = p.locator('#sheet .report-mark[data-why="node/n4"]')
    assert marks.all_inner_texts() == ['2,306','1,000']
    marks.last.click()
    assert p.is_visible('#sheet [data-check="fault.full"]')
    p.keyboard.press('Escape')
    p.click('#hint-count')
    box = p.locator('#sheet [data-check=bound]')
    assert '3,600' in box.inner_text() and '1,747.6' in box.inner_text()
    assert '3%' in box.inner_text()
    box.locator('[data-locate="part/n4/readMB"]').click()
    focused(p,'#fields [data-edit=readMB]')
    assert p.is_visible('[data-fold=query][open]')
    assert p.is_visible('#fields .field-evidence:visible')
    p.click('#fields [data-why="node/n4"]')
    p.click('#sheet [data-check="fault.full"] .issue')
    focused(p,'#fields [data-edit=queue]')
    assert p.get_attribute('#fields [data-edit=queue]','aria-describedby')
    set_field(p,'n4','scan',1)
    assert '8.05' in metrics(p)[1]
    # A short disk peak still crossed 90%, even though throughput and SLOs recovered.
    assert '磁盘' in p.get_attribute('#fields [data-edit=scan]', 'title')
    assert '稳态上限' not in p.get_attribute('#fields [data-edit=scan]', 'title')
    assert p.inner_text('#hint-count') == '1'
    assert not p.locator('#metrics [data-signal]').count()
    p.click('#undo')
    ready(p)
    open_view(p,'overview')
    p.click('[data-lens=user]')
    p.click('#overview [data-locate="goal//p95"].role-metric')
    focused(p,'#goal-form [name=p95]')
    assert p.locator('#goal-form [name=p95][data-signal]').count()
    p.keyboard.press('Escape')
    open_view(p,'map')
    p.click('#hint-count')
    p.click('#sheet [data-check=bound] [data-locate="flow/flow/factor"]')
    focused(p,'#fields [data-edit=factor]')
    p.click('#hint-count')
    p.click('#sheet [data-check=bound] .issue')
    focused(p,'#fields [data-edit=scan]')
    set_field(p,'n4','type','postgres')
    p.click('[data-fold=choices] summary')
    sort = p.locator('#fields [data-tune=sortMB]')
    sort.fill('12')
    sort.press('Tab')
    ready(p)
    p.click('#hint-count')
    assert '12 MiB' in p.inner_text('#sheet [data-check=spill]')
    p.click('#sheet [data-check=spill] .issue')
    focused(p,'#fields [data-tune=workMB]')
    assert 'work_mem' in p.inner_text('.field-evidence:visible')
    p.click('#library [data-type=kafka]')
    p.click('#hint-count')
    p.click('#sheet [data-check="graph.output"] .issue')
    focused(p,'#fields [data-action=link]')
    assert '连接新下游' in p.inner_text('#fields [data-action=link]')
    toggle(p,False)
    assert '连接' in p.inner_text('#notice')
    check_width(p)
    finish(p)
    print('Node and tuning fields, folds, flow, goals, preflight, recheck and undo passed.',flush=True)


def test_placement(b, base):
    p = page(b)
    p.goto(base+LAB+'?example=elastic&view=deploy')
    complete(p)
    assert '4 / 6' in p.inner_text('#deployment .host-block .hint-strip')
    p.click('[data-drop-env=h1] [data-locate="host/h1/cores"]')
    focused(p,'#host-form [name=cores]')
    assert not p.locator('#host-form [name=ram][data-signal]').count()
    assert p.locator('#host-form [name=podCPU][data-signal]').count()
    p.fill('#host-form [name=cores]','4')
    assert '4 / 6' not in p.inner_text('#host-form')
    p.keyboard.press('Enter')
    complete(p)
    focused(p,'#deployment [data-edit-env=h1]')
    assert '4 / 6' not in p.inner_text('#deployment')
    p.drag_and_drop('.deployment-shelf [data-workload=n4]', '[data-drop-env=h1]')
    assert '不能放在' in p.inner_text('.rejected-note')
    assert '无状态' in p.inner_text('.rejected-note')
    assert p.locator('[data-drop-env=h1] [data-workload=n4]').count() == 0
    p.click('.rejected-note button')
    p.goto(base+LAB+'?example=shop&view=deploy')
    complete(p)
    p.click('[data-platform=server]')
    p.fill('#host-form [name=ram]','100')
    p.click('#submit-env')
    p.click('.deployment-shelf [data-workload=n4]')
    p.check('#place-form [value=h1]')
    assert '128 / 100 MiB' in p.inner_text('#place-form .form-findings')
    p.click('#place-save')
    complete(p)
    host = p.locator('[data-drop-env=h1]')
    assert '缺 28 MiB' in host.inner_text() and 'OOM' in host.inner_text()
    assert host.locator('[data-meter=ram][data-signal=bad]').count()
    assert not host.locator('[data-meter=cpu][data-signal]').count()
    host.locator('[data-resources]').click()
    p.click('#machine-report [data-why]')
    p.click('#sheet [data-check="machine.oom"] [data-locate="tune/n4/bufferMB"]')
    focused(p,'#fields [data-tune=bufferMB]')
    open_view(p,'deploy')
    toggle(p,False)
    assert 'OOM' not in host.inner_text()
    p.click('[data-edit-env=h1]')
    p.fill('#host-form [name=reserve]','100')
    assert p.locator('#host-form [aria-invalid=true]').count() == 2
    p.click('#submit-env')
    assert '100 MiB' in p.inner_text('#host-errors')
    assert p.is_visible('#host-form')
    p.fill('#host-form [name=reserve]','0')
    assert p.locator('#host-form [aria-invalid=true]').count() == 0
    p.keyboard.press('Escape')
    toggle(p,True)
    host.locator('[data-locate="host/h1/ram"]').click()
    focused(p,'#host-form [name=ram]')
    p.fill('#host-form [name=ram]','200')
    assert '缺 28 MiB' not in p.inner_text('#host-form')
    p.click('#submit-env')
    complete(p)
    assert 'OOM' not in host.inner_text()
    assert project(p) is None
    finish(p)
    print('HPA fit, keyboard focus, unsupported drag, OOM preview, validation and recovery passed.',flush=True)

def test_comparison(b, base):
    p = page(b)
    p.goto(base+LAB)
    before = metrics(p)
    saved = project(p)
    for show in (True, False):
        if not show:
            toggle(p, False)
        p.locator('.node-tools [data-tech=mysql]').press('Enter')
        p.click('.tech-switch [data-topic=params]')
        sort = p.locator('[data-tweak=sortMB][data-variant=postgres]')
        work = p.locator('[data-tweak=workMB][data-variant=postgres]')
        sort.fill('12')
        sort.press('Tab')
        if show:
            assert sort.get_attribute('data-signal') == work.get_attribute('data-signal') == 'risk'
            work.focus()
            assert '12 MiB' in p.inner_text('.tweak-table .field-evidence:visible')
            work.fill('24')
            work.press('Tab')
            assert not sort.get_attribute('data-signal') and not work.get_attribute('data-signal')
        else:
            assert not p.locator('.tweak-table [data-signal],.trial-tip').count()
        p.keyboard.press('Escape')
        assert project(p) == saved and metrics(p) == before
    p.fill('#filter','MinIO')
    p.click('#library [data-type=minio]')
    p.locator('[data-fold=choices] summary').click()
    disk = p.locator('#fields [data-tune=drives]')
    disk.fill('6')
    assert '最多允许 3' in p.inner_text('#tune-error')
    assert p.locator('#fields [data-tune][aria-invalid=true]').count() == 2
    disk.fill('8')
    assert not p.locator('#tune-error,[data-tune][aria-invalid=true]').count()
    disk.press('Tab')
    open_view(p,'deploy')
    p.click('.view-actions [data-create-env]')
    p.click('#sheet [data-platform=run]')
    p.select_option('#host-form [name=podCPU]','8')
    assert p.locator('#host-form [aria-invalid=true]').count() == 2
    assert '4096' in p.inner_text('#host-errors')
    p.fill('#host-form [name=podRAM]','4096')
    assert not p.locator('#host-form [aria-invalid=true]').count()
    finish(p)
    print('Comparison columns remain isolated. Required MinIO and Cloud Run checks still work in practice.',flush=True)


def test_touch(b, base):
    for size,theme in [((320,626),'light'),((390,844),'dark'),((844,390),'dark')]:
        p = page(b,size,theme,True)
        p.goto(base+LAB+'?example=elastic&view=deploy')
        complete(p)
        check_width(p)
        p.tap('#hint-count')
        check_width(p)
        p.tap('#sheet [data-check=pods] [data-locate="host/h1/cores"]')
        focused(p,'#host-form [name=cores]')
        p.fill('#host-form [name=cores]','4')
        p.tap('#submit-env')
        complete(p)
        p.tap('#deployment [data-edit-env=h1]')
        el=p.locator('#host-form [name=reserve]')
        el.fill('9999')
        el.press('End')
        el.press('0')
        p.wait_for_function("""()=>{const e=document.activeElement, r=e.getBoundingClientRect();
            return e===document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)}""")
        assert el.get_attribute('aria-invalid')=='true'
        check_width(p)
        p.tap('#close-sheet')
        p.goto(base+LAB+'?example=shared')
        ready(p)
        p.tap('#hint-count')
        p.locator('#sheet [data-locate="host/h1/down"]').first.tap()
        focused(p,'#host-form [name=down]')
        assert '订单' in p.inner_text('#host-form .field-evidence:visible')
        check_width(p)
        p.tap('#close-sheet')
        p.tap('#hint-switch')
        assert not p.is_visible('#hint-count')
        p.tap('#hint-switch')
        p.tap('#hint-count')
        p.locator('#sheet [data-locate="part/n2/copies"]').first.tap()
        focused(p,'#fields [data-edit=copies]')
        check_width(p)
        finish(p)
        print('Touch, focus, keyboard and overflow passed at',size,flush=True)


def test_denied(b,base):
    p=page(b,(390,844),'light',True)
    p.add_init_script("""Object.defineProperty(window,'localStorage',{get(){throw Error('offline')}});""")
    p.goto(base+LAB+'?example=shop')
    before=metrics(p)
    p.tap('#hint-switch')
    assert not p.is_visible('#hint-count')
    p.tap('#hint-switch')
    assert metrics(p)==before and p.is_visible('#hint-count')
    finish(p)
    print('Switch works with browser storage disabled.',flush=True)


if __name__ == '__main__':
    with local_site() as origin, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('LAB_CHROME') or which('chromium'))
        for group in [test_modes,test_location,test_placement,test_comparison,test_touch,test_denied]:
            if len(sys.argv)==1 or group.__name__.split('_')[1] in sys.argv[1:]:
                group(browser,origin)
        browser.close()
