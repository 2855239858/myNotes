from pathlib import Path
import subprocess,re
out=Path('docs')
out.mkdir(exist_ok=True)
files=sorted(Path('notes').glob('*.md'))
pages=[('共享数据与同步','C++ Concurrency in Action · 第二版 / 第三章','')]
for f in files:
    head,sub,body=f.read_text().split('\n',2)
    pages.append((head[2:],sub,body.split('<!-- nav -->')[0].strip()))
def url(i):
    return f'{i:02}.html' if i else 'index.html'
def a(i,label):
    return f'<a href="{url(i)}">{label}</a>'
# Each group begins at a stable article number. Keep existing URLs and reading order.
groups = {
    1:  '锁与接口设计',
    5:  '初始化、读写锁与锁选型',
    10: '缓存、锁竞争与线程调度',
    15: '可扩展性与并发架构',
    19: '正确性验证、诊断与自测',
}

readme=f"""# myNotes · C++ Concurrency in Action 第二版

## [第六章 · 用锁设计并发数据结构](chapter6/README.md)

[在线精读](https://notes.yunchuan.dev/chapter6.html) · [30 题自测](https://notes.yunchuan.dev/chapter6-review.html)

## [第五章 · C++ 内存模型与原子操作](chapter5/README.md)

[在线精读](https://notes.yunchuan.dev/chapter5.html) · [30 题自测](https://notes.yunchuan.dev/chapter5-review.html)

## [第四章 · 并发操作的同步](chapter4/README.md)

[在线精读](https://notes.yunchuan.dev/chapter4.html) · [30 题自测](https://notes.yunchuan.dev/chapter4-review.html)

## [第三章 · 在线程间共享数据](chapter3.md)

[在线精读](https://notes.yunchuan.dev/chapter3.html) · [工程补充](supplement.md) · [配套 C++17 示例](docs/chapter3-examples.cpp) · [30 题自测](https://notes.yunchuan.dev/chapter3-review.html)

<details>
<summary>第三章 · {len(files)} 篇专题目录</summary>

示例默认使用 C++17，部分片段省略头文件和业务定义。
"""
for i,f in enumerate(files,1):
    title,sub,body=pages[i]
    if i in groups:
        readme+=f'\n### {groups[i]}\n\n'
    readme+=f'{i}. [{title}]({f}) — {sub}\n'
    nav=['[目录](../README.md)']
    if i>1: nav.insert(0,f'[← 上一篇]({files[i-2].name})')
    if i<len(files): nav.append(f'[下一篇 →]({files[i].name})')
    f.write_text(f'# {title}\n{sub}\n\n{body}\n\n<!-- nav -->\n\n'+' · '.join(nav)+'\n')
Path('README.md').write_text(readme+'\n</details>\n\n## 更新网站\n\n修改 chapter3.md、notes、chapter4、chapter5 或 chapter6 中的笔记后，使用 Python 3 和 Pandoc 运行 `python3 build.py`，将原稿与 docs 一起提交。\n')
def render(body, i):
    body = body.replace('../supplement.md#','supplement.html#').replace('(supplement.md#','(supplement.html#')
    main=subprocess.check_output(['pandoc','-f','gfm','-t','html5','--wrap=none'],input=body,text=True)
    main=main.replace('<!-- lab -->', f'<div id="lab" data-page="{i}"><a href="https://notes.yunchuan.dev/{i}.html">启用 JavaScript 体验交互实验</a></div><script defer src="labs.js"></script>')
    main=re.sub('<table.*?>','<div class="scroll"><table>',main).replace('</table>','</table></div>')
    main=re.sub('<colgroup>.*?</colgroup>','',main,flags=re.S)
    return main

def write_page(path, title, sub, label, main):
    if path == 'index.html':
        links = '<a href="chapter3.html">第三章</a>　<a href="chapter4.html">第四章</a>'
        links += '　<a href="chapter5.html">第五章</a>　<a href="chapter6.html">第六章</a>'
    elif label.startswith(('CHAPTER 05', 'CHAPTER 06')):
        n = int(label.split()[1])
        other = '<a href="chapter6.html">第六章</a>' if n==5 else '<a href="chapter5.html">第五章</a>'
        links = f'<a href="chapter{n}.html">本章目录</a>　<a href="chapter{n}-review.html">自测</a>　'+other
    elif label.startswith('CHAPTER 04'):
        links = '<a href="chapter4.html">本章目录</a>　<a href="chapter4-review.html">自测</a>　<a href="chapter3.html">第三章</a>'
    else:
        links = '<a href="chapter3.html">第三章</a>　<a href="chapter4.html">第四章</a>　'+a(9,'速查')+'　'+a(22,'自测')
    (out/path).write_text(f'''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{title} · myNotes</title><script src="theme.js"></script><link rel="stylesheet" href="theme.css"><link rel="stylesheet" href="style.css"><body>
<nav>{a(0,'myNotes　/　C++ 并发')}<span>{links}　<a href="https://github.com/2855239858/myNotes">GitHub ↗</a></span><div class="theme-picker" role="group" aria-label="阅读主题"></div></nav>
<main><header><b>{label}</b><h1>{title}</h1><div>{sub}</div></header>{main}</main></body></html>''')

def topic_row(href, number, title, lab=False):
    tag = '<span class="lab-tag">互动实验</span>' if lab else ''
    return f'<a href="{href}"><section><b>{number}</b><div>{title}</div>{tag}→</section></a>'

def chapter_catalog(name, count, rows):
    return f'<details class="catalog"><summary>{name} · {count} 篇专题目录</summary>{rows}</details>'

def three_catalog():
    rows = []
    for i,(title,_,body) in enumerate(pages[1:],1):
        if i in groups:
            rows.append(f'<h2 id="group-{i:02}">{groups[i]}</h2>')
        rows.append(topic_row(url(i), f'{i:02}', title, '<!-- lab -->' in body))
    return chapter_catalog('第三章', len(files), ''.join(rows))

def four_catalog():
    topics=sorted(Path('chapter4').glob('[0-9][0-9].md'))
    rows=''.join(topic_row(f'ch4-{p.stem}.html', p.stem, p.read_text().splitlines()[0][2:])
                 for p in topics)
    return chapter_catalog('第四章', len(topics), rows)

three_shortcuts = ('<p class="shortcuts"><a href="09.html">锁速查</a><a href="supplement.html">工程补充</a>'
                   '<a href="chapter3-review.html">第三章自测 · 30 题 →</a></p>')

home = ('<a class="feature four" href="chapter4.html"><b>CHAPTER 04　/　精读</b>'
        '<strong>并发操作的同步 →</strong>从条件变量到多阶段任务，按原书 21 个小节整理，附队列、回报竞争和阶段汇总实验。</a>'
        '<p class="shortcuts"><a href="ch4-01.html#waitlab">唤醒实验</a><a href="ch4-05.html#budgetlab">超时预算</a>'
        '<a href="chapter4-review.html">第四章自测 · 30 题 →</a></p>'
        + four_catalog() +
        '<a class="feature" href="chapter3.html"><b>CHAPTER 03　/　精读</b>'
        '<strong>在线程间共享数据 →</strong>从两个线程争抢栈中最后一个元素讲起，梳理接口设计、死锁与锁粒度，附 3 个 C++17 实验。</a>'
        + three_shortcuts + three_catalog())
from chapters import generate as generate_chapters
home = generate_chapters(render, write_page, topic_row, chapter_catalog) + home
write_page('index.html', 'C++ 并发编程笔记', 'C++ Concurrency in Action · 第二版',
           'READING NOTES　/　CHAPTERS 03–06', home)

for i,(title,sub,body) in enumerate(pages[1:],1):
    main=render(body, i)
    if i == 22:
        main = '<p><a href="chapter3-review.html">第三章自测 · 30 题与模拟面试 →</a></p>' + main
    if i in groups:
        group = f'<a href="chapter3.html#group-{i:02}">{groups[i]}</a>'
    label=f'CHAPTER 03　/　{group}　/　{i:02} OF {len(files):02}'
    prev_link = a(i-1, '← '+pages[i-1][0]) if i>1 else '<a href="chapter3.html">← 第三章总览</a>'
    next_link = a(i+1, pages[i+1][0]+' →') if i<len(files) else '<a href="chapter3.html">回到本章目录 →</a>'
    main+=f'<footer>{prev_link}{next_link}</footer>'
    write_page(url(i), title, sub, label, main)

def overview():
    source = Path('chapter3.md').read_text()
    title, body = source.split('\n', 1)
    body = re.sub(r'\(notes/(\d+)\.md\)', r'(\1.html)', body)
    body = body.replace('(docs/chapter3-examples.cpp)', '(chapter3-examples.cpp)')
    html = render(body, 'overview')
    jumps = [('sharing', '共享风险'), ('api', '栈与接口'), ('deadlock', '死锁'),
             ('scope', '锁粒度'), ('alternatives', '特殊场景'), ('practice', '实验'), ('check', '复习')]
    assert html.count('<h2') == len(jumps)
    ids = iter(jumps)
    html = re.sub(r'<h2[^>]*>', lambda _: f'<h2 id="{next(ids)[0]}">', html)
    html = html.replace('href="chapter3-examples.cpp"', 'href="chapter3-examples.cpp" download')
    links = ''.join(f'<a href="#{key}">{name}</a>' for key,name in jumps)
    html = three_shortcuts + three_catalog() + '<div class="jump" role="navigation" aria-label="本页目录">'+links+'</div><div class="chapter">'+html+'</div>'
    html += '<p><a href="chapter4.html">下一章 · 并发操作的同步 →</a></p>'
    html += '<footer>'+a(1,'继续阅读 · 一把锁保护什么？ →')+'<a href="chapter3-review.html">30 题自测 →</a></footer>'
    write_page('chapter3.html', title[2:], 'C++ Concurrency in Action · 第二版 / Sharing data between threads', 'CHAPTER 03　/　OVERVIEW', html)

overview()

def supplement():
    title, body = Path('supplement.md').read_text().split('\n',1)
    body = re.sub(r'\(notes/(\d+)\.md\)', r'(\1.html)', body)
    body = body.replace('(chapter3.md)', '(chapter3.html)').replace('(docs/order-demo.cpp)', '(order-demo.cpp)')
    html = render(body, 'supplement')
    html = html.replace('<!-- stack-lab -->', Path('stack-lab.html').read_text())
    html = html.replace('href="order-demo.cpp"', 'href="order-demo.cpp" download')
    write_page('supplement.html', title[2:], '第二章衔接 · 第三章工程案例', 'C++ CONCURRENCY　/　实践补充', html)

supplement()

from chapter4.generate import generate
generate(render, write_page)
