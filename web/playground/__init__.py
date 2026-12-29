"""Static playground, its methodology and the shared browser/worker bundles."""
from collections import Counter
from html import escape
import json
from pathlib import Path

from ..layout import shell, pathlinks
from ..icons import icon

HERE = Path(__file__).parent
CATEGORIES = dict(E='接入与路由', A='应用计算', C='缓存', D='数据库', Q='队列与事件流',
                  F='流处理', O='文件与对象', S='检索与分析')


def read(name):
    return (HERE / name).read_text(encoding='utf-8')


def assets():
    yield 'simulation.js', '\n'.join(read(name+'.js') for name in ('model','activities','experiments','engine'))
    cases = json.loads(read('cases.json'))
    index = [{'title':item['title'], 'question':item['tryIt']} for item in cases]
    modules = ('icons', 'state', 'canvas', 'fields', 'monitor', 'dialogs', 'trials', 'trace', 'app')
    studio = 'const studyCases='+json.dumps(index,ensure_ascii=False)+';\n'
    studio += '\n'.join(read(name+'.js') for name in modules)
    yield 'studio.js', "(() => {\n'use strict';\nconst L=globalThis.DesignLab;\n"+studio+"\n})();\n"
    for filename in ('studio.css', 'research.css', 'research.js'):
        yield filename, read(filename)


def workspace():
    header, body = read('workspace.html').split('<!-- workspace -->')
    return shell('系统设计实验室', body, 'labs', scripts=('simulation', 'studio'), scope='studio-page',
                 header=header, styles=('studio',),
                 description='拖放组件，配置流量与故障，模拟端到端延迟、吞吐、排队和恢复。支持导入导出设计。')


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
<nav class="chapter-tabs" aria-label="研究目录"><a href="#lessons">共同组件</a><a href="#model">计算方法</a><a href="#calibration">数据校准</a><a href="#cases">逐篇案例</a></nav>
<div class="prose">{read('method.html')}<section id="calibration">{read('calibration.html')}</section></div>
<section id="cases"><h2>逐篇案例</h2>
<p>选取工程团队公开的系统、架构论文和参考实现。每篇只标出与提炼结论直接相关的组件，可有多个标签。数字表示本组文章的标注篇数，不能推算行业采用率。</p>
<p>标题链接到原文。点「试一试」加载简化设计，先观察基线，再点画布上方的按钮改变一个因素。默认配置不代表原系统。打开示例时保留原有草稿。</p>
<div class="study-filters" hidden><button data-group="" aria-pressed="true">全部 <b>40</b></button>{filters}
<input type="search" placeholder="搜索团队、技术或问题…" aria-label="搜索架构案例"></div>
<div id="case-count" role="status"></div><div class="case-grid">{''.join(rows)}</div></section></main>"""
    return shell('40 篇架构案例与模拟方法', body, scripts=('research',), styles=('research',),
                 description='从分布式系统论文与生产案例提取组件，了解教学模拟、校准和容量上限。')
