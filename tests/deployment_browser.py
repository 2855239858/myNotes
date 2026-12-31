"""Playwright checks for system design selection, placement and role reports."""
import json
import os
import sys
from pathlib import Path
from shutil import which
import tempfile

from playground_browser import (LAB, RESEARCH, KEY, finish, local_site, no_overflow,
                                page, project, ready, set_field, sync_playwright)


def complete(p):
    # The report button lives inside the topology, hidden while deploying.
    p.wait_for_function("()=>!document.querySelector('#report').disabled", timeout=18000)


def open_view(p, kind):
    p.click(f'#lab-nav [data-view="{kind}"]')
    assert p.is_visible({'deploy': '#deployment', 'overview': '#overview', 'map': '#viewport'}[kind])


def check_width(p):
    no_overflow(p)
    overflow = p.evaluate("""()=>[...document.querySelectorAll(
      '#deployment,#overview,.board-wrap,.view-intro,.host-block,.tech-header,.tech-body,.sheet-buttons,.unit-pick'
      )].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2)
      .map(el=>[el.className,el.scrollWidth,el.clientWidth])""")
    assert not overflow, (p.viewport_size, overflow)


def test_selection(b, base):
    p = page(b)
    p.goto(base + LAB)
    ready(p)
    draft = project(p)
    p.hover('#library [data-type=mysql]')
    assert 'MySQL' in p.inner_text('#tech-peek:visible')
    assert p.locator('#library .part-preview').count() == 38
    for group in p.locator('#library details').all():
        if not group.evaluate('el=>el.open'):
            group.locator('summary').click()
        for item in group.locator('.part-preview').all():
            key = item.get_attribute('data-tech')
            item.click()
            assert p.input_value('[data-compare=left]') == key
            assert p.input_value('[data-compare=right]') != key
            assert p.locator('.tech-duo').count() == 7
            assert '语义与可靠性' in p.inner_text('.tech-body')
            p.click('.tech-switch [data-topic=references]')
            assert p.locator('.sources').count() == 2
            assert p.locator('.sources a[href^="https://"]').count() >= 4
            p.keyboard.press('Escape')
    assert project(p) == draft
    p.locator('.node-tools [data-tech=mysql]').press('Enter')
    p.click('.tech-switch [data-topic=params]')
    assert p.input_value('#trial-slot') == 'n4'
    el = p.locator('[data-tweak=sortMB][data-variant=postgres]')
    el.fill('10')
    el.press('Tab')
    assert not p.inner_text('#trial-issue')
    el.fill('-1')
    el.press('Tab')
    assert el.input_value() == '10'
    p.click('.tech-switch [data-topic=measure]')
    p.wait_for_selector('#tech-results table', timeout=18000)
    assert p.locator('.history-data tbody tr').count() == 3
    assert p.locator('.history-data a').count() == 4
    result = p.locator('#tech-results tbody tr').filter(has_text='入口 P95').first
    cells = result.locator('td').all_text_contents()
    assert cells[-1] != cells[-2], cells
    assert project(p) == draft
    p.click('.tech-side [data-use=postgres]')
    ready(p)
    saved = project(p)['nodes'][3]
    assert saved['type'] == 'postgres' and saved['tune']['sortMB'] == 10
    p.click('#fields [data-fold=choices] summary')
    memory = p.locator('#fields [data-tune=workMB]')
    memory.fill('12')
    memory.press('Tab')
    ready(p)
    assert project(p)['nodes'][3]['tune']['workMB'] == 12
    check_width(p)
    for pair, label in [('mysql,postgres','117.19'), ('kafka,rabbit','58.59')]:
        p.goto(base + LAB + '?example=shop&compare=' + pair + '&trial=matched')
        p.wait_for_selector('#tech-results table', timeout=15000)
        assert label in p.inner_text('#tech-results')
        assert p.input_value('#trial-slot') == ''
        assert '本轮对照练习' in p.inner_text('#tech-results')
        p.click('.tech-switch [data-topic=params]')
        p.locator('.knob-help summary').first.click()
        assert p.locator('.knob-help[open] p').first.is_visible()
        p.click('#close-sheet')
        ready(p)
        assert project(p)['nodes'][3]['type'] == 'postgres'
    p.goto(base + LAB)
    ready(p)
    p.click('.part-preview[data-tech=http]')
    p.click('.tech-switch [data-topic=params]')
    p.select_option('#trial-slot','')
    p.click('.tech-side [data-use=event]')
    event = project(p)['nodes'][-1]
    assert event['type'] == 'event' and event['p']['rps'] == 500 and event['p']['kb'] == 2
    finish(p)
    print('38 previews, references, editable comparisons, isolated trials and actual substitution passed.', flush=True)


def test_placement(b, base):
    p = page(b)
    p.goto(base + LAB)
    ready(p)
    open_view(p, 'deploy')
    p.click('[data-platform=server]')
    form = p.locator('#host-form')
    form.locator('[name=ram]').fill('100')
    form.locator('[name=reserve]').fill('100')
    p.click('#submit-env')
    assert '预留' in form.locator('.form-error').inner_text()
    form.locator('[name=reserve]').fill('0')
    p.click('#submit-env')
    p.drag_and_drop('.deployment-shelf [data-workload=n4]', '[data-drop-env=h1]')
    complete(p)
    assert project(p)['nodes'][3]['on'] == ['h1']
    host = p.locator('[data-drop-env=h1]')
    assert 'OOM' in host.inner_text()
    host.locator('[data-resources]').click()
    assert '无法启动' in p.inner_text('#machine-report')
    assert '128 MiB' in p.inner_text('#machine-report')
    p.locator('#resource-second').press('ArrowRight')
    assert '1–2' in p.inner_text('#resource-time')
    p.keyboard.press('Escape')
    host.locator('[data-edit-env]').click()
    p.click('[data-shape=medium]')
    assert form.locator('[name=ram]').input_value() == '16384'
    p.click('#submit-env')
    complete(p)
    p.drag_and_drop('.deployment-shelf [data-workload=n5]', '[data-drop-env=h1]')
    complete(p)
    assert host.locator('.work-chip').count() == 2
    assert 'OOM' not in host.inner_text()
    host.locator('[data-resources]').click()
    assert all(label in p.inner_text('#machine-report') for label in ['Kafka', 'MySQL', '磁盘', 'CPU'])
    p.keyboard.press('Escape')
    # Create directly from the library on a host, then undo the disconnected node.
    p.click('#more-parts summary')
    p.drag_and_drop('[data-create-part=rabbit]', '[data-drop-env=h1]')
    added = project(p)['nodes'][-1]
    assert added['type'] == 'rabbit' and added['on'] == ['h1']
    p.click('#deployment [data-action=undo]')
    complete(p)
    assert len(project(p)['nodes']) == 6
    p.click('#new-environment')
    p.click('#sheet [data-platform=server]')
    p.click('[data-shape=small]')
    p.fill('#host-form [name=units]', '2')
    p.click('#submit-env')
    p.click('.deployment-shelf [data-workload=n2]')
    p.check('#place-form [value=h1]')
    p.check('#place-form [value=h2]')
    p.fill('#place-count input', '100')
    assert '100 实例 · 3 台主机' in p.inner_text('.assignment-preview')
    p.click('#place-save')
    complete(p)
    assert project(p)['nodes'][1]['on'] == ['h1', 'h2']
    open_view(p, 'map')
    card = p.locator('[data-node=n2]')
    assert card.locator('.replica-stack[data-size="100"] i').count() == 2
    assert card.locator('.machine-stack g').count() == 3
    assert card.locator('.machine-stack .tier-1').count() == 1
    assert '100实例' in card.inner_text()
    open_view(p, 'overview')
    p.click('.view-actions [data-goals]')
    for key, value in [('p95','30'), ('value','4.5'), ('hourly','3'), ('budget','0.001')]:
        p.fill(f'#goal-form [name={key}]', value)
    for key in ['ordered', 'durable', 'isolate']:
        p.check(f'#goal-form [name={key}]')
    p.click('#goal-form [type=submit]')
    complete(p)
    p.click('#overview [data-lens=user]')
    assert '按时成功' in p.inner_text('#overview')
    p.click('#overview [data-lens=business]')
    assert '待核实' in p.inner_text('#overview') and '成本明细' in p.inner_text('#overview')
    p.click('#overview [data-lens=architect]')
    assert '100 个实例共用 3 台主机' in p.inner_text('#overview')
    check_width(p)
    saved = project(p)
    assert saved['goals']['durable'] and saved['goals']['p95'] == 30
    with tempfile.TemporaryDirectory() as td:
        with p.expect_download() as dl:
            p.click('#export')
        path = Path(td) / 'deploy.json'
        dl.value.save_as(path)
        assert json.loads(path.read_text(encoding='utf-8')) == saved
        p.click('#templates')
        p.click('[data-example=shop]')
        p.set_input_files('#import-file', path)
        p.wait_for_function("k=>JSON.parse(localStorage.getItem(k))?.hosts?.length===2", arg=KEY)
        assert project(p) == saved
        p.reload()
        ready(p)
        assert project(p) == saved
    finish(p)
    print('Drag, resource diagnosis, heterogenous hosts, stacks, objectives, import and export passed.', flush=True)


def test_platforms(b, base):
    p = page(b)
    p.goto(base + LAB + '?example=elastic&view=overview')
    complete(p)
    assert '期望峰值 6，在线峰值 4' in p.inner_text('#overview')
    p.click('.host-observation[data-resources=h1]')
    assert p.locator('#machine-unit option').count() == 2
    p.select_option('#machine-unit', 'h1~1')
    assert '用户服务 #2' in p.inner_text('#machine-report')
    p.keyboard.press('Escape')
    open_view(p, 'deploy')
    p.click('[data-edit-env=h1]')
    p.fill('#host-form [name=units]', '4')
    p.click('#submit-env')
    complete(p)
    open_view(p, 'overview')
    assert '期望峰值 6，在线峰值 6' in p.inner_text('#overview')
    assert project(p) is None
    p.goto(base + LAB + '?example=queueScale&view=overview&lens=business')
    complete(p)
    assert '最高在途 529' in p.inner_text('#overview')
    open_view(p, 'deploy')
    p.click('#deployment [data-trial-environment=h1]')
    p.select_option('#trial-choice', 'period')
    p.fill('#trial-values', '4, 30')
    p.click('#trial-go')
    p.wait_for_function("()=>document.querySelector('#trial-status').textContent.includes('已完成 2 档')", timeout=18000)
    assert '最高在途 529' in p.inner_text('#trial-rows')
    assert '最高在途 8,252' in p.inner_text('#trial-rows')
    p.click('#trial-rows button[data-use]')
    complete(p)
    open_view(p, 'overview')
    p.click('[data-lens=business]')
    assert '最高在途 8,252' in p.inner_text('#overview')
    p.click('#overview [data-action=compare]')
    assert '8,252' in p.inner_text('#sheet')
    p.keyboard.press('Escape')
    p.goto(base + LAB + '?example=functions&view=deploy')
    complete(p)
    assert p.locator('[data-drop-env=h1] [data-workload=n2]').is_visible()
    p.drag_and_drop('.deployment-shelf [data-workload=n2]', '[data-drop-env=h2]')
    complete(p)
    assert p.locator('[data-drop-env=h2] [data-workload=n2]').is_visible()
    p.click('[data-edit-env=h2]')
    assert p.input_value('#host-form [name=podRAM]') == '1769'
    assert p.locator('#host-form [name=podCPU]').count() == 0
    p.keyboard.press('Escape')
    open_view(p, 'overview')
    assert 'AWS Lambda' in p.inner_text('#overview')
    p.click('#overview [data-lens=user]')
    assert '每次请求的结局' in p.inner_text('#overview')
    p.goto(base + LAB + '?example=shared&view=deploy')
    complete(p)
    assert p.locator('[data-drop-env=h1] [data-workload]').count() == 3
    p.click('#new-environment')
    p.click('#sheet [data-platform=run]')
    p.select_option('#host-form [name=podCPU]', '8')
    p.click('#submit-env')
    assert '内存' in p.inner_text('#host-form .form-error')
    p.fill('#host-form [name=podRAM]', '4096')
    p.click('#submit-env')
    complete(p)
    p.click('.deployment-shelf [data-workload=n5]')
    assert p.locator('#place-form [data-mode-host=run]').is_disabled()
    p.keyboard.press('Escape')
    p.drag_and_drop('.deployment-shelf [data-workload=n5]', '.automatic')
    complete(p)
    assert not p.locator('[data-drop-env=h1] [data-workload=n5]').count()
    check_width(p)
    assert project(p) is None
    finish(p)
    print('HPA sizing, KEDA trials, delivery baseline, Cloud Run and Lambda eligibility passed.', flush=True)



def test_calibration(b, base):
    for touch, size in [(False, (1366, 840)), (True, (390, 844))]:
        p = page(b, size, 'dark' if touch else 'light', touch)
        p.goto(base + LAB)
        ready(p)
        draft = project(p)
        click = p.tap if touch else p.click
        click('[data-node=n2] .node-face')
        click('#fields [data-fold=usage] summary')
        click('#fields [data-measure=n2]')
        click('#measure-example')
        check_width(p)
        assert p.input_value('#measure-form [name=count]') == '500000'
        assert '0.003518' in p.inner_text('#measure-preview')
        assert project(p) == draft
        p.fill('#measure-form [name=cpuSeconds]', '10000')
        assert '超过' in p.inner_text('#measure-form .form-error')
        assert p.is_disabled('#measure-form [type=submit]')
        for key, value in [('count', '2000'), ('localMs','6'), ('cpuSeconds','3'), ('rss','130'),
                           ('extraMiB','100'), ('extraOps','40')]:
            p.fill(f'#measure-form [name={key}]', value)
        assert '25 %' in p.inner_text('#measure-preview')
        click('#measure-form [type=submit]')
        ready(p)
        node = project(p)['nodes'][1]
        assert node['tune']['cpuPct'] == 25 and node['tune']['ioKiB'] == 51.2
        assert node['p']['ms'] == 6 and node['p']['job'] == 'custom'
        check_width(p)
        if touch:
            click('[aria-label="收起参数"]')
        click('#undo')
        ready(p)
        assert project(p) == draft
        finish(p)
        print('Measurement conversion, validation, apply and undo passed at', size, flush=True)


def test_mobile(b, base):
    for size in [(320,640),(390,844),(700,840),(844,390),(1024,768)]:
        p = page(b, size, 'dark' if size[0] in (320,700) else 'light', True)
        p.goto(base + LAB + '?example=elastic&view=deploy')
        complete(p)
        check_width(p)
        p.tap('.deployment-shelf [data-workload=n2]')
        p.tap('#place-form [data-create-env]')
        p.tap('#sheet [data-platform=server]')
        check_width(p)
        p.tap('#submit-env')
        complete(p)
        assert p.locator('[data-drop-env=h2] [data-workload=n2]').count() == 1
        p.tap('[data-drop-env=h2] [data-resources]')
        check_width(p)
        assert '用户服务' in p.inner_text('#machine-report')
        p.tap('#close-sheet')
        p.tap('#lab-nav [data-view=overview]')
        for lens in ['user','business','architect']:
            p.tap(f'[data-lens={lens}]')
            check_width(p)
        p.tap('#overview .view-actions [data-goals]')
        check_width(p)
        p.fill('#goal-form [name=p95]', '25')
        p.tap('#goal-form [type=submit]')
        complete(p)
        p.tap('#capacity')
        assert p.input_value('#sweep-form [name=budget]') == '25'
        check_width(p)
        p.tap('#close-sheet')
        p.tap('#lab-nav [data-view=map]')
        p.tap('[data-node=n4] .node-face')
        p.tap('.node-tools [data-tech]')
        for topic in ['decision','references','params','measure']:
            p.tap(f'.tech-switch [data-topic={topic}]')
            if topic == 'measure':
                p.wait_for_selector('#tech-results table', timeout=18000)
                assert '25 ms' in p.inner_text('#tech-results')
            check_width(p)
        p.tap('#close-sheet')
        p.goto(base + RESEARCH + '#tech-postgres')
        assert p.is_visible('#tech-postgres[open] li')
        check_width(p)
        assert p.locator('#reference details').count() == 38
        assert p.locator('#reference li a').count() >= 115
        p.tap('#tech-postgres a[href^="system-design-lab"]')
        assert p.input_value('[data-compare=left]') == 'postgres'
        check_width(p)
        finish(p)
        print('Touch placement, goals, sources and comparison passed at', size, flush=True)


if __name__ == '__main__':
    with local_site() as origin, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('LAB_CHROME') or which('chromium'))
        for group in [test_selection, test_placement, test_platforms, test_calibration, test_mobile]:
            if len(sys.argv) == 1 or group.__name__.split('_')[1] in sys.argv[1:]:
                group(browser, origin)
        browser.close()
