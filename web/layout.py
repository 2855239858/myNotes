"""Static navigation, chapter directories and site-wide controls."""
from html import escape
from .icons import LOGO, icon
from .library import CHAPTERS, GUIDES, LABS, topic


def current(href, active):
    return ' aria-current="page"' if href == active else ''


def topbar(active):
    nav = [('index', '笔记库'), ('labs', '实验室'), ('review', '章节自测')]
    links = ''.join(f'<a href="{k}.html"{current(k, active)}>{label}</a>' for k, label in nav)
    return f"""<a class="skip" href="#main">跳到正文</a>
<header class="mast"><div class="wrap top">
  <a class="brand" href="index.html">{LOGO}myNotes</a>
  <nav aria-label="主导航">{links}</nav>
  <div class="actions"><button class="search-open" aria-label="搜索笔记" aria-keyshortcuts="/" hidden>{icon('search')}<span>搜索笔记</span><kbd>/</kbd></button>
  <div class="theme-picker" role="group" aria-label="阅读主题"></div></div>
</div></header>"""


def shell(title, body, active='index', scripts=(), description='云川的工程笔记', scope='',
          *, header=None, styles=()):
    extra = ''.join(f'<script defer src="@{s}.js@"></script>' for s in scripts)
    css = ''.join(f'<link rel="stylesheet" href="@{s}.css@">' for s in styles)
    return f"""<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>{escape(title)} · myNotes</title>
<meta name="description" content="{escape(description)}">
<link rel="icon" type="image/svg+xml" href="@book.svg@">
<script src="@theme.js@"></script>
<link rel="stylesheet" href="@site.css@">{css}
<script defer src="@site.js@" data-search="@search.js@"></script>{extra}
</head><body class="{scope}" id="top">
{topbar(active) if header is None else header}
{body}
<footer class="site-foot"><div class="wrap">
<a href="index.html">myNotes</a><a href="https://github.com/2855239858/myNotes">GitHub {icon('external')}</a>
<a href="#top">回到顶部 {icon('up')}</a></div></footer>
<dialog id="search-dialog" aria-label="搜索笔记">
<div class="search-bar">{icon('search')}<input id="search-box" type="search" placeholder="搜索标题、正文或 C++ 术语" aria-label="搜索内容" autocomplete="off" spellcheck="false"><button aria-label="关闭搜索">{icon('close')}</button></div>
<div id="search-count" role="status"></div><div id="results"></div>
</dialog></body></html>"""


def pathlinks(*items):
    return '<nav class="crumbs" aria-label="位置">' + icon('next').join(
        f'<a href="{url}">{escape(label)}</a>' if url else f'<span>{escape(label)}</span>'
        for url, label in items) + '</nav>'


def categories(active):
    def link(slug, title, pic, sub=False):
        mark = '<span class="branch"></span>' if sub else icon(pic)
        return f'<a class="{"nested" if sub else "category"}" href="{slug}.html"{current(slug, active)}>{mark}{title}</a>'
    parts = [link('index','全部笔记','home')]
    for slug, guide in GUIDES.items():
        parts.append(link(slug,guide.title,guide.icon))
        for child, title in guide.children:
            parts.append(link(child,title,'',True))
    return f"""<aside class="category-rail">
<div class="rail-label">主题分类</div>
<nav class="category-list" aria-label="主题分类">{''.join(parts)}</nav>
<div class="quick">
<div class="rail-label">快速查阅</div>
<a href="09.html">{icon('list')}锁与互斥量</a>
<a href="ch5-06.html">{icon('atom')}内存序速查</a>
<a href="labs.html#source">{icon('code')}C++ 示例源码</a>
</div>
<div class="recent" hidden><div class="rail-label">上次读到</div><a data-resume></a></div>
</aside>"""


def library_layout(active, body):
    return f'<div class="wrap library">{categories(active)}<main id="main">{body}</main></div>'


def overview_name(n):
    return f'chapter{n}.html'


def catalog(n, contents, *, compact=False, selected=0, prefix='group', main_route=False, expanded=False):
    """One set of titles for the library, the chapter rail and the chapter page."""
    ch = CHAPTERS[n]
    rows = []
    for i, item in contents.items():
        if i in ch.groups:
            rows.append(f'<div id="{prefix}-{i:02}" class="topic-label">{ch.groups[i]}</div>')
        tag = ''
        if i in ch.path:
            tag += '<span class="route-badge">主线</span>'
        if any(num==n and page==i for num,page,_,_,_ in LABS):
            tag += f'<span class="lab-badge" title="互动实验">{icon("labs")}<span>实验</span></span>'
        rows.append(f'<a class="topic" href="{topic(n,i)}"{current(i, selected)}>'
                    f'<span class="ordinal">{i:02}</span><span>{escape(item.title)}</span>{tag}</a>')
    caption = f'{ch.name} · {len(contents)} 篇专题目录'
    if compact:
        caption = f'{len(contents)} 篇专题'
    extra = '<span class="less">收起</span>' if main_route else ''
    opened = ' open' if expanded else ''
    return (f'<details class="catalog" id="catalog-{n}"{opened}><summary aria-label="{ch.name} · {len(contents)} 篇专题目录">'
            f'<span>{caption}</span>{extra}{icon("chevron")}</summary>'
            f'<div class="topics">{"".join(rows)}</div></details>')


def lesson_list(articles, detailed=False):
    parts = []
    for n, ch in CHAPTERS.items():
        if detailed:
            parts.append(f'<div class="course" id="chapter-{n}">'
                         f'<a class="course-heading" href="chapter{n}.html"><span class="ordinal">{ch.name}</span>'
                         f'<h2>{ch.title}</h2>{icon("arrow")}</a><p>{ch.takeaway}</p>'
                         f'{route(n, articles[n])}{catalog(n, articles[n],prefix=f"ch{n}")}</div>')
        else:
            parts.append(f'<div class="lesson" id="chapter-{n}">'
                         f'<a class="lesson-link" href="chapter{n}.html">'
                         f'<span class="number">0{n}</span><div><h3>{ch.title}</h3><p>{ch.question}</p></div></a>'
                         f'{catalog(n, articles[n],compact=True,prefix=f"ch{n}")}</div>')
    return ''.join(parts)


def route(n, contents):
    links = ''.join(f'<li><a href="{topic(n,i)}"><span>{task}</span><small>专题 {i:02} · {escape(contents[i].title)}</small></a></li>'
                    for i, task in CHAPTERS[n].path.items())
    return f'<ol class="route">{links}</ol>'


def rail(n, contents, i):
    ch = CHAPTERS[n]
    def row(link, text, index):
        return f'<a href="{link}"{current(index,i)}>{text}</a>'
    parts = [row(overview_name(n), '章节导读', 0)]
    for j in ch.path:
        parts.append(row(topic(n,j), f'<span class="ordinal">{j:02}</span>{escape(contents[j].title)}', j))
    if i and i in contents and i not in ch.path:
        parts.append(f'<span class="rail-label">正在查阅</span>'+row(topic(n,i), escape(contents[i].title), i))
    part = (f'<a href="chapter{n}.html#catalog-{n}">{icon("list")}全部 {len(contents)} 篇专题</a>'
            if i else f'<a href="#catalog-{n}">{icon("list")}全部 {len(contents)} 篇专题</a>')
    return f"""<details class="chapter-rail" open>
<summary>{ch.name} · 阅读主线 {icon('chevron')}</summary>
<nav aria-label="章节主线">{''.join(parts)}</nav>
<nav aria-label="本章资料" class="rail-end">{part}
<a href="cpp-concurrency.html#case">{icon('play')}订单推演</a>
<a href="labs.html#labs-{n}">{icon('labs')}本章实验</a>
<a href="chapter{n}-review.html">{icon('edit')}30 题自测</a></nav></details>"""


def turn_pages(n, i, articles):
    ch = CHAPTERS[n]
    seq = list(ch.path) if i == 0 or i in ch.path else list(articles[n])
    previous = (f'chapter{n}.html', '章节导读')
    if i == 0:
        previous = ('cpp-concurrency.html', '并发编程目录')
    elif i in seq and seq.index(i) > 0:
        j = seq[seq.index(i)-1]
        previous = (topic(n,j), articles[n][j].title)
    if i == 0 or (i in seq and seq.index(i) < len(seq)-1):
        j = seq[0] if i == 0 else seq[seq.index(i)+1]
        label = '开始主线' if i==0 else '下一篇主线' if i in ch.path else '下一篇专题'
        url, title = topic(n,j), articles[n][j].title
    elif n+1 in CHAPTERS and i in ch.path:
        label, url, title = '下一章', overview_name(n+1), CHAPTERS[n+1].title
    else:
        label, url, title = '检查理解', f'chapter{n}-review.html', f'{ch.name} · 30 题自测'
    back, name = previous
    return (f'<nav class="page-turns" aria-label="继续阅读">'
            f'<a href="{back}"><small>{icon("back")} 回看</small>{escape(name)}</a>'
            f'<a href="{url}"><small>{label} {icon("arrow")}</small>{escape(title)}</a></nav>')
