"""End-to-end chapter, component, experiment and practice navigation."""
from pathlib import Path
import json
import os
from shutil import which
import sys

from playground_browser import (LAB, finish, local_site, page, project, ready,
                                set_field, sync_playwright)
from deployment_browser import check_width, complete
from interview_browser import focused, step

GUIDE = 'system-design-cases.html'
LIBRARY = 'system-design-components.html'
ROOT = Path(__file__).resolve().parents[1] / 'web' / 'playground'
BOOK = json.loads((ROOT / 'syllabus.json').read_text(encoding='utf8'))
PAIRS = json.loads((ROOT / 'pairings.json').read_text(encoding='utf8'))
PREDICTIONS = json.loads((ROOT / 'note-results.json').read_text(encoding='utf8'))


def draft(p, base):
    p.goto(base + LAB)
    ready(p)
    if not p.is_visible('[data-owner=n4][data-edit=scan]'):
        p.locator('#cards [data-node=n4]').click()
    set_field(p, 'n4', 'scan', 1)
    ready(p)
    return project(p)


def test_examples(b, base):
    p = page(b, (390, 844), 'dark', True)
    original = draft(p, base)
    p.goto(base + GUIDE)
    assert p.locator('.sd-chapter').count() == 29
    routes = p.locator('.sd-chapter a[href*="example=study-"]').evaluate_all(
        "els=>els.map(a=>a.getAttribute('href'))")
    assert len(routes) == len(set(routes)) == 31
    for route in routes:
        key = route.split('study-')[1]
        chapter = next(c for c in BOOK if key in (c['id'], c.get('extra')))
        p.goto(base + route)
        complete(p)
        check_width(p)
        assert p.locator('#cards .block').count() >= 2
        assert p.locator('#case-bar a').get_attribute('href') == (
            GUIDE + '#v' + str(chapter['vol']) + '-' + str(chapter['no']))
        before = p.inner_text('#project-name')
        p.click('[data-action=practice-sample]')
        assert '?interview=' + key in p.url and p.locator('.drill-anchor').count() >= 2, key
        step(p, 'debrief')
        assert p.locator('.chapter-extension').count() == 1
        p.click('.chapter-extension summary')
        for field in ('ask', 'answer', 'architecture', 'verify'):
            assert chapter[field] in p.inner_text('.chapter-extension'), (key, field)
        p.click('#close-sheet')
        p.click('#interview-bar [data-drill=exit]')
        assert p.url == base + route and p.inner_text('#project-name') == before
        assert project(p) == original
    p.goto(base + LAB + '?interview=library&volume=2')
    for volume, count in [(2, 13), (1, 13), (3, 5), (0, 31)]:
        p.select_option('#course-volume', str(volume))
        assert p.locator('[data-task]:visible').count() == count
        check_width(p)
    for q, key in [('酒店', 'hotel'), ('PostGIS', 'places'), ('OSRM', 'maps')]:
        p.fill('#course-search', q)
        assert p.is_visible('[data-task='+key+']')
    p.fill('#course-search', 'xyz-no-result')
    assert '没有匹配' in p.inner_text('#course-result')
    assert not p.locator('[data-task]:visible').count()
    p.fill('#course-search', '')
    assert p.locator('[data-task]:visible').count() == 31
    finish(p)
    print('31 examples to interviews and back, chapter questions, volume and keyword filters passed.', flush=True)


def test_reading(b, base):
    p = page(b, (390, 844), 'dark', True)
    p.goto(base + LIBRARY)
    routes = p.locator('.sd-path').evaluate_all("""paths=>paths.map(path=>[
        path.id,[...path.querySelectorAll('a')].map(a=>a.getAttribute('href'))])""")
    assert len(routes) == 6
    seen = set()
    for name, links in routes:
        p.goto(base + LIBRARY + '#' + name)
        p.wait_for_selector('#' + name + '[open]')
        p.locator('#' + name + ' a').first.click()
        for i, url in enumerate(links):
            assert p.url.endswith('/' + url) and url not in seen, (p.url, url)
            seen.add(url)
            w,h = [(1366,840), (320,626), (390,844), (844,390)][len(seen) % 4]
            p.set_viewport_size({'width':w, 'height':h})
            p.emulate_media(color_scheme='dark' if len(seen) % 3 else 'light')
            assert 3 <= p.locator('#walkthrough ol > li > strong:first-child').count() <= 5
            assert p.locator('.sd-article details[open]').count() == 0
            p.locator('.sd-jump').click()
            assert p.url.endswith(url + '#interview')
            assert p.locator('.sd-round').count() == 2
            for j in range(2):
                answer = p.locator('.sd-round details').nth(j)
                answer.locator('summary').press('Enter')
                assert answer.locator('p').first.is_visible()
                assert len(answer.inner_text()) > 65
                assert p.locator('.sd-round details[open]').count() == 1
                answer.locator('summary').press('Space')
                assert not answer.locator('p').first.is_visible()
            row = PREDICTIONS[url[7:-5]]
            panel = p.locator('.sd-prediction')
            assert row['question'] in panel.inner_text() and not panel.locator('dl').is_visible()
            panel.locator('summary').click()
            assert row['why'] in panel.inner_text()
            unit = (' ' if row['unit'] != '%' else '') + row['unit']
            assert panel.locator('dd').all_inner_texts() == [f'{n:,}'+unit for n in row['values']]
            check_width(p)
            turns = p.locator('.page-turns a')
            assert turns.first.get_attribute('href') == LIBRARY + '#' + name
            if i+1 < len(links):
                assert turns.last.get_attribute('href') == links[i+1]
                turns.last.click()
            else:
                turns.first.click()
                p.wait_for_selector('#' + name + '[open]')
                assert p.url.endswith(LIBRARY + '#' + name)
    assert len(seen) == 38 and project(p) is None
    p.click('.search-open:visible')
    p.fill('#search-box', '精确搜索 向量')
    p.click('#results a[href="design-vector.html"]')
    p.set_viewport_size({'width':320,'height':626})
    scroll = p.locator('.sd-article .scroll').first
    p.wait_for_selector('.sd-table-tip')
    assert '5 列' in scroll.get_attribute('aria-label')
    scroll.press('ArrowRight')
    p.wait_for_function("()=>document.querySelector('.sd-article .scroll').scrollLeft>0")
    p.set_viewport_size({'width':1440,'height':900})
    p.wait_for_selector('.sd-table-tip', state='detached')
    assert scroll.get_attribute('tabindex') is None and scroll.get_attribute('aria-label') is None
    finish(p)

    plain = b.new_page(java_script_enabled=False, viewport={'width':390, 'height':844})
    plain.goto(base + 'design-kafka.html#interview')
    plain.locator('.sd-round summary').first.click()
    assert plain.locator('.sd-round details[open] p').first.is_visible()
    plain.locator('.sd-prediction summary').click()
    assert plain.locator('.sd-prediction dl').is_visible()
    plain.close()
    print('6 paths, 38 walks, 76 keyboard answers, predictions, responsive tables and no-script reading passed.', flush=True)


def test_articles(b, base):
    p = page(b, (1366, 840))
    original = draft(p, base)
    p.goto(base + LIBRARY)
    urls = p.locator('.sd-post-card a[href^="design-"]').evaluate_all(
        "els=>els.map(a=>a.getAttribute('href'))")
    assert len(set(urls)) == 38
    for i, url in enumerate(urls):
        name = url[7:-5]
        w,h = [(1366,800), (320,640), (390,844), (844,390)][i % 4]
        p.set_viewport_size({'width':w, 'height':h})
        p.goto(base + url)
        check_width(p)
        header = p.locator('.sd-article header')
        assert header.locator('h1').inner_text()
        header.locator('a[href="'+LAB+'?experiment='+name+'"]').click()
        assert p.url.endswith('?experiment='+name), p.url
        p.wait_for_selector('#case-run:not([disabled])', timeout=32000)
        complete(p)
        check_width(p)
        assert p.get_attribute('#case-bar a','href') == url
        value = p.locator('#case-bar .experiment-value')
        initial = value.text_content()
        assert PREDICTIONS[name]['action'] in p.locator('#case-run').inner_text()
        assert initial and '基线' not in initial and 'NaN' not in initial
        p.click('#case-run')
        p.wait_for_function("()=>document.querySelector('.experiment-value')?.textContent.includes('→')",
                            timeout=32000)
        complete(p)
        check_width(p)
        assert '基线' in value.text_content(), (name, value.text_content())
        expected = ' → '.join(f'{x:,}' for x in PREDICTIONS[name]['values'])
        assert expected in value.text_content(), (name, expected, value.text_content())
        assert p.locator('#case-run').get_attribute('data-action') == 'reset-case'
        if name in ('flink','smtp','elastic','sqs','vector'):
            focused(p, '#case-run')
            p.keyboard.press('Enter')
            p.wait_for_function("v=>document.querySelector('.experiment-value')?.textContent===v",
                                arg=initial, timeout=30000)
            focused(p, '#case-run')
        assert project(p) == original, name
        assert p.locator('.node-reading [data-post="'+name+'"]').get_attribute('href') == url
    finish(p)
    print('38 separate posts, direct lab links, 76 measured configurations, reset and draft safety passed.', flush=True)


def test_choices(b, base):
    p = page(b, (320, 626), 'dark', True)
    original = draft(p, base)
    for a, right, question, explanation in PAIRS:
        p.goto(base + LAB + '?compare=' + right + ',' + a + '&topic=architect')
        p.wait_for_selector('.design-question')
        assert p.input_value('[data-compare=left]') == right
        assert p.input_value('[data-compare=right]') == a
        assert question in p.inner_text('.design-question')
        assert explanation in p.inner_text('.design-question')
        assert p.locator('.tech-duo').count() >= 7
        for k in [a, right]:
            assert p.get_attribute('.tech-header [data-post="'+k+'"]', 'href') == 'design-'+k+'.html'
            assert p.locator('.tech-body a[href$="experiment='+k+'"]').count() == 1
        check_width(p)
        p.click('.tech-switch [data-topic=oral]')
        assert not p.is_visible('.pair-reply p')
        p.click('.pair-reply summary')
        assert explanation in p.inner_text('.pair-reply')
        assert p.locator('.tech-probe').count() == 2
        assert p.locator('.tech-body a[href^="https://leetcode.com/discuss/post/"]').count() == 2
        assert '未经雇主核实' in p.inner_text('.tech-body')
        p.locator('.tech-probe summary').first.click()
        assert p.locator('.tech-probe details[open] p').first.is_visible()
        check_width(p)
    assert project(p) == original
    p.goto(base + LAB + '?experiment=mysql')
    p.wait_for_selector('#case-run:not([disabled])')
    assert p.locator('#monitor.minimized').count() == 1
    p.focus('#case-bar a')
    p.keyboard.press('Tab')
    focused(p, '#case-run')
    p.keyboard.press('Enter')
    p.wait_for_selector('.experiment-value:has-text("基线")')
    focused(p, '#case-run')
    p.keyboard.press('Enter')
    p.wait_for_selector('.experiment-value:not(:has-text("基线"))')
    focused(p, '#case-run')
    p.goto(base + LAB + '?compare=mysql,postgres&topic=architect')
    with p.expect_popup() as popup:
        p.click('.tech-header [data-post=mysql]')
    note = popup.value
    note.wait_for_selector('.sd-article')
    assert note.url.endswith('design-mysql.html')
    note.close()
    assert project(p) == original
    p.locator('[data-topic=params].try-pair').press('Enter')
    focused(p, '.tech-switch [data-topic=params]')
    p.select_option('#trial-slot', '')
    focused(p, '#trial-slot')
    p.locator('[data-exercise]').first.press('Enter')
    p.wait_for_selector('.tech-body table')
    focused(p, '.tech-switch [data-topic=measure]')
    p.locator('[data-reset-pair]').first.press('Enter')
    focused(p, '.tech-switch [data-topic=measure]')
    check_width(p)
    finish(p)
    print('Every same-family pair, oral answers, independent links and keyboard focus passed.', flush=True)


def test_trial_links(b, base):
    p = page(b, (390, 844), 'light', True)
    original = draft(p, base)
    p.goto(base + LIBRARY)
    urls = p.locator('.sd-post-card a[href^="design-"]').evaluate_all(
        "els=>els.map(a=>a.getAttribute('href'))")
    assert len(set(urls)) == 38
    for url in urls:
        p.goto(base + url)
        p.click('.sd-article header a[href$="topic=measure"]')
        p.wait_for_selector('#tech-results table', timeout=18000)
        table = p.locator('#tech-results table').first.inner_text()
        assert p.input_value('#trial-slot')
        assert p.get_attribute('#case-bar a','href') == url
        assert '入口目标' in table and '发出 / 成功' in table, url
        assert 'NaN' not in table and 'undefined' not in table
        if 'flink' in url:
            assert '过滤 / 窗口汇总' in table and '本段发往下游' in table
            assert '2,500 / 2,500' in table
        if 'kafka' in url:
            assert '入队 / 消费确认' in table and '重试 / 耗尽' in table
        if 'mysql' in url:
            assert '点查 / 扫描 / 写入' in table
        check_width(p)
        assert project(p) == original
        p.click('#close-sheet')
        p.wait_for_selector('#case-run:not([disabled])', timeout=18000)
        complete(p)
        assert p.locator('.experiment-value').text_content()
    p.goto(base + LAB + '?compare=flink,spark&topic=architect')
    assert p.locator('.tech-body a[href$="interview=aggregate"]').count() == 1
    assert p.locator('.tech-body a[href*="experiment="]').count() == 2
    p.goto(base + LAB + '?compare=flink,spark&topic=measure&hints=off')
    p.wait_for_selector('#tech-results table', timeout=18000)
    table = p.locator('#tech-results table').first.inner_text()
    assert '入口目标' not in table and '达标' not in table and '发出 / 成功' in table
    assert project(p) == original
    finish(p)
    print('All 38 direct trial links, goals, teaching counters and independent practice passed.', flush=True)


if __name__ == '__main__':
    with local_site() as site, sync_playwright() as pw:
        chromium = pw.chromium.launch(executable_path=os.environ.get('LAB_CHROME') or which('chromium'))
        for test in (test_reading, test_choices, test_examples, test_articles, test_trial_links):
            if len(sys.argv) == 1 or test.__name__[5:] in sys.argv[1:]:
                test(chromium, site)
        chromium.close()
