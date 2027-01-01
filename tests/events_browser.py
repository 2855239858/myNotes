"""Exercise event edges and the construction checklist on the built public page."""
import json
import os
from pathlib import Path
from shutil import which
import sys
from tempfile import TemporaryDirectory

from playground_browser import LAB, finish, local_site, page, project, sync_playwright
from deployment_browser import check_width, complete

METRICS = LAB + '?example=study-metrics&tier=2'
BLANK = LAB + '?build=metrics&tier=1&plan=a'
WIRE = '#lines [data-trigger]'


def edit_number(p, field, value):
    el = p.locator('[data-event-field=' + field + ']')
    el.fill(str(value))
    el.press('Enter')
    complete(p)


def event_point(p, selector=WIRE):
    # A straight SVG segment has zero geometric height even though its
    # transparent hit stroke is wide. Aim at the actual screen-space curve.
    return p.locator(selector + ' .wire-hit').first.evaluate("""el=>{
        const v=el.getPointAtLength(el.getTotalLength()/2).matrixTransform(el.getScreenCTM());
        return [v.x,v.y]
    }""")


def center(p, selector):
    box = p.locator(selector).first.bounding_box()
    return (box['x']+box['width']/2, box['y']+box['height']/2)


def expect_delay(p, expected):
    complete(p)
    assert expected in p.inner_text('#readout'), p.inner_text('#readout')[:130]


def export_data(p):
    with p.expect_download() as dl:
        p.click('#export')
    with TemporaryDirectory() as folder:
        dest = Path(folder) / 'design.json'
        dl.value.save_as(dest)
        return json.loads(dest.read_text(encoding='utf-8-sig'))


def test_edit(b, base):
    p = page(b, (1440, 900), 'dark')
    p.goto(base + METRICS)
    expect_delay(p, '29.01')
    p.mouse.click(*event_point(p))
    assert '规则评估 → 触发告警' in p.inner_text('.event-head')
    assert '持续 10 s' in p.inner_text('#event-rule-text')
    assert p.locator('[data-trigger].chosen').count() == 1
    p.click('.event-history summary')
    assert '33.01' in p.inner_text('.event-history')
    edit_number(p, 'delayMs', 5000)
    expect_delay(p, '31.01')
    assert '手动设置优先' in p.inner_text('#event-sync')
    p.click('#case-bar [data-arch=decide]')
    assert '分组等待 5 s' in p.inner_text('#sheet .event-overridden')
    p.click('#close-sheet')
    p.click('#event-sync [data-event-reset]')
    expect_delay(p, '29.01')
    p.uncheck('[data-event-field=enabled]')
    complete(p)
    assert '已暂停' in p.inner_text('#event-run')
    assert p.locator('[data-trigger].paused').count() == 1
    p.check('[data-event-field=enabled]')
    expect_delay(p, '29.01')
    p.click('[aria-label="删除事件线"]')
    complete(p)
    assert p.locator(WIRE).count() == 0
    assert '等待事件线' in p.inner_text('[data-node=alarm]')
    assert export_data(p)['triggers'] == []
    p.click('#undo')
    expect_delay(p, '29.01')
    p.click('#redo')
    complete(p)
    p.keyboard.press('e')
    p.click('[data-node=rule] .node-face')
    p.click('[data-node=alarm] .node-face')
    expect_delay(p, '29.01')
    assert p.input_value('[data-event-field=watch]') == 'tsdb'
    p.locator(WIRE).press('Enter')
    assert p.locator('[data-event-field=enabled]').evaluate('el=>document.activeElement===el')
    p.locator('[data-event-field=holdMs]').fill('5000')
    p.keyboard.press('Tab')
    assert p.locator('[data-event-field=delayMs]').evaluate('el=>document.activeElement===el')
    expect_delay(p, '24.01')
    p.click('#report')
    p.click('#sheet [data-event-open]')
    assert p.input_value('[data-event-field=holdMs]') == '5000'
    p.locator(WIRE).focus()
    p.keyboard.press('Delete')
    assert not p.locator(WIRE).count()
    p.click('.mode[data-mode=event]')
    p.mouse.move(*center(p, '[data-node=rule] .outlet'))
    p.mouse.down()
    p.mouse.move(*center(p, '[data-node=alarm] .node-face'), steps=14)
    p.mouse.up()
    expect_delay(p, '29.01')
    check_width(p)
    finish(p)
    print('SVG hit target, editor, timing, pause, delete, undo, drag, keyboard and focus passed.', flush=True)


def test_free(b, base):
    p = page(b, (1366, 840))
    p.goto(base+LAB)
    p.click('#templates')
    p.click('[data-example=empty]')
    p.click('#blank [data-action=first]')
    p.click('#library [data-type=service]')
    p.click('.mode[data-mode=event]')
    p.click('[data-node=n1] .node-face')
    p.click('[data-node=n2] .node-face')
    complete(p)
    assert p.locator(WIRE).count() == 1
    p.click('#report')
    assert '事件派发' in p.inner_text('#sheet')
    p.click('#close-sheet')
    p.click('#capacity')
    assert '静态估算只含' in p.inner_text('#sheet')
    p.click('#close-sheet')
    p.click('[data-action=event-source]')
    p.click('#library [data-type=worker]')
    p.click('#library [data-arch-wire]')
    p.select_option('#wire-builder [name=start]', 'n3')
    p.select_option('#wire-builder [name=end]', 'n4')
    p.click('#wire-builder button')
    p.click('[data-wire-type=event]')
    p.select_option('#wire-builder [name=start]', 'n2')
    p.select_option('#wire-builder [name=end]', 'n3')
    p.click('#wire-builder button')
    p.click('[data-wire-detail=v2]')
    p.select_option('[data-event-field=metric]', 'latency')
    edit_number(p, 'threshold', 0.1)
    p.select_option('[data-event-field=mode]', 'once')
    edit_number(p, 'copies', 3)
    p.click('[data-fold=guard] summary')
    p.select_option('[data-event-field=watch]', 'n1')
    p.select_option('[data-event-field=watchMetric]', 'arrive')
    p.click('[data-fold=event-endpoints] summary')
    p.locator('[data-event-field=label]').fill('订单完成 <&>')
    p.locator('[data-event-field=label]').press('Enter')
    complete(p)
    assert p.inner_text('#event-run .event-counts span:nth-child(3) b') == '3'
    saved = export_data(p)
    assert len(saved['triggers']) == 2
    assert saved['triggers'][1]['label'] == '订单完成 <&>'
    assert saved['triggers'][1]['watchMetric'] == 'arrive'
    assert saved == project(p)
    p.reload()
    complete(p)
    assert p.locator(WIRE).count() == 2
    p.click('[data-node=n2] .node-face')
    p.click('#fields [aria-label="删除组件"]')
    assert project(p)['triggers'] == []
    p.set_input_files('#import-file', {'name':'roundtrip.json', 'mimeType':'application/json',
                                       'buffer':json.dumps(saved).encode()})
    p.wait_for_selector('[data-trigger=v2]')
    complete(p)
    assert project(p) == saved
    p.click('#library [data-arch-wire]')
    p.click('[data-wire-drop=v2]')
    assert p.locator(WIRE).count() == 1
    p.click('[data-wire-done]')
    p.click('[data-node=n3] .node-face')
    assert p.input_value('[data-arch-field=clock]') == 'event'
    p.select_option('[data-arch-field=clock]', 'pulse')
    assert project(p)['nodes'][2]['clock']['mode'] == 'pulse'
    check_width(p)
    finish(p)
    print('Free event-only topology, direct network calls, filters, timers, export/import and cascade passed.', flush=True)


def test_builder(b, base):
    for width, height in [(320, 626), (390, 844), (1366, 840)]:
        p = page(b, (width,height), 'light', width<680)
        p.goto(base + BLANK)
        assert not p.locator('[data-node]').count()
        p.click('#blank [data-action=assembly]')
        assert not p.locator('#build-form').is_visible()
        assert p.locator('[data-build-step=part-src]').bounding_box()['y'] < height
        p.click('[data-build-step=part-src]')
        p.click('[data-build-many=part]')
        p.click('[data-build-many=wire]')
        assert p.locator(WIRE).count() == 0
        p.click('[data-build-step=event-0]')
        assert '23 / 23' in p.inner_text('.build-brief')
        p.click('[data-build-done]')
        expect_delay(p, '29.01')
        p.click('#case-bar [data-arch=outcome]')
        check_width(p)
        p.click('#close-sheet')
        if width < 680:
            p.select_option('#flow-focus','tick')
            p.touchscreen.tap(*event_point(p))
            assert p.locator('.event-head').is_visible()
            assert p.evaluate('document.activeElement.tagName') != 'SELECT'
            check_width(p)
            p.click('#fields [aria-label="删除事件线"]')
            p.tap('.mode[data-mode=event]')
            p.tap('[data-node=rule] .node-face')
            p.tap('[data-node=alarm] .node-face')
            expect_delay(p, '29.01')
            assert p.evaluate('document.activeElement.tagName') != 'SELECT'
        else:
            before = export_data(p)
            assert before['arch']['plan'] == 'a' and len(before['hosts']) == 1
            p.click('#library [data-action=assembly]')
            p.click('[data-build-free]')
            complete(p)
            after = export_data(p)
            assert 'arch' not in after and all('role' not in n for n in after['nodes'])
            assert len(after['triggers']) == 1 and after['triggers'][0]['watch'] == 'tsdb'
            p.click(WIRE)
            assert p.inner_text('#event-run .event-counts span:nth-child(4) b') == '1'
        finish(p)
    print('Zero-node build, mobile hit testing, event removal, reconnection and detaching passed.', flush=True)


def test_reuse(b, base):
    p = page(b)
    p.goto(base + LAB + '?example=empty')
    p.click('#blank [data-action=assembly]')
    p.click('#build-form .build-reuse summary')
    p.select_option('#build-form [name=reuse]', 'tsdb')
    assert '时序分区' in p.inner_text('#reuse-preview')
    p.click('[data-reuse-part]')
    p.wait_for_selector('[data-node=n1]')
    data = export_data(p)
    first = data['nodes'][0]
    assert 'arch' not in data and 'role' not in first
    assert first['type'] == 'prometheus' and first['work']['readMs'] > 0
    assert first['on'] == [data['hosts'][0]['id']] and data['hosts'][0]['name'] == '时序分区'
    p.click('[data-node=n1] .node-face')
    p.click('[data-fold=work] summary')
    for key, value in [('cpu', 4.75), ('ram', 42), ('readMs', 1.25)]:
        el = p.locator('[data-work-field='+key+']')
        el.fill(str(value))
        el.press('Enter')
    data = export_data(p)
    assert data['nodes'][0]['work'] == dict(first['work'], cpu=4.75, ram=42, readMs=1.25)
    p.locator('[data-action=event-source]').drag_to(p.locator('#viewport'), target_position={'x':90, 'y':110})
    p.wait_for_selector('[data-node=n2]')
    data = export_data(p)
    assert len(data['nodes']) == 2 and data['nodes'][1]['clock']['mode'] == 'event'
    assert data['nodes'][0]['work']['cpu'] == 4.75
    check_width(p)
    finish(p)
    print('Reuse in a free design, private placement, per-call costs and dragging event inputs passed.', flush=True)


def test_hints(b, base):
    for w,h in [(320,626), (1440,900)]:
        p = page(b, (w,h))
        p.goto(base + METRICS)
        expect_delay(p, '29.01')
        if w < 680:
            p.select_option('#flow-focus', 'tick')
        p.locator(WIRE).press('Enter')
        edit_number(p, 'delayMs', 60000)
        p.wait_for_selector('[data-event-field=delayMs][data-signal=risk]')
        if w > 680:
            p.click('#hint-switch')
            assert not p.locator('[data-event-field=delayMs][data-signal]').count()
            p.click('#hint-switch')
            assert p.locator('[data-event-field=delayMs][data-signal]').count()
        p.keyboard.press('Escape')
        p.click('#case-bar [data-arch=decide]')
        p.locator('#sheet .event-overridden [data-event-open]').press('Enter')
        assert p.locator('[data-event-field=enabled]').evaluate('el=>document.activeElement===el')
        p.keyboard.press('Tab')
        assert p.locator('[data-event-field=metric]').evaluate('el=>document.activeElement===el')
        p.click('#event-sync [data-event-reset]')
        expect_delay(p, '29.01')
        check_width(p)
        finish(p)
    print('Event field warnings, practice mode and keyboard return from design decisions passed.', flush=True)


def test_window(b, base):
    p = page(b, (1366,840))
    p.goto(base + LAB + '?example=study-exchange&tier=2')
    complete(p)
    p.locator(WIRE).press('Enter')
    assert p.input_value('[data-event-field=windowNode]') == 'checkpoint'
    assert '0.6 ms' in p.inner_text('#event-cost-preview')
    p.click('#library [data-action=assembly]')
    p.click('[data-build-free]')
    complete(p)
    p.locator(WIRE).press('Enter')
    edit_number(p, 'windowMs', 1000)
    assert '3 ms' in p.inner_text('#event-cost-preview')
    edit_number(p, 'windowCpu', 2)
    assert '2 ms' in p.inner_text('#event-cost-preview')
    p.click('[data-node=checkpoint] .node-face')
    p.click('[data-fold=work] summary')
    assert '窗口另加 2 ms' in p.inner_text('[data-fold=work]')
    p.click('[data-fold=work] [data-event-open]')
    p.select_option('[data-event-field=windowNode]', '')
    complete(p)
    saved = export_data(p)
    assert not saved['triggers'][0]['windowNode'] and 'arch' not in saved
    p.click('#undo')
    complete(p)
    assert export_data(p)['triggers'][0]['windowNode'] == 'checkpoint'
    check_width(p)
    finish(p)
    print('Live window costs on a detached design, cost override, disconnection and undo passed.', flush=True)


def test_plans(b, base):
    p = page(b, (1440,900), 'dark')
    p.goto(base + LAB + '?example=empty')
    p.click('#blank [data-action=assembly]')
    for i, (task,tier,plan,events) in enumerate([
        ('metrics',2,'b',1), ('exchange',3,'a',1), ('crawler',2,'a',1),
        ('notify',3,'b',2), ('charge',2,'b',1), ('hotel',2,'a',1),
        ('chat',2,'a',1), ('scale',3,'a',0)
    ]):
        if i:
            p.click('#library [data-action=assembly]')
            p.click('.build-restart summary')
        p.select_option('#build-form [name=topic]', task)
        p.select_option('#build-form [name=tier]', str(tier))
        p.select_option('#build-form [name=plan]', plan)
        p.click('#build-form button')
        assert not p.locator('#cards [data-node]').count()
        p.click('[data-build-many=part]')
        p.click('[data-build-many=wire]')
        for idx in range(events):
            p.click('[data-build-step=event-'+str(idx)+']')
        p.click('[data-build-done]')
        complete(p)
        assert p.locator(WIRE).count() == events
        assert p.locator('#case-bar [data-state=ok]').count(), (task,p.inner_text('#case-bar'))
        assert f'build={task}' in p.url and f'plan={plan}' in p.url
        check_width(p)
    finish(p)
    print('Picker, both plans, all seven event examples and a clock-only case passed.', flush=True)


if __name__ == '__main__':
    with local_site() as origin, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('LAB_CHROME') or which('chromium'))
        for group in [test_edit, test_free, test_builder, test_plans, test_reuse, test_hints, test_window]:
            if len(sys.argv)==1 or group.__name__.split('_')[1] in sys.argv[1:]:
                group(browser, origin)
        browser.close()
