"""Static playground, its methodology and the shared browser/worker bundles."""
from collections import Counter
from html import escape
import json
from pathlib import Path
import re

from ..layout import shell, pathlinks
from ..icons import icon

HERE = Path(__file__).parent
CATEGORIES = dict(E='接入与路由', A='应用计算', C='缓存', D='数据库', Q='队列与事件流',
                  F='流处理', O='文件与对象', S='检索与分析')


def read(name):
    return (HERE / name).read_text(encoding='utf-8')


def assets():
    yield 'simulation.js', '\n'.join(read(name+'.js') for name in (
        'model','traits','deployment','hardware','activities','experiments','decisions','diagnostics',
        'interviews','course','workshop','assessment','engine','note-examples',
        'triggers','architecture','receipts','architecture-review','system-monitoring','system-ledgers',
        'system-orders','system-geo','system-streams','system-files','system-media','system-social',
        'system-discovery','system-entry','system-partitions'))
    cases = json.loads(read('cases.json'))
    index = [{'title':item['title'], 'question':item['tryIt']} for item in cases]
    modules = ('icons', 'state', 'canvas', 'fields', 'monitor', 'dialogs', 'trials', 'trace','study',
               'selection', 'placement', 'calibrate', 'overview', 'views', 'hints',
               'interview', 'interview-review', 'architecture-ui','architecture-practice','events-ui','builder-ui','app')
    studio = 'const studyCases='+json.dumps(index,ensure_ascii=False)+';\n'
    from ..architecture import cards
    studio += 'const componentCards='+json.dumps(cards(),ensure_ascii=False,separators=(',',':'))+';\n'
    for key, name in [('technology','technology.json'),('sqlSamples','sql-samples.json'),
                      ('syllabus','syllabus.json'),('pairings','pairings.json'),
                      ('prompts','interview-prompts.json'),('caseReading','architecture-reading.json'),
                      ('serviceSample','service-sample.json')]:
        studio += 'const '+key+'='+json.dumps(json.loads(read(name)),ensure_ascii=False,separators=(',',':'))+';\n'
    studio += '\n'.join(read(name+'.js') for name in modules)
    yield 'studio.js', "(() => {\n'use strict';\nconst L=globalThis.DesignLab;\n"+studio+"\n})();\n"
    yield 'studio.css', '\n'.join(read(f) for f in ('studio.css','deployment.css','hints.css','interview.css','study.css','architecture.css','events.css'))
    for filename in ('research.css', 'research.js'):
        yield filename, read(filename)


def workspace():
    header, body = read('workspace.html').split('<!-- workspace -->')
    return shell('系统设计实验室', body, 'labs', scripts=('simulation', 'studio'), scope='studio-page',
                 header=header, styles=('studio',),
                 description='31 道三档面试练习与 38 种组件笔记，按 System Design Interview 两卷案例搭建多条业务流，模拟负载、故障和成本。')


def technology_notes():
    """Use the lab's own titles and source records for a script-free index."""
    facts = json.loads(read('technology.json'))
    entries = re.findall(r"^  add\('([a-z]+[0-9]*)','([a-z]+)','([^']+)'", read('model.js'), re.M)
    assert len(entries) == len(facts) == 38
    assert {key for key, _, _ in entries} == facts.keys()
    sources = set()
    sections = []
    groups = dict(zip(('source','edge','app','cache','db','broker','stream','store','search'),
                      ('流量源', *CATEGORIES.values())))
    last = None
    for key, group, title in entries:
        if last != group:
            sections.append(f'<h3>{groups[group]}</h3>')
            last = group
        record = facts[key]
        links = []
        for label, url in record['sources']:
            assert url.startswith('https://')
            sources.add(url)
            links.append(f'<li><a href="{escape(url)}" target="_blank" rel="noopener">{escape(label)} {icon("external")}</a></li>')
        sections.append(f"""<details id="tech-{key}"><summary>{escape(title)}</summary>
<p>{escape(record['choose'])}</p>
<p><b>资源依据</b>　{escape(record['resources'])}</p><ul>{''.join(links)}</ul>
<a href="design-{key}.html">深入阅读 {icon('book')}</a>　<a href="system-design-lab.html?example=shop&amp;compare={key}">比较同类技术 {icon('arrow')}</a></details>""")
    return f"""<section id="reference"><h2>{len(entries)} 种组件的选型资料</h2>
<p>展开组件可以查看适用场景、资源估算依据和原文。这里汇集了 {len(sources)} 个不同的资料链接，包含产品文档、协议标准和参考实现。实际开销还取决于版本、工作负载与硬件。点「比较同类技术」可在独立样例中试跑，不会覆盖已有草稿。</p>
{''.join(sections)}</section>"""


def research():
    cases = json.loads(read('cases.json'))
    assert len(cases) == len({item['url'] for item in cases}) == 40
    counts = Counter(tag for record in cases for tag in record['tags'])
    filters = ''.join(
        f'<button data-group="{key}" aria-pressed="false">{name} <b>{counts[key]}</b></button>'
        for key, name in CATEGORIES.items())
    rows = []
    for i, item in enumerate(cases, 1):
        assert item['url'].startswith('https://')
        tags = ' · '.join(CATEGORIES[t] for t in item['tags'])
        data = {k: escape(v) for k,v in item.items()}
        rows.append(f"""<article data-tags="{data['tags']}" id="case-{i:02}">
<div class="case-org">{i:02}　{data['org']}</div>
<h3><a href="{data['url']}" target="_blank" rel="noopener">{data['title']} {icon('external')}</a></h3>
<p>{data['lesson']}</p><p class="experiment">{data['tryIt']}</p>
<div class="case-end"><span>{tags}</span><a href="system-design-lab.html?case={i:02}">试一试 {icon('arrow')}</a></div></article>""")
    body = f"""<main id="main" class="wrap study">
{pathlinks(('index.html','笔记库'), ('system-design.html','系统设计'), ('system-design-lab.html','实验室'), ('', '研究与模型'))}
<header class="page-title"><div class="kicker">SYSTEM DESIGN</div>
<h1>40 篇架构案例与模拟方法</h1>
<p>同样是每秒 1,200 次请求，为什么有的数据库很空闲，有的很快排起长队？先数清一条请求会去哪几处、每处访问几次，再估算各自的工作量。</p>
<a class="primary" href="system-design-lab.html">{icon('play')} 打开实验室</a></header>
<nav class="chapter-tabs" aria-label="研究目录"><a href="#lessons">共同组件</a><a href="#model">计算方法</a><a href="#architecture-model">架构评审</a><a href="#event-method">事件触发</a><a href="#infrastructure">技术与部署</a><a href="#calibration">数据校准</a><a href="#reference">选型资料</a><a href="#cases">逐篇案例</a></nav>
<div class="prose">{read('method.html')}{read('architecture-method.html')}{read('events-method.html')}{read('infrastructure.html')}<section id="calibration">{read('calibration.html')}</section>{technology_notes()}</div>
<section id="cases"><h2>逐篇案例</h2>
<p>选取工程团队公开的系统、架构论文和参考实现。每篇只标出与提炼结论直接相关的组件，可有多个标签。数字表示本组文章的标注篇数，不能推算行业采用率。</p>
<p>标题链接到原文。点「试一试」加载简化设计，先观察基线，再点画布上方的按钮改变一个因素。默认配置不代表原系统。打开示例时保留原有草稿。</p>
<div class="study-filters" hidden><button data-group="" aria-pressed="true">全部 <b>40</b></button>{filters}
<input type="search" placeholder="搜索团队、技术或问题…" aria-label="搜索架构案例"></div>
<div id="case-count" role="status"></div><div class="case-grid">{''.join(rows)}</div></section></main>"""
    return shell('40 篇架构案例与模拟方法', body, scripts=('research',), styles=('research',),
                 description='从分布式系统论文与生产案例提取组件，了解教学模拟、校准和容量上限。')
