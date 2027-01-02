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
<p>一张 100 股的订单，监控却报了 145 股。跟着这笔撤单，看看锁、等待和内存序怎样影响程序读到的结果。</p>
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
<p>第一次读，可以沿着 <a href="cpp-concurrency.html#topics">{main} 篇主线文章</a> 追踪一笔撤单。想查某个知识点，按章节和专题编号找就行。</p></header>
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
<p class="lead">从第三章开始，每一章都接着上一章的订单往下讲。沿着下方的主线读，想细看某一种锁、内存序或容器时，再展开全部专题。</p>
<div class="chapter-tabs">{''.join(f'<a href="#chapter-{n}">{ch.name}</a>' for n,ch in CHAPTERS.items())}</div>
{lesson_list(articles,True)}
<a href="review.html#incident" class="highlight-link">{icon('edit')}跨章复盘 · 能从日志里找出多算的 45 股吗？{icon('arrow')}</a>"""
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
<p>试着只改一个条件，先猜结果，再看每个线程做了什么。网页按设定的步骤演示。想在自己的机器上运行，可以下载<a href="#source">配套 C++ 程序</a>。</p></header>
<nav class="chapter-tabs" aria-label="实验目录">{jumps}<a href="#source">源码下载</a></nav>
<a class="highlight-link" href="system-design-lab.html">{icon('network')} 系统设计实验室 · 拖放组件，测容量，观察故障恢复{icon('arrow')}</a>
<a class="highlight-link" href="cpp-concurrency.html#case">{icon('play')} 跨章推演 · 订单 O-1042 为什么先超时，后撤销？{icon('arrow')}</a>
{''.join(sections)}
<div id="source" class="source-list"><h2>C++ 示例源码</h2>
<p>把下面的文件名换成你下载的程序。编译 <code>ch3-slot.cpp</code> 和 <code>ch4-phases.cpp</code> 时改用 <code>-std=c++20</code>，其余用 C++17。请保留断言，程序会用它检查结果。</p>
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
<p>挑一章，试着把答案讲给同事听，再展开核对。想把四章放在一起练，可以直接<a href="#incident">从一份报警日志查起</a>。</p></header>
<div class="review-grid">{''.join(cards)}</div>
<p class="muted" id="progress-note">掌握进度仅保存在当前浏览器。勾选和阅读记录彼此独立。</p>
{Path('web/incident.html').read_text()}
</main>""",'review',description='C++ 并发编程各章自测、答案与复习进度。')
