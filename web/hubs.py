"""Library and cross-topic reading guides."""
from html import escape
from pathlib import Path
from .icons import icon
from .library import CHAPTERS, GUIDES, LABS, SOURCES, topic
from .layout import catalog, lesson_list, library_layout, pathlinks, shell


def landing(articles):
    cover = Path('web/cover.svg').read_text()
    intro = f"""<div class="cover">
<div class="cover-body"><div class="kicker"><span class="cover-rule"></span> C++ CONCURRENCY IN ACTION <span>第二版</span></div>
<h1>C++ 并发编程</h1>
<p>跟着一笔撤单从接入走到回报，读懂共享状态、线程同步、内存序与并发容器。</p>
<div class="cover-actions"><a class="primary" href="chapter3.html">开始阅读 {icon('arrow')}</a>
<a class="play-link" href="cpp-concurrency.html#case">{icon('play')} 订单推演</a></div></div>
{cover}</div>"""
    overview = f"""<div class="section-top"><h2>章节导读</h2>
<a href="topics.html">全部 {sum(map(len, articles.values()))} 篇专题 {icon('arrow')}</a></div>
<div class="lessons">{lesson_list(articles)}</div>"""
    experiment = f'<a class="highlight-link" href="system-design-lab.html">{icon("network")} 系统设计实验室 · 组合组件，模拟流量与故障{icon("arrow")}</a>'
    return shell('工程笔记', library_layout('index', intro + experiment + overview),
                 description='按主题整理的工程笔记。从一笔撤单读懂 C++ 并发编程，配套代码实验和章节自测。')


def guide_page(slug):
    g = GUIDES[slug]
    rows = ''.join(f'<a href="{url}" class="guide-link"><span class="ordinal">{i:02}</span>'
                   f'<div><h3>{title}</h3><p>{details}</p></div>{icon("arrow")}</a>'
                   for i,(url,title,details) in enumerate(g.readings,1))
    body = f"""{pathlinks(('index.html', '笔记库'), ('',g.title))}
<header class="page-title"><span class="kicker">{g.label}</span><h1>{g.title}</h1>
<p>{g.intro}</p></header><h2>{g.section}</h2><div class="reading-list">{rows}</div>"""
    return shell(g.title, library_layout(slug,body),description=g.intro)


def directory(articles):
    headings = ''.join(f'<a href="#catalog-{n}">{ch.name}</a>' for n,ch in CHAPTERS.items())
    topics = ''.join(catalog(n, contents, prefix=f'ch{n}',expanded=True) for n,contents in articles.items())
    count = sum(map(len, articles.values()))
    main = sum(len(ch.path) for ch in CHAPTERS.values())
    body = f"""{pathlinks(('index.html','笔记库'), ('cpp.html','C++'), ('cpp-concurrency.html','并发编程'), ('','专题目录'))}
<header class="page-title"><h1>全部 {count} 篇专题</h1>
<p>按章节和原编号查阅。第一次读，可以跟着 <a href="cpp-concurrency.html#topics">{main} 篇主线文章</a> 逐步解决订单上的四个问题。</p></header>
<nav class="chapter-tabs" aria-label="章节定位">{headings}<a href="supplement.html">工程补充</a></nav>
<div class="directory">{topics}</div>"""
    return shell('C++ 并发编程专题目录',library_layout('cpp-concurrency',body),
                 description='按知识点查找并发编程笔记，含主线文章、实验和工程扩展。')


def series(articles):
    case = Path('web/order.html').read_text()
    body = f"""{pathlinks(('index.html','笔记库'), ('cpp.html','C++'), ('','并发编程'))}
<header class="page-title"><h1>C++ 并发编程</h1>
<p>《C++ Concurrency in Action》第二版 · 第三至六章</p></header>
{case}
<div id="topics" class="section-top"><h2>按主线阅读</h2><a href="topics.html">全部专题 {icon('arrow')}</a></div>
<p class="lead">每章从一个工程问题开始。先读导读和主线文章，遇到具体问题再展开完整目录。编号与原笔记保持一致。</p>
<div class="chapter-tabs">{''.join(f'<a href="#chapter-{n}">{ch.name}</a>' for n,ch in CHAPTERS.items())}</div>
{lesson_list(articles,True)}
<a href="review.html#incident" class="highlight-link">{icon('edit')}跨章复盘 · 用一份报警日志检验四章知识{icon('arrow')}</a>"""
    return shell('C++ 并发编程',library_layout('cpp-concurrency',body),scripts=('order',),
                 description='一笔订单串起 C++ 并发编程第三至六章。按事件推演，或按章查阅专题。')


def labs():
    sections, code = [], []
    for n,ch in CHAPTERS.items():
        rows = ''.join(f'<a class="lab-link" href="{topic(n,i)}#{fragment}">'
                       f'{icon("play")}<div><h3>{title}</h3><p>{task}</p></div>{icon("arrow")}</a>'
                       for num,i,fragment,title,task in LABS if num == n)
        sections.append(f'<div id="labs-{n}" class="lab-group"><h2><span>{ch.name}</span> {ch.title}</h2>{rows}</div>')
        links = ''.join(f'<a class="source-link" href="{name}.cpp" download>'
                        f'<span>{desc}</span><code>{name}.cpp</code>{icon("download")}</a>'
                        for name,desc in SOURCES[n])
        code.append(f'<div class="source-group"><h3>{ch.name}</h3>{links}</div>')
    jumps = ''.join(f'<a href="#labs-{n}">{ch.name}</a>' for n,ch in CHAPTERS.items())
    body = f"""<main id="main" class="wrap hub">
<header class="page-title"><div class="kicker">C++ 并发编程</div><h1>实验室</h1>
<p>先预测结果，再改变一次线程交错。网页实验是教学模型，页面下方提供可编译的 C++ 源码。</p></header>
<nav class="chapter-tabs" aria-label="实验目录">{jumps}<a href="#source">源码下载</a></nav>
<a class="highlight-link" href="system-design-lab.html">{icon('network')} 系统设计实验室 · 拖放组件，测容量，观察故障恢复{icon('arrow')}</a>
<a class="highlight-link" href="cpp-concurrency.html#case">{icon('play')} 跨章推演 · 订单 O-1042 为什么先超时，后撤销？{icon('arrow')}</a>
{''.join(sections)}
<div id="source" class="source-list"><h2>C++ 示例源码</h2>
<p>下载后将示例中的文件名换成所选程序。阶段同步示例 <code>ch4-phases.cpp</code> 需要 C++20，其余使用 C++17。请保留断言。</p>
<pre><code>g++ -std=c++17 -O2 -pthread order-demo.cpp -o demo
./demo</code></pre>
{''.join(code)}</div></main>"""
    return shell('实验室',body,'labs',description='推演线程交错、调整实验参数，下载 C++17 和 C++20 源码。')


def reviews():
    cards = []
    for n,ch in CHAPTERS.items():
        cards.append(f"""<div class="review-tile" data-review="{n}">
<div class="tile-head"><span class="kicker">{ch.name}</span><span data-score>30 题</span></div>
<h2>{ch.title}</h2><p>{ch.question}</p><progress max="30" value="0" aria-label="{ch.name}已掌握题数"></progress>
<div class="tile-links"><a href="chapter{n}.html">回顾本章</a><a href="chapter{n}-review.html">进入自测 {icon('arrow')}</a></div></div>""")
    return shell('章节自测',f"""<main id="main" class="wrap hub">
<header class="page-title"><div class="kicker">C++ 并发编程</div><h1>章节自测</h1>
<p>独立说出原理和工程例子后，再展开答案核对。可按章模拟面试，也可以直接<a href="#incident">从一份报警日志复盘四章</a>。</p></header>
<div class="review-grid">{''.join(cards)}</div>
<p class="muted" id="progress-note">掌握进度仅保存在当前浏览器。勾选和阅读记录彼此独立。</p>
{Path('web/incident.html').read_text()}
</main>""",'review',description='C++ 并发编程各章自测、答案与复习进度。')
