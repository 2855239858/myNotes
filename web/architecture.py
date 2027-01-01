"""Cross-link the two-volume study guide, component articles and lab.

Only editorial summaries are included in studio.js. Long-form articles remain
searchable, linkable HTML and can be read without starting a simulation.
"""
from functools import lru_cache
from html import escape
import json
from pathlib import Path
import re

from .icons import icon
from .layout import current, library_layout, pathlinks, shell
from .library import Article
from .playground import CATEGORIES, read
from .reader import H2, clean_text, render, toc
from .reading_paths import PATHS

SOURCES = Path(__file__).resolve().parents[1] / 'architecture'
CATALOG = re.findall(r"^  add\('([a-z0-9]+)','([a-z]+)','([^']+)'", read('model.js'), re.M)
TITLES = {key: title for key, _, title in CATALOG}
FAMILIES = {key: group for key, group, _ in CATALOG}
GROUPS = dict(zip(('source','edge','app','cache','db','broker','stream','store','search'),
                  ('流量源', *CATEGORIES.values())))
SYLLABUS = json.loads(read('syllabus.json'))
SCENES = json.loads(read('architecture-reading.json'))
PAIRINGS = json.loads(read('pairings.json'))
EVIDENCE = json.loads(read('interview-evidence.json'))
OBSERVATIONS = json.loads(read('note-results.json'))
QUESTIONS = dict(re.findall(r"^  (?:add|task)\('([a-z]+)','([^']+)'",
                           read('interviews.js')+'\n'+read('course.js'), re.M))
LAB = 'system-design-lab.html'
BOOK = 'system-design-cases.html'
INDEX = 'system-design-components.html'
INTRO = ('intro','contract','design','risk','size','diagnosis','ask','answer')
PATH_BY_KEY = {key: (ident, title, steps, index)
               for ident, title, steps in PATHS for index, (key, _) in enumerate(steps)}


@lru_cache(maxsize=None)
def article(key):
    source = SOURCES / (key+'.md')
    lines = source.read_text(encoding='utf-8').splitlines()
    assert lines[0].startswith('# ') and not lines[9].strip(), source
    assert all(line.startswith('▶ ') and len(line)>12 for line in lines[1:9]), source
    card = dict(zip(INTRO, (line[2:].strip() for line in lines[1:9])))
    card['title'] = lines[0][2:].strip()
    body = '\n'.join(lines[10:])
    assert body.count('## ') >= 4 and len(set(re.findall(r'\]\((https://[^)]+)', body))) >= 3, source
    return card, Article(card['title'], card['intro'], body, source)


def cards():
    assert EVIDENCE.keys() == TITLES.keys()
    result = {}
    for key in TITLES:
        record, role, summary = EVIDENCE[key]
        # Keep the same primary link in the study panel and the article.
        # The number disambiguates posts that discuss two different interviews.
        raw = (SOURCES/(key+'.md')).read_text(encoding='utf-8')
        links = re.findall(r'\]\((https://leetcode\.com/discuss/post/'+re.escape(record)+r'/[^)]*)\)', raw)
        assert len(links) == 1 and role and summary, (key, record)
        result[key] = dict(article(key)[0], evidence=dict(role=role, summary=summary, url=links[0]))
    return result


def study_links(key):
    return [s for s in SYLLABUS if s['id'] and key in s['parts']]


def label(c):
    return f'卷{"一" if c["vol"]==1 else "二"} · {c["no"]:02}'


def post_link(key):
    return f'design-{key}.html'


def jump(c):
    return f'v{c["vol"]}-{c["no"]}'


def actions(q):
    return f"""<span class="sd-actions">
<a class="sd-run" href="{LAB}?example=study-{q}">{icon('play')}打开示例</a>
<a href="{LAB}?interview={q}">{icon('edit')}从头练习</a></span>"""


def menu(key, group):
    items = ''.join(f'<a href="{post_link(k)}"{current(k,key)}>{escape(name)}</a>'
                    for k,g,name in CATALOG if g==group)
    return f"""<details class="chapter-rail" open>
<summary>{GROUPS[group]} {icon('chevron')}</summary>
<nav aria-label="同类组件">{items}</nav>
<nav class="rail-end" aria-label="系统设计">
<a href="{INDEX}">{icon('list')}组件目录</a>
<a href="{BOOK}">{icon('book')}两卷案例</a>
<a href="{LAB}">{icon('network')}实验室</a></nav></details>"""


def related(key):
    rows = study_links(key)
    rows.sort(key=lambda s:s['parts'][0]!=key)
    if not rows:
        return f'<p><a href="{LAB}?example=object">用对象关联样例试验延迟加载与身份缓存</a></p>'
    return ''.join(f"""<div class="sd-related">
<a href="{BOOK}#{jump(s)}"><small>{label(s)}</small>{escape(s["title"])}</a>
{actions(s["id"])}</div>""" for s in rows[:3])


def guided_body(key, html):
    """Format the first successful interaction and the two interview rounds.

    Pandoc has already rendered the lists, code and links in the Markdown.
    The published HTML keeps the answers inside native, keyboard-operable
    details elements, including when scripts or storage are disabled.
    """
    for tag in ("journey", "/journey", "oral", "follow", "/oral"):
        assert html.count(f"<!-- {tag} -->") == 1, (key, tag)
    intro, path = html.split('<!-- journey -->')
    steps, rest = path.split('<!-- /journey -->')
    body, oral = rest.split('<!-- oral -->')
    assert body.count('<h2 id="interview">') == 1, key
    first, follow = oral.split('<!-- follow -->')
    second, tail = follow.split('<!-- /oral -->')
    assert not tail.strip() and 3 <= steps.count('<li>') <= 5, key
    assert len(re.findall(r'<li>\s*<strong>', steps)) == steps.count('<li>'), key
    assert steps.strip().startswith('<ol') and steps.strip().endswith('</ol>'), key
    steps = steps.replace('<ol>', '<ol role="list">', 1)
    steps = re.sub(r'(<li><strong>.*?</strong>)[。　 ]*', r'\1', steps)
    expanded = []
    for n, (label, section) in enumerate([('第一问', first), ('换个条件', second)], 1):
        question, markup, answer = section.strip().partition('</p>')
        assert markup and question.startswith('<p>') and answer.strip().startswith('<p>'), key
        question = question[3:]
        assert clean_text(question).endswith('？') and '<h2' not in answer, key
        expanded.append(f"""<section class="sd-round" aria-labelledby="round-{n}">
<div class="sd-round-label">{label}</div>
<h3 id="round-{n}">{question}</h3>
<details><summary aria-describedby="round-{n}"><span>查看回答示范</span><span>收起回答</span>{icon('chevron')}</summary>
{answer.strip()}</details></section>""")
    return f"""{intro.strip()}
<div id="walkthrough" class="sd-walk">{steps.strip()}</div>
{body.strip()}
<p class="sd-prompt">试着先口头回答，再展开示范。重点说清依据、取舍和验证方法。两道练习均由本站编写。</p>
{''.join(expanded)}"""


def path_cards():
    blocks = []
    for ident, title, steps in PATHS:
        rows = ''.join(f"""<li><a href="{post_link(k)}"><b>{escape(TITLES[k])}</b>
<span>{escape(question)}</span>{icon('arrow')}</a></li>""" for k, question in steps)
        opened = ' open' if not blocks else ''
        blocks.append(f"""<details id="path-{ident}" class="sd-path"{opened}>
<summary><b>{escape(title)}</b><small>{len(steps)} 篇</small>{icon('chevron')}</summary>
<ol role="list">{rows}</ol></details>""")
    return f"""<section class="sd-paths" id="paths">
<h2>第一次读，从一个问题开始</h2>
<p>会写接口，却没用过这些组件？可以从下单流程里常用的技术读起。每篇借一个独立场景解释一项能力，有些技术可以互相替代。</p>
{''.join(blocks)}</section>"""


def next_note(key, peer):
    ident, title, steps, index = PATH_BY_KEY[key]
    if index < len(steps) - 1:
        k, question = steps[index + 1]
        link = f'<a href="{post_link(k)}"><small>接着读 · {escape(TITLES[k])} {icon("arrow")}</small>{escape(question)}</a>'
    else:
        link = f'<a href="{post_link(peer)}"><small>对照阅读 {icon("arrow")}</small>{escape(article(peer)[0]["title"])}</a>'
    return f"""<nav class="page-turns" aria-label="继续阅读">
<a href="{INDEX}#path-{ident}"><small>{icon('back')} 阅读路线 · {index+1} / {len(steps)}</small>{escape(title)}</a>
{link}</nav>"""


def prediction(key):
    """These are the same two cases executed by tests/study.test.cjs."""
    row = OBSERVATIONS[key]
    unit = escape(row['unit'])
    before, after = row['values']
    space = '' if unit == '%' else ' '
    return f"""<div class="sd-prediction">
<p>{escape(row["question"])}</p>
<div class="sd-condition"><span>{escape(row["initial"])}</span>
{icon('arrow')}<span>{escape(row["action"])}</span></div>
<details><summary>核对两轮模拟结果 {icon('chevron')}</summary>
<div class="sd-measure">{escape(row['metric'])}</div>
<dl>{''.join(f'<div><dt>{what}</dt><dd>{n:,}{space}{unit}</dd></div>'
             for what, n in [('原配置', before), ('调整后', after)])}</dl>
<p>{escape(row['why'])}</p></details></div>"""


def post(key):
    card, note = article(key)
    group = FAMILIES[key]
    body, _ = render(note,0,0,markdown_format="gfm+attributes")
    body = guided_body(key, body)
    example = prediction(key)
    terms = clean_text(body+' '+example)
    heads = H2.findall(body)
    peer = next(b if a==key else a for a,b,*_ in PAIRINGS if key in (a,b))
    assert group == FAMILIES[peer], key
    pair = f'{LAB}?compare={key},{peer}&amp;experiment={key}'
    demo = f'{LAB}?experiment={key}'
    crumbs = pathlinks(('index.html','笔记库'),('system-design.html','系统设计'),
                       (INDEX,'组件笔记'),('',TITLES[key]))
    practice = '<a class="sd-jump" href="#interview">面试自测</a>'
    after = f"""<section class="sd-next">
<h2 id="practice">把取舍带回画布</h2>
{example}
<div class="sd-actions"><a class="sd-run" href="{demo}">{icon('play')}复现实验</a>
<span>先运行原配置，再点画布上方的“{escape(OBSERVATIONS[key]['action'])}”。</span></div>
<p class="sd-caption">数值来自本站预设模型。真实部署需要另外压测。公开面经为候选人自述，未经雇主核实。</p>
<p>以下练习与本文的工程问题相关，允许采用不同的组件与部署。</p>
{related(key)}</section>"""
    heads.append(('practice','把取舍带回画布'))
    content=f"""<div class="wrap crumbs-row">{crumbs}</div><div class="wrap reading">
{menu(key,group)}{toc(heads)}
<main id="main" class="reader sd-article">
<header class="reader-head"><div class="kicker">组件笔记　/　{GROUPS[group]}　/　{escape(TITLES[key])}</div>
<h1>{escape(note.title)}</h1><p class="subtitle">{escape(note.subtitle)}</p>
<div class="sd-actions">{practice}<a href="{pair}&amp;topic=architect">{icon('network')}对比 {escape(TITLES[peer])}</a>
<a href="{pair}&amp;topic=oral">{icon('edit')}选型追问</a>
<a href="{demo}">{icon('play')}复现实验</a>
<a href="{pair}&amp;topic=measure">{icon('labs')}对照试跑</a></div></header>
<div class="prose">{body}</div>{after}
{next_note(key,peer)}
</main></div>"""
    page=shell(note.title, content, description=note.subtitle, scope='article-view design-reading')
    entry=[post_link(key),note.title,'组件笔记 · '+GROUPS[group],
           ' '.join([TITLES[key], ' '.join(card.values()), terms]),note.subtitle]
    return page,entry


def guide_header(lead, title, desc):
    return f"""{pathlinks(('index.html','笔记库'),('system-design.html','系统设计'),('',title))}
<header class="page-title"><span class="kicker">{lead}</span><h1>{title}</h1>
<p>{desc}</p></header>"""


def index_page():
    assert PATH_BY_KEY.keys() == TITLES.keys() and sum(len(s) for _, _, s in PATHS)==len(TITLES)
    assert OBSERVATIONS.keys() == TITLES.keys()
    tabs=''.join(f'<a href="#{k}">{label}</a>' for k,label in GROUPS.items())
    blocks=[]
    for group,label_ in GROUPS.items():
        rows=[]
        for k,g,title in CATALOG:
            if group!=g:
                continue
            card,_ = article(k)
            rows.append(f"""<article class="sd-post-card">
<a href="{post_link(k)}"><span>{escape(title)} {icon('arrow')}</span>
<h3>{escape(card['title'])}</h3><p>{escape(card['intro'])}</p></a>
<a href="{LAB}?compare={k}&amp;topic=architect">选型对比 {icon('network')}</a></article>""")
        blocks.append(f'<section class="sd-section" id="{group}"><h2>{label_} <small>{len(rows)} 篇</small></h2>'
                      f'<div class="sd-posts">{"".join(rows)}</div></section>')
    title='系统设计组件笔记'
    intro='先跟着一条数据看懂组件做什么，再动手改参数、推演故障。文末有两轮面试练习，可以先答再核对。'
    content=f"""{guide_header(f'架构选型　/　{len(TITLES)} 篇',title,intro)}
<div class="sd-actions"><a class="sd-run" href="#components">{icon('list')}按组件查找</a>
<a href="{LAB}">{icon('network')}打开实验室</a>
<a href="{BOOK}">{icon('book')}两卷案例导读</a></div>
{path_cards()}
<h2 id="components">按组件查找</h2>
<nav aria-label="组件分类" class="sd-jumps">{tabs}</nav>
<p class="sd-caption">按页面顶部的搜索可查全文。文中的公开面经为发帖者自述，不代表雇主确认。练习中的追问、负载与答案由本站编写。</p>
{''.join(blocks)}"""
    return shell(title,library_layout(INDEX[:-5],content),description=intro,scope='design-guide')


def scene_guide(key):
    """The same incident and oral follow-up are available without JavaScript."""
    item = SCENES[key]
    assert all(item[field].strip() for field in ('gap', 'journey', 'incident', 'ask', 'reply'))
    assert len(item['sources']) >= 2 and all(url.startswith('https://') for _, url in item['sources'])
    references = ''.join(f'<a href="{escape(url)}">{escape(name)}</a>' for name, url in item['sources'])
    levels = ''.join(f'<a href="{LAB}?interview={key}&amp;tier={tier}">{title}</a>'
                     for tier, title in enumerate(('入门', '进阶', '挑战'), start=1))
    return f"""<details class="sd-scene" id="scenario-{key}">
<summary>架构复盘 · {escape(QUESTIONS[key])}</summary>
<p><b>单链路遗漏了什么</b>　{escape(item['gap'])}</p>
<p><b>多条业务流</b>　{escape(item['journey'])}</p>
<p><b>一次故障推演</b>　{escape(item['incident'])}</p>
<details><summary>面试追问　{escape(item['ask'])}</summary><p>{escape(item['reply'])}</p></details>
<div class="sd-tags"><span>带着问题练习</span>{levels}</div>
<div class="sd-tags"><span>工程资料</span>{references}</div></details>"""


def chapter_card(c):
    links = ''.join(f'<a href="{post_link(k)}">{escape(TITLES[k])}</a>' for k in c['parts'])
    q = c['id']
    if q:
        run = actions(q)
    else:
        url, task = {2:(LAB+'?interview=maps','练估算 · 导航矩阵'),
                     3:(LAB+'?interview=hotel','练澄清 · 酒店预订'),
                     16:('system-design-research.html#cases','回到 40 篇工程案例')}[c['no']]
        run = f'<div class="sd-actions"><a href="{url}">{task} {icon("arrow")}</a></div>'
    extra=''
    if 'extra' in c:
        k=c['extra']
        extra=f'<div class="sd-related"><b>配套 · {escape(QUESTIONS[k])}</b>{actions(k)}</div>{scene_guide(k)}'
    return f"""<article class="sd-chapter" id="{jump(c)}">
<div class="sd-chapter-row"><div><a class="ordinal" href="#{jump(c)}">{label(c)}</a>
<h3>{escape(c["title"])}</h3></div>{run}</div>
<p>{escape(c["text"])}</p>
<details><summary>{escape(c["ask"])}</summary><p>{escape(c["answer"])}</p>
<p><b>继续推演</b>　{escape(c['architecture'])}</p>
<p><b>自己验证</b>　{escape(c['verify'])}</p></details>
<div class="sd-tags"><span>关联笔记</span>{links}</div>
{scene_guide(q) if q else ''}{extra}</article>"""


def case_guide():
    title = '系统设计面试案例'
    assert SCENES.keys() == QUESTIONS.keys()
    desc = '25 道设计题、百万用户扩容和 5 道配套题，每题都有入门、进阶、挑战三档。打开示例可切换两套参考方案，从头练习会保留题目的输入与交付点。'
    volumes=[]
    for i,sub in [(1,'卷一 · 基础能力与应用系统'),(2,'卷二 · 数据、位置与交易系统')]:
        rows=''.join(chapter_card(c) for c in SYLLABUS if c['vol']==i)
        volumes.append(f"""<section class="sd-section" id="vol{i}">
<div class="sd-chapter-row"><h2>{sub}</h2><a href="{LAB}?interview=library&amp;volume={i}">按卷练习 {icon('arrow')}</a></div>
{rows}</section>""")
    content=f"""{guide_header('System Design Interview　/　两卷导读',title,desc)}
<div class="sd-actions"><a class="sd-run" href="{LAB}?interview=library">{icon('edit')}打开 31 道练习</a>
<a href="#vol1">卷一 · 16 章</a><a href="#vol2">卷二 · 13 章</a>
<a href="{INDEX}">{icon('book')}组件笔记</a></div>
<aside class="sd-method"><b>怎样用这份导读</b>
<p>先在「架构复盘」里看单链路遗漏了什么。打开示例默认进入进阶档。用下拉框逐条跟踪输入，在「设计取舍」只改一项，试算后对照基线。想独立设计，就从题设端点开始，或选「给我组件，自己连线」。</p>
<p>以<a href="#v2-5">监控告警</a>为例。入门先分清采样、查询、评估和通知。进阶再看历史归档会不会挤占告警评估。挑战档还要考虑监控自己宕机。提交时分别跑常态、高峰和故障，检查业务承诺、时限和资源成本。旧练习保存在<a href="{LAB}?interview=library&amp;tier=0">单链路题库</a>。</p>
<p>章节按 Alex Xu 的<a href="https://blog.bytebytego.com/p/system-design-interview-books-volume">两卷纸书目录</a>排列。卷一第 2、3、16 章为方法与延伸阅读，第 1 章提供扩容练习。题设、工作负载、故障情景与参考图由本站设计。文中的讨论可以超出模拟范围，自动评分以题目列出的验收项为准。详见<a href="system-design-research.html#architecture-model">模型与边界</a>。</p></aside>
{''.join(volumes)}"""
    return shell(title,library_layout(BOOK[:-5],content),description=desc,scope='design-guide')


def publish(pages,search):
    assert {p.stem for p in SOURCES.glob('*.md')} == TITLES.keys()
    assert all(FAMILIES[a]==FAMILIES[b] and a!=b for a,b,*_ in PAIRINGS)
    assert {k for s in SYLLABUS for k in (s['id'],s.get('extra')) if k} == QUESTIONS.keys()
    pages[INDEX] = index_page()
    pages[BOOK] = case_guide()
    search.extend([[INDEX,'系统设计组件笔记','系统设计 · 38 篇','组件 入门 阅读路线 选型 容量估算 故障 面经 架构师 '+' '.join(name for _,name,_ in PATHS)],
                   [BOOK,'系统设计面试案例','系统设计 · 两卷导读','System Design Interview Alex Xu ByteByteGo 训练 练习']])
    for c in SYLLABUS:
        terms = [c['text'],c['ask'],c['answer'],c['architecture'],c['verify'],*(TITLES[t] for t in c['parts'])]
        terms += [QUESTIONS[k] for k in (c['id'],c.get('extra')) if k]
        search.append([BOOK+'#'+jump(c),c['title'],'系统设计面试 · '+label(c),' '.join(terms),c['text']])
    for k in TITLES:
        pages[post_link(k)],entry=post(k)
        search.append(entry)
