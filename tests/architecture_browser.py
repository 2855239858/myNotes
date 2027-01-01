"""End-to-end architectural interview practice. Use LAB_CHROME for system Chrome."""
from pathlib import Path
from shutil import which
from tempfile import TemporaryDirectory
import json
import os
import sys

from playground_browser import LAB, finish, local_site, page, project, sync_playwright
from deployment_browser import check_width, complete
from interview_browser import PREFIX, focused, step

HERE = Path(__file__).resolve().parents[1] / 'web' / 'playground'
READING = json.loads((HERE / 'architecture-reading.json').read_text(encoding='utf8'))
EXAMPLE = LAB + '?example=study-'
ATTEMPT = LAB + '?interview='
GUIDE = 'system-design-cases.html'
SIZES = [(320, 626), (390, 844), (844, 390), (1366, 840)]


def workbook(p, level, task='metrics'):
    key = PREFIX + task + '.tier' + str(level)
    return p.evaluate('key=>JSON.parse(localStorage.getItem(key))', key)


def result(p, expected='ok'):
    p.wait_for_selector('#review-result', timeout=30000)
    assert p.get_attribute('#review-result', 'data-state') == expected, p.inner_text('#sheet')[:600]
    check_width(p)


def click_chart(p, tab):
    p.click('#case-bar [data-arch='+tab+']')


def test_matrix(b, base):
    p = page(b, SIZES[0], 'dark', True)
    for key in READING:
        p.goto(base + EXAMPLE + key)
        complete(p)
        for level in [1, 3, 2]:
            p.tap(f'#case-bar [data-scene-tier="{level}"]')
            p.wait_for_selector('#case-bar [data-state=ok]', timeout=15000)
            assert 'tier='+str(level) in p.url, (key, level, p.url)
            assert p.locator('#flow-focus option').count() >= 3
            check_width(p)
            assert not p.errors, (key, level, p.errors)
        click_chart(p, 'outcome')
        assert p.locator('.arch-lane').count() >= 2
        p.click('.arch-tabs [data-arch=learn]')
        assert READING[key]['gap'] in p.inner_text('#sheet')
        assert p.locator('.arch-obligations dt').count() >= 1
        p.click('#close-sheet')
    finish(p)
    print('All 31 examples, 93 tier changes on narrow screens, reports, checks and reading passed.', flush=True)


def test_decisions(b, base):
    for width, height in SIZES:
        p = page(b, (width, height), 'dark' if width < 1200 else 'light', width < 900)
        p.goto(base+EXAMPLE+'metrics')
        complete(p)
        assert p.locator('#cards .block').count() == 17
        if width < 660:
            assert p.input_value('#flow-focus') == 'src'
            assert p.locator('#cards .block:visible').count() == 6
            assert int(p.inner_text('#scale')[:-1]) >= 70
        p.focus('#flow-focus')
        p.keyboard.press('ArrowDown')
        p.keyboard.press('ArrowDown')
        assert p.evaluate("()=>document.activeElement.id") == 'flow-focus'
        assert p.input_value('#flow-focus') == ('tick' if width < 660 else 'dash')
        p.click('.focus-strip button:last-child')
        assert p.evaluate("()=>document.activeElement.matches('[data-arch-focus]')")
        p.click('[data-arch-focus=""]')
        click_chart(p, 'decide')
        p.select_option('#architecture-form select[name=group]', 'raw')
        p.click('[data-arch-preview]')
        p.wait_for_selector('#arch-preview h3')
        focused(p, '#arch-preview h3')
        assert '通知风暴' in p.inner_text('#arch-preview')
        assert '80 条' in p.inner_text('#arch-preview')
        check_width(p)
        p.click('#architecture-form button[type=submit]')
        p.wait_for_selector('#case-bar [data-state=warn]')
        click_chart(p, 'outcome')
        assert '通知风暴' in p.inner_text('#sheet')
        p.click('#close-sheet')
        p.keyboard.press('Control+z')
        p.wait_for_selector('#case-bar [data-state=ok]')
        click_chart(p, 'plans')
        p.wait_for_selector('.two-plans', timeout=20000)
        assert p.inner_text('.two-plans').count('通过') >= 2
        p.click('[data-scene-plan=b]')
        complete(p)
        assert 'plan=b' in p.url and p.locator('#cards .block').count() == 15
        p.keyboard.press('Control+z')
        assert 'plan=b' not in p.url and p.locator('#cards .block').count() == 17
        p.reload()
        complete(p)
        assert p.locator('#cards .block').count() == 17
        finish(p)
    print('Clock focus, trial before commit, A/B worksheets, viewport, undo and link consistency passed.', flush=True)


def test_trial(b, base):
    for size in [SIZES[0], SIZES[3]]:
        p = page(b, size, 'dark', size == SIZES[0])
        p.goto(base+EXAMPLE+'metrics')
        complete(p)
        click_chart(p, 'outcome')
        p.locator('.arch-lane summary').first.click()
        trace = p.locator('.arch-timing').first
        assert '时序库 · 写入' in trace.inner_text()
        assert '入口确认后，后台又用了' in trace.inner_text()
        assert trace.locator('.time-track').count() >= 6
        assert '全系统' in p.inner_text('.arch-cost')
        assert p.locator('.arch-cost progress').count() >= 3
        assert '每千目标分钟' in p.inner_text('#sheet')
        check_width(p)
        p.click('.arch-tabs [data-arch=decide]')
        p.fill('#architecture-form [name=wait]', '20')
        p.click('[data-arch-trial="0"]')
        p.wait_for_selector('#single-result h3')
        focused(p, '#single-result h3')
        assert '80 条' in p.inner_text('#single-result')
        assert '20 秒' not in p.inner_text('#single-result .trial-changes')
        check_width(p)
        p.click('[data-close-trial]')
        focused(p, '[data-arch-trial="0"]')
        assert p.input_value('#architecture-form [name=wait]') == '20'
        p.click('[data-arch-preview]')
        p.click('[data-focus-control=wait]')
        focused(p, '#architecture-form [name=wait]')
        p.click('[data-arch-trial="2"]')
        p.wait_for_selector('#single-result h3')
        assert '按时写入 0 /' in p.inner_text('#single-result')
        assert '402.33' in p.inner_text('#single-result')
        check_width(p)
        p.click('[data-use-trial]')
        p.wait_for_selector('#case-bar [data-state=warn]')
        assert p.locator('.outcome-warning').count() > 0
        click_chart(p, 'decide')
        assert p.input_value('#architecture-form [name=wait]') == '3'
        assert p.input_value('#architecture-form [name=tags]') == '5'
        p.click('#close-sheet')
        p.click('#hint-switch')
        assert p.locator('.outcome-warning').count() == 0
        assert not p.locator('#case-bar [data-state=warn]').count()
        click_chart(p, 'outcome')
        assert not p.locator('#sheet .arch-fix').count()
        assert p.locator('#sheet .arch-lane').count() == 5
        p.click('#close-sheet')
        p.click('#hint-switch')
        assert p.locator('.outcome-warning').count() > 0
        click_chart(p, 'decide')
        p.select_option('#architecture-form [name=cells]', '20')
        p.click('#architecture-form button[type=submit]')
        p.wait_for_selector('#case-bar [data-state=ok]')
        click_chart(p, 'outcome')
        assert '201.17' in p.inner_text('#sheet')
        check_width(p)
        finish(p)
    print('Independent one-change trials, ACK traces, cost breakdown, hints and recovery passed.', flush=True)


def test_interview(b, base):
    p = page(b, SIZES[1], 'dark', True)
    p.goto(base+LAB)
    complete(p)
    original = project(p)
    p.goto(base+ATTEMPT+'metrics&tier=2')
    assert p.locator('.arch-obligations dt').count() == 5
    assert '38 秒' in p.inner_text('.arch-obligations')
    p.click('[data-ask=goals]')
    step(p, 'estimate')
    for key, value in [('avg', '333333'), ('peak', '33333'), ('band', '5.09')]:
        p.fill('#estimate-'+key, value)
    p.press('#estimate-band', 'Enter')
    assert p.locator('.estimate-mark[data-ok=true]').count() == 3
    step(p, 'debrief')
    p.fill('[data-note=api]', '原稿里的 API')
    p.click('.drill-notes+details summary')
    p.check('[data-self-check="0"]')
    assert READING['metrics']['reply'] in p.inner_text('#sheet')
    step(p, 'build')
    p.click('[data-arch-skeleton]')
    assert not p.locator('#lines [data-edge]').count()
    p.click('#interview-submit')
    result(p, 'warn')
    assert '需要接通' in p.inner_text('#review-result')
    before = workbook(p, 2)
    assert before['attempts'] == 1 and not before['passed']
    step(p, 'reference')
    p.wait_for_selector('.two-plans', timeout=20000)
    p.click('[data-scene-plan=b]')
    complete(p)
    p.click('#interview-submit')
    result(p)
    assert '100 / 100' in p.inner_text('#review-result')
    p.click('[data-arch-round="2"]')
    focused(p, '[data-arch-round="2"]')
    assert '第 20–25 秒' in p.inner_text('#arch-round')
    step(p, 'estimate')
    p.fill('#estimate-avg', '999')
    step(p, 'debrief')
    p.fill('[data-note=api]', '参考图临时想法')
    with TemporaryDirectory() as root:
        with p.expect_download() as event:
            p.click('[data-drill=notes]')
        path = Path(root)/'recap.md'
        event.value.save_as(path)
        text = path.read_text(encoding='utf8')
        for phrase in ['参考副本 B', '参考图临时想法', '故障与恢复', '100 / 100', READING['metrics']['ask'], READING['metrics']['reply']]:
            assert phrase in text, phrase
    p.click('#close-sheet')
    p.click('#interview-bar [data-drill=resume]')
    assert workbook(p, 2) == before
    assert not p.locator('#lines [data-edge]').count()
    p.click('.ib-topic')
    p.click('[data-drill-tier="1"]')
    step(p, 'estimate')
    assert p.input_value('#estimate-avg') == ''
    p.fill('#estimate-avg', '666.67')
    assert workbook(p, 1)['answers']['avg'] == '666.67'
    assert workbook(p, 2) == before
    step(p, 'brief')
    p.click('[data-drill-tier="2"]')
    p.reload()
    step(p, 'estimate')
    assert p.input_value('#estimate-avg') == '333333'
    step(p, 'debrief')
    assert p.input_value('[data-note=api]') == '原稿里的 API'
    assert p.is_checked('[data-self-check="0"]')
    p.click('#close-sheet')
    p.click('#interview-bar [data-drill=exit]')
    assert project(p) == original
    finish(p)
    print('Tier persistence, estimates, assessment, reference isolation, export and return to workspace passed.', flush=True)


def test_wiring(b, base):
    p = page(b, SIZES[0], 'dark', True)
    p.goto(base+ATTEMPT+'metrics&tier=2')
    step(p, 'build')
    p.tap('[data-arch-skeleton]')
    p.tap('#case-bar [data-arch-wire]')
    for start, end in [
        ('src', 'discover'), ('discover', 'collect'), ('collect', 'log'),
        ('log', 'roll'), ('roll', 'tsdb'), ('dash', 'query'), ('query', 'cache'),
        ('cache', 'tsdb'), ('tick', 'rule'), ('rule', 'tsdb'), ('alarm', 'router'),
        ('router', 'channel'), ('archive', 'compact'), ('compact', 'tsdb'), ('compact', 'cold')
    ]:
        p.select_option('#wire-builder [name=start]', start)
        p.select_option('#wire-builder [name=end]', end)
        p.tap('#wire-builder button')
        assert '已连接' in p.inner_text('#wire-feedback')
    assert not p.locator('#lines [data-trigger]').count()
    p.tap('[data-wire-type=event]')
    p.select_option('#wire-builder [name=start]', 'rule')
    p.select_option('#wire-builder [name=end]', 'alarm')
    p.tap('#wire-builder button')
    assert '已添加事件线' in p.inner_text('#wire-feedback')
    assert p.locator('#lines [data-trigger]').count() == 1
    p.tap('[data-wire-type=data]')
    check_width(p)
    p.press('[data-wire-move=e15]', 'Enter')
    focused(p, '[data-wire-detail=e15]')
    p.press('[data-wire-done]', 'Enter')
    focused(p, '#case-bar [data-arch-wire]')
    p.wait_for_selector('#case-bar [data-state=warn]')
    click_chart(p, 'outcome')
    assert '缺少先读凭据' in p.inner_text('#sheet')
    p.click('#close-sheet')
    p.tap('#case-bar [data-arch-wire]')
    p.tap('[data-wire-move=e14]')
    p.tap('[data-wire-drop=e15]')
    focused(p, '[data-wire-policy=compact]')
    p.select_option('#wire-builder [name=start]', 'compact')
    p.select_option('#wire-builder [name=end]', 'cold')
    p.tap('#wire-builder button')
    p.tap('[data-wire-done]')
    complete(p)
    p.tap('#interview-submit')
    result(p)
    assert workbook(p, 2)['passed']
    assert '97 / 100' in p.inner_text('#review-result')
    p.reload()
    p.click('#close-sheet')
    assert p.locator('#lines [data-edge]:not([data-trigger])').count() == 15
    assert p.locator('#lines [data-trigger]').count() == 1
    finish(p)

    p = page(b, SIZES[2], 'light', True)
    p.goto(base+ATTEMPT+'metrics&tier=1')
    step(p, 'build')
    p.tap('[data-arch-skeleton]')
    for start, end in [('src', 'discover'), ('discover', 'collect'), ('collect', 'tsdb')]:
        p.tap('[data-node='+start+'] .outlet')
        p.tap('[data-node='+end+'] .node-face')
    assert p.locator('#lines [data-edge]').count() == 3
    finish(p)

    p = page(b)
    p.goto(base+ATTEMPT+'metrics&tier=1&hints=off')
    p.click('#close-sheet')
    for role in ['discover', 'collect', 'query', 'cache', 'rule', 'router']:
        p.click('[data-recipe='+role+']')
        assert p.locator('#cards [data-node='+role+']').count() == 1
        assert p.locator('#library [data-arch-node='+role+']').count() == 1
    assert len(workbook(p, 1)['draft']['nodes']) == 12
    assert p.get_attribute('#hint-switch', 'aria-checked') == 'false'
    assert not p.is_visible('#hint-count')
    check_width(p)
    finish(p)
    print('Actual 15-edge submission, ordering feedback, undo and keyboard focus, landscape ports, role recipes passed.', flush=True)


def test_capacity(b, base):
    p = page(b)
    p.goto(base+EXAMPLE+'throttle')
    complete(p)
    p.click('#capacity')
    assert p.input_value('#sweep-form [name=period]') == '12'
    assert '租户访问' in p.inner_text('#sheet-content')
    p.fill('#sweep-form [name=loss]', '45')
    p.fill('#sweep-form [name=slo]', '55')
    p.click('#sweep-go')
    p.wait_for_selector('#sweep-result table', timeout=30000)
    assert '业务验收' in p.inner_text('#sweep-table')
    assert '用量核验' in p.inner_text('#sweep-result')
    check_width(p)
    finish(p)
    print('Case capacity tests report fixed clocks, per-workflow results and business constraints.', flush=True)


def test_guide(b, base):
    p = page(b, SIZES[0], 'light', True)
    p.goto(base+GUIDE+'#v2-5')
    assert p.locator('.sd-chapter').count() == 29
    assert p.locator('.sd-scene').count() == 31
    p.click('#scenario-metrics > summary')
    p.click('#scenario-metrics details summary')
    assert READING['metrics']['reply'] in p.inner_text('#scenario-metrics')
    check_width(p)
    p.click('#scenario-metrics a[href*="tier=3"]')
    p.wait_for_selector('#sheet[open] .drill-tabs')
    assert p.url.endswith(ATTEMPT+'metrics&tier=3')
    assert '监控本身失联' in p.inner_text('#sheet')
    p.goto(base+'system-design-research.html#architecture-model')
    assert '每秒约 333,333 个样本' in p.inner_text('#architecture-model')
    check_width(p)
    finish(p)
    print('Two-volume case guide, oral example, challenge link and methodology passed.', flush=True)


if __name__ == '__main__':
    with local_site() as origin, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.environ.get('LAB_CHROME') or which('chromium'))
        for group in [test_guide, test_matrix, test_decisions, test_trial, test_interview, test_wiring, test_capacity]:
            if len(sys.argv) == 1 or group.__name__.split('_')[1] in sys.argv[1:]:
                group(browser, origin)
        browser.close()
