"""Render existing Markdown once. Links point to the original, stable page URLs."""
from html import escape, unescape
from pathlib import Path
import posixpath
import re
import subprocess

from .library import Article, CHAPTERS, folder, topic
from .layout import catalog, pathlinks, rail, route, shell, turn_pages
from .icons import icon

H2 = re.compile(r'<h2 id="([^"]+)">(.+?)</h2>', re.S)
ANCHORS = ('sharing', 'api', 'deadlock', 'scope', 'alternatives', 'practice', 'check')


def clean_text(raw):
    raw = re.sub(r'<(script|style|noscript)\b.*?</\1>', ' ', raw, flags=re.S)
    raw = re.sub(r'</(?:p|li|h[1-6]|tr|td|th|div|pre)>', ' ', raw)
    return ' '.join(unescape(re.sub(r'<[^>]+>', '', raw)).split())


def overview(n):
    p = Path('chapter3.md') if n == 3 else folder(n) / 'README.md'
    head, text = p.read_text().split('\n',1)
    if n != 3:
        _, text = text.split('\n',1)
    text = re.sub('<!-- (?:reading-list|topics) -->.*?<!-- end-(?:list|topics) -->', '', text, flags=re.S)
    return Article(head[2:], '', text.strip(), p)


def local_link(url, source):
    if url.startswith('https://notes.yunchuan.dev/'):
        return url[len('https://notes.yunchuan.dev/'):] or 'index.html'
    part, separator, fragment = url.partition('#')
    if not part or not part.endswith(('.md','.cpp','review.txt')):
        return url
    if '://' in part:
        return url
    path = posixpath.normpath((source.parent / part).as_posix())
    if path == 'supplement.md':
        dest = 'supplement.html'
    elif path == 'README.md':
        dest = 'index.html'
    elif path == 'chapter3.md':
        dest = 'chapter3.html'
    elif path.startswith('docs/'):
        dest = Path(path).name
    else:
        match = re.fullmatch(r'(notes|chapter(\d+))/(README\.md|review\.txt|(\d+)\.md)', path)
        if not match:
            raise ValueError(f'Unmapped link in {source}: {url}')
        n = int(match[2] or 3)
        if match[4]:
            dest = topic(n, int(match[4]))
        else:
            dest = 'chapter' + str(n) + ('-review' if match[3]=='review.txt' else '') + '.html'
    return dest + separator + fragment


def render(article,n,i, *, markdown_format="gfm"):
    raw = subprocess.run(['pandoc', '-f', markdown_format, '-t', 'html5', '--wrap=none'],
                         input=article.body, text=True, capture_output=True, check=True).stdout
    raw = re.sub(r'href="([^"]*)"',lambda m: 'href="'+local_link(m[1],article.source)+'"',raw)
    raw = re.sub(r'href="([\w.-]+\.cpp)"',r'href="\1" download',raw)
    raw = re.sub('<table.*?>','<div class="scroll"><table>',raw).replace('</table>','</table></div>')
    raw = re.sub('<colgroup>.*?</colgroup>','',raw,flags=re.S)
    # Pandoc renders the Markdown's named bookmarks as empty paragraphs.
    # Give each fragment a real line box while keeping auto-generated h2 ids.
    raw = re.sub(r'<p><a id="([\w-]+)"></a></p>\s*(<h2 [^>]*>)(.*?)</h2>',
                 r'\2<span id="\1">\3</span></h2>',raw)
    if n==3 and i==0:
        assert len(H2.findall(raw))==len(ANCHORS)
        ids=iter(ANCHORS)
        raw = H2.sub(lambda m:f'<h2 id="{next(ids)}">{m[2]}</h2>',raw)
    scripts = []
    if '<!-- lab -->' in raw:
        raw = raw.replace('<!-- lab -->', f'<div id="lab" data-page="{i}"><noscript>启用 JavaScript 进行交互实验，或继续阅读下方推导。</noscript></div>')
        scripts.append('labs')
    if '<!-- stack-lab -->' in raw:
        raw = raw.replace('<!-- stack-lab -->',Path('stack-lab.html').read_text())
    for kind in re.findall(r'<!-- demo-(\w+) -->',raw):
        if kind in ('wait', 'budget'):
            demo = Path(f'chapter4/{kind}.html').read_text()
            scripts.append('ch4')
        else:
            demo = (f'<div class="lab4 lab56" id="{kind}" data-experiment="{kind}">'
                    '<noscript>启用 JavaScript 进行推演，或继续阅读下文。</noscript></div>')
            scripts.append('ch56')
        raw=raw.replace(f'<!-- demo-{kind} -->', demo)
    return raw, scripts


def toc(headings):
    if not headings:
        return ''
    items = ''.join(f'<a href="#{id_}">{escape(clean_text(title))}</a>' for id_,title in headings)
    return (f'<details open class="outline"><summary>本页目录 {icon("chevron")}</summary>'
            f'<nav aria-label="本页目录">{items}</nav></details>')


def article_page(n,i,article,articles):
    ch=CHAPTERS[n]
    is_overview = i == 0
    is_extra = i == -1
    contents = articles[n]
    body, scripts = render(article,n,i)
    heads = H2.findall(body)
    # Index rendered prose and code, before appending navigation, so that
    # comparisons like "i < n" and template types survive the HTML stripper.
    search_text = clean_text(body)
    url = f'chapter{n}.html'
    crumbs = [('index.html','笔记库'),('cpp.html','C++'),('cpp-concurrency.html','并发编程'),
              ('' if is_overview else url,ch.name)]
    title = ch.title if is_overview else article.title
    desc = ch.question if is_overview else article.subtitle
    if is_extra:
        eyebrow='第三章 · 工程补充'
        turn=f'<nav class="page-turns"><a href="chapter3.html">← 第三章导读</a><a href="chapter4.html">第四章 · 等待与超时 →</a></nav>'
    elif is_overview:
        eyebrow=f'{ch.name}　/　导读'
    else:
        start=max(j for j in ch.groups if j<=i)
        kind=f'主线 {list(ch.path).index(i)+1}/{len(ch.path)}' if i in ch.path else '拓展'
        eyebrow=(f'{ch.name} / {kind} · 专题 {i:02} · '
                  f'<a href="{url}#group-{start:02}">{ch.groups[start]}</a>')
    if not is_extra:
        turn=turn_pages(n,i,articles)

    if is_overview:
        heads.extend([('path','主线阅读'),(f'catalog-{n}','全部专题')])
        body+=f"""<div id="path" class="end-route"><h2>沿主线继续读</h2>
<p>{ch.takeaway}</p>{route(n,contents)}</div>
{catalog(n,contents,main_route=True)}
<div class="chapter-exits">
<a href="labs.html#labs-{n}">{icon('labs')}做本章实验</a>
<a href="chapter{n}-review.html">{icon('edit')}30 题自测</a>
{'<a href="supplement.html">工程案例</a>' if n == 3 else ''}
{'<a href="chapter'+str(n+1)+'.html">下一章 · '+CHAPTERS[n+1].title+' →</a>' if n+1 in CHAPTERS else ''}
</div>"""
    elif not is_extra:
        # Keep the old by-number navigation available independently of the guided path.
        before = f'<a href="{topic(n,i-1)}">← {i-1:02}</a>' if i>1 else ''
        after = f'<a href="{topic(n,i+1)}">{i+1:02} →</a>' if i<len(contents) else ''
        body+=f'<nav class="by-number" aria-label="按编号阅读">按编号阅读 {before}<a href="{url}#catalog-{n}">专题目录</a>{after}</nav>'
    content=f"""<div class="wrap crumbs-row">{pathlinks(*crumbs)}</div>
<div class="wrap reading">
{rail(n,contents,i)}{toc(heads)}
<main id="main" class="reader" data-chapter="{n}" data-read="{escape(title)}">
<header class="reader-head"><div class="kicker">{eyebrow}</div><h1>{escape(title)}</h1>
<p class="{'question' if is_overview else 'subtitle'}">{escape(desc)}</p></header>
<div class="prose">{body}</div>
{turn}</main></div>"""
    return shell(article.title, content, scripts=scripts,description=desc,scope='article-view'), search_text
