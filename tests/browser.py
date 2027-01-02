"""Run at the repository root with Playwright for Python and Chromium."""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
import sys
from threading import Thread

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from web.library import CHAPTERS, LABS, load_articles, topic


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        if self.path.partition('?')[0] not in ('/legacy.html', '/style.css'):
            return super().do_GET()
        # Warm the browser's actual HTTP cache using the old unversioned URL.
        css = self.path == '/style.css'
        data = (b'body{background:#faf9f5;color:#203143}' if css else
                b'<link rel="icon" href="data:,"><link rel="stylesheet" href="style.css"><body>previous version</body>')
        self.send_response(200)
        self.send_header('Content-Type', 'text/css' if css else 'text/html')
        self.send_header('Cache-Control', 'public, max-age=600')
        self.send_header('Content-Length', str(len(data)))
        self.end_headers()
        self.wfile.write(data)


@contextmanager
def local_site():
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory='docs'))
    thread = Thread(target=server.serve_forever, daemon=True)
    thread.start()
    try:
        yield f'http://127.0.0.1:{server.server_port}/'
    finally:
        server.shutdown()
        server.server_close()
        thread.join()


def appearance(p, theme, preference):
    p.wait_for_function('m=>document.documentElement.dataset.theme===m', arg=theme)
    assert p.locator('[data-scheme][aria-pressed=true]').get_attribute('data-scheme') == preference
    mismatch = p.evaluate("""dark => {
        const style = e => getComputedStyle(e);
        const rgb = c => c.match(/[0-9.]+/g).map(Number);
        const wasDark = c => rgb(c).slice(0,3).every(v=>v<100);
        if (wasDark(style(document.body).backgroundColor)!==dark) return 'body';
        if (style(document.documentElement).backgroundColor!==style(document.body).backgroundColor) return 'html';
        for (const el of document.querySelectorAll('main, h1, .prose, .prose p, .scroll, td, th, .answer, .topic, .cover, .lab4, #lab, .quiz, .reader-head')) {
            const s=style(el);
            if (s.backgroundColor!=='rgba(0, 0, 0, 0)' && wasDark(s.backgroundColor)!==dark) return el.outerHTML.slice(0,90);
            const text=rgb(s.color);
            if ((Math.max(...text.slice(0,3))>155)!==dark) return s.color+el.outerHTML.slice(0,70);
        }
        if (document.documentElement.scrollWidth>innerWidth) return 'overflow';
        for (const el of document.querySelectorAll('.chapter-rail .ordinal')) {
            if (el.offsetHeight>parseFloat(style(el).lineHeight)*1.4) return 'wrapped number';
        }
        return '';
    }""", theme=='dark')
    assert not mismatch, (p.url, theme, p.viewport_size, mismatch)


def check_theme(browser, base):
    ctx = browser.new_context(color_scheme='light')
    p = ctx.new_page()
    p.goto(base+'legacy.html')
    p.goto(base+'legacy.html?warm')
    p.goto(base+'legacy.html')
    assert p.evaluate("performance.getEntriesByType('resource').find(x=>x.name.endsWith('/style.css')).transferSize") == 0
    p.evaluate("""()=>{
        localStorage.setItem('yunchuan.notes.theme','dark');
        localStorage.setItem('yunchuan.cxx.ch3.v1',JSON.stringify([true,false,true]));
    }""")
    p.goto(base)
    appearance(p,'dark','dark')
    assert not p.evaluate("performance.getEntriesByType('resource').some(x=>x.name.endsWith('/style.css'))")
    p.click('.cover a.primary')
    appearance(p,'dark','dark')
    p.reload()
    appearance(p,'dark','dark')
    q = ctx.new_page()
    q.goto(base+'chapter3-review.html')
    q.locator('.quiz summary').first.click()
    assert q.locator('#question-01 input').is_checked() and q.locator('#question-03 input').is_checked()
    appearance(q,'dark','dark')
    p.click('[data-scheme=light]')
    appearance(q,'light','light')
    q.click('[data-scheme=system]')
    p.emulate_media(color_scheme='dark')
    appearance(p,'dark','system')
    p.emulate_media(color_scheme='light')
    appearance(p,'light','system')
    ctx.close()

    p = browser.new_page(color_scheme='light')
    p.add_init_script("""Object.defineProperty(window, 'localStorage', {get(){throw new Error('denied')}})""")
    p.goto(base+'chapter4-review.html')
    p.click('[data-scheme=dark]')
    p.locator('.quiz input').first.click()
    assert '1 / 30' in p.inner_text('#score') and '不可用' in p.inner_text('#save')
    appearance(p,'dark','dark')
    p.close()


def navigate(p, base):
    p.goto(base)
    p.click('#catalog-3 summary')
    assert p.locator('#catalog-3 .topic:visible').count() == len(load_articles()[3])
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
    p.click('.section-top a')
    assert p.locator('.directory .topic:visible').count() == sum(map(len, load_articles().values()))
    p.goto(base+'chapter3.html#group-15')
    assert p.is_visible('#group-15') and p.is_visible('#catalog-3[open]')
    p.goto(base+'index.html#group-05')
    p.wait_for_selector('#catalog-5[open] summary')
    p.goto(base)
    p.click('.cover .primary')
    for n, ch in CHAPTERS.items():
        assert p.url.endswith(f'chapter{n}.html'), p.url
        for i in ch.path:
            p.click('.page-turns a:last-child')
            assert p.url.endswith(topic(n,i)), (n,i,p.url)
        p.click('.page-turns a:last-child')
    assert p.url.endswith('chapter6-review.html')
    p.goto(base)
    assert p.locator('[data-resume]').get_attribute('href')=='ch6-09.html'
    p.keyboard.press('/')
    p.wait_for_selector('#results a')
    for term, expected in [('false sharing','11.html'), ('std::unique_lock','02.html'),
                           ('CAS','ch5-03.html'), ('Cassandra','design-cassandra.html'),
                           ('内存屏障','ch5-08.html'), ('竞争条件','01.html'),
                           ('std::memory_order_seq_cst','ch5-06.html'), ('memory_order_consume','ch5-06.html'),
                           ('atomic<T*>','ch5-04.html'), ('章节自测','review.html'),
                           ('hierarchical_mutex','23.html#hierarchy'), ('局部互斥量','24.html#local-mutex'),
                           ('局部 mutex','24.html#local-mutex'), ('互斥量寿命','24.html#local-mutex'), ('mutex','09.html'),
                           ('std::binary_semaphore','24.html#one-slot'), ('漏通知的窗口','ch6-05.html#wake')]:
        p.fill('#search-box',term)
        assert p.locator('#results a').first.get_attribute('href')==expected, term
    p.keyboard.press('Enter')
    p.wait_for_selector('#wake .modes')
    p.keyboard.press('Control+k')
    p.wait_for_selector('#search-dialog[open]')
    p.keyboard.press('Escape')
    p.wait_for_selector('#search-dialog[open]', state='hidden')
    if p.viewport_size['width'] <= 390:
        p.goto(base+'02.html')
        names = p.locator('table').first.locator('td:nth-child(2) code')
        assert 'unique_lock' in names.all_text_contents()
        assert names.evaluate_all("els => els.every(el => el.getClientRects().length === 1)")
    if p.viewport_size['width']>=1200:
        p.goto(base+'ch5-05.html')
        p.locator('.outline a').last.click()
        p.wait_for_selector('.outline a:last-child[aria-current=location]')
        p.locator('.code-bar button').first.click()
        p.wait_for_function("()=>document.querySelector('.code-bar button').textContent!=='复制代码'")


def review(p, base):
    for n in CHAPTERS:
        p.goto(base+f'chapter{n}-review.html')
        p.locator('.quiz summary').first.click()
        assert p.locator('.answer:visible').count() == 1
        p.locator('.quiz input').first.click()
        p.reload()
        assert p.locator('.quiz input').first.is_checked()
        p.click('#filter')
        p.click('#expand')
        assert p.locator('.answer:visible').count() == 29
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.click('#interview')
        seen = set()
        for _ in range(30):
            seen.add(p.locator('.quiz article:visible').get_attribute('id'))
            p.locator('#next').evaluate('e=>e.click()')
        assert len(seen) == 30
        p.goto(base+'review.html')
        assert p.locator(f'[data-review="{n}"] progress').get_attribute('value')=='1'
    p.click('a[href="#incident"]')
    assert p.locator('#incident .logbook li').count()==7
    for toggle in p.locator('#incident summary').all():
        toggle.click()
    assert p.locator('#incident details[open]').count()==4
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")


def experiments(p, base):
    p.goto(base+'cpp-concurrency.html#case')
    for i, (quantities, status, caller) in enumerate((
        ([40,60,0],'部分成交','未发起'), ([40,60,0],'待撤','等待中'),
        ([55,45,0],'待撤','等待中'), ([55,45,0],'待撤','已超时'), ([55,0,45],'已撤销','已超时'))):
        assert [int(s) for s in p.locator('.balance-text b').all_text_contents()]==quantities
        assert p.locator('.observations strong').all_text_contents()==[status,caller]
        assert p.locator(f'[data-step="{i}"]').get_attribute('aria-pressed')=='true'
        p.click('#event-next')
    assert p.is_disabled('#event-back')
    # A reader on a phone must be able to discover the last two columns.
    p.click('.event-notes summary')
    ledger = p.locator('.event-notes .scroll')
    if p.viewport_size['width'] <= 390:
        p.wait_for_selector('.event-notes .sd-table-tip')
        assert '5 列' in ledger.get_attribute('aria-label')
        assert ledger.get_attribute('role') == 'region'
        ledger.press('ArrowRight')
        p.wait_for_function("() => document.querySelector('.event-notes .scroll').scrollLeft > 0")
    else:
        assert not p.locator('.event-notes .sd-table-tip').count()
        assert ledger.get_attribute('tabindex') is None
    for n, article, target, *_ in LABS:
        p.goto(base+topic(n,article)+'#'+target)
        p.wait_for_selector(f'#{target}')
        assert p.locator('main button').count() and p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        if n==3 and article==0:
            for _ in range(5):
                p.click('#forward')
            assert '任务 10 丢失' in p.inner_text('#action')
            p.click('#switch')
            p.click('#forward')
            p.click('#forward')
            assert 'B → 10' in p.inner_text('#taken')
        elif n==3 and article==10:
            for name in ('读 0','读 1','写 0'):
                p.get_by_role('button', name=name, exact=True).click()
            assert '失效' in p.inner_text('#status')
        elif n==3 and article==11:
            for _ in range(3):
                p.get_by_text('写一次',exact=True).click()
            assert '2 次' in p.inner_text('.pair')
        elif n==3 and article==16:
            assert '32.50' in p.inner_text('#stats')
            p.fill('#s','100')
            assert '100.00' in p.inner_text('#stats')
        elif target=='waitlab':
            for k,steps in enumerate((4,2,3)):
                p.click(f'[data-mode="{k}"]')
                for _ in range(steps):
                    p.click('#next')
                assert p.is_disabled('#next')
                p.click('#again')
        elif target=='budgetlab':
            assert '175 ms' in p.inner_text('#chart')
            p.fill('#count','0')
            assert '额外等待 0 ms' in p.inner_text('#chart')
        elif target=='publish':
            assert '保证读到' in p.inner_text('.model')
            p.locator('.modes button').first.click()
            assert '未定义' in p.inner_text('.model')
            p.locator('.modes button').last.click()
            assert '0 或 42' in p.inner_text('.model')
        elif target=='buffer':
            for i in range(3):
                p.locator('.modes button').nth(i).click()
                assert p.locator('.blocked').count()==int(i==2)
        elif target in ('wake','snapshot'):
            ends = ['一直等','摘下'] if target=='wake' else ['合计 200','合计 0','合计 100']
            for k,end in enumerate(ends):
                p.locator('.modes button').nth(k).click()
                for _ in range(6):
                    if p.is_disabled('#next'):
                        break
                    p.click('#next')
                assert end in p.inner_text('.model')
                p.click('#again')
                assert p.is_disabled('#prev')


def check(browser, base):
    files = sorted(f.name for f in Path('docs').glob('*.html'))
    for width,theme in ((320,'light'),(390,'dark'),(1024,'light'),(1366,'dark')):
        p = browser.new_page(color_scheme=theme,viewport={'width':width,'height':840})
        errors=[]
        p.set_default_timeout(5000)
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('response',lambda r:errors.append(r.url) if r.status>=400 else None)
        for file in files:
            p.goto(base+file)
            appearance(p,theme,'system')
        if width in (390,1366):
            navigate(p,base)
            review(p,base)
            experiments(p,base)
        assert not errors, errors
        p.close()
        print(width, theme, len(files), 'pages passed', flush=True)


if __name__=='__main__':
    with local_site() as base, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=which('chromium'))
        check_theme(browser,base)
        print('Legacy CSS cache, theme sync, saved answers and storage denial passed.',flush=True)
        check(browser,base)
        browser.close()
