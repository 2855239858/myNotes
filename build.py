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
readme='# myNotes · C++ Concurrency in Action 第二版\n\n## [第四章 · 并发操作的同步](chapter4/README.md)\n\n[在线精读](https://notes.yunchuan.dev/chapter4.html) · [30 题自测](https://notes.yunchuan.dev/chapter4-review.html)\n\n## 第三章 · 共享数据与同步\n\n[线程 ID 与订单状态机](supplement.md) · [在线阅读](https://notes.yunchuan.dev/) · [第三章总览](chapter3.md) · [配套 C++17 示例](docs/chapter3-examples.cpp) · C++ Concurrency in Action 第二版，第三章。示例默认 C++17，片段省略部分头文件、业务类型和上下文。\n\n'
for i,f in enumerate(files,1):
    title,sub,body=pages[i]
    readme+=f'{i}. [{title}]({f}) — {sub}\n'
    nav=['[目录](../README.md)']
    if i>1: nav.insert(0,f'[← 上一篇]({files[i-2].name})')
    if i<len(files): nav.append(f'[下一篇 →]({files[i].name})')
    f.write_text(f'# {title}\n{sub}\n\n{body}\n\n<!-- nav -->\n\n'+' · '.join(nav)+'\n')
Path('README.md').write_text(readme+'\n## 更新网站\n\n修改 chapter3.md、notes 或 chapter4 中的笔记后，使用 Python 3 和 Pandoc 运行 `python3 build.py`，将原稿与 docs 一起提交。\n')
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
    elif label.startswith('CHAPTER 04'):
        links = '<a href="chapter4.html">本章目录</a>　<a href="chapter4-review.html">自测</a>　<a href="chapter3.html">第三章</a>'
    else:
        links = '<a href="chapter3.html">第三章</a>　<a href="chapter4.html">第四章</a>　'+a(9,'速查')+'　'+a(22,'自测')
    (out/path).write_text(f'''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{title} · myNotes</title><link rel="stylesheet" href="style.css"><body>
<nav>{a(0,'myNotes　/　C++ 并发')}<span>{links}　<a href="https://github.com/2855239858/myNotes">GitHub ↗</a></span></nav>
<main><header><b>{label}</b><h1>{title}</h1><div>{sub}</div></header>{main}</main></body></html>''')

def four_links():
    return ''.join(f'<a href="ch4-{p.stem}.html"><section><b>{p.stem}</b><div>{p.read_text().splitlines()[0][2:]}</div>→</section></a>'
                   for p in sorted(Path('chapter4').glob('[0-9][0-9].md')))

for i,(title,sub,body) in enumerate(pages):
    if i:
        main=render(body, i)
        main+='<footer>'+a(i-1,'← '+('目录' if i==1 else pages[i-1][0]))+a((i+1)%len(pages),(pages[i+1][0] if i<len(files) else '回到目录')+' →')+'</footer>'
    else:
        main='<p>01–09 复习原书第三章，10–22 延伸到硬件、调度与并发设计。示例默认使用 C++17，片段省略部分头文件和业务定义。</p><p>'+a(1,'从头阅读 →')+'　'+a(10,'缓存实验')+'　'+a(16,'加速比模拟')+'　'+a(22,'面试自测')+'</p>'
        for j,(t,s,_) in enumerate(pages[1:],1):
            if j in (1,5,9,10,12,15,17,19,21): main+='<h2>'+{1:'01　锁与接口设计',5:'02　共享数据的其他保护方式',9:'03　锁速查',10:'04　硬件与缓存',12:'05　锁实现与线程调度',15:'06　可扩展性实验',17:'07　并发架构',19:'08　正确性证明',21:'09　诊断与自测'}[j]+'</h2>'
            main+=a(j,f'<section><b>{j:02}</b><div>{t}<small>{s}</small></div>→</section>')
    if i == 0:
        main = '<p><a href="supplement.html">工程补充 · 线程 ID、并发栈与订单状态机 →</a></p>' + main
    if i in (0, 22):
        main = '<p><a href="chapter3-review.html">第三章自测 · 30 题与模拟面试 →</a></p>' + main
    if i == 0:
        main = '<a class="feature" href="chapter3.html"><b>CHAPTER 03　/　精读</b><strong>从共享数据到线程安全接口 →</strong>按原书顺序复习不变量、异常安全、死锁和锁粒度，附 3 个可运行的 C++17 实验。</a>' + main
    if i == 0:
        title = 'C++ 并发编程笔记'
        sub = 'C++ Concurrency in Action · 第二版'
        main = ('<a class="feature four" href="chapter4.html"><b>CHAPTER 04　/　精读</b>'
                '<strong>并发操作的同步 →</strong>从条件变量到多阶段任务，按原书 21 个小节整理，附队列、回报竞争和阶段汇总实验。</a>'
                '<p><a href="ch4-01.html#waitlab">唤醒实验</a>　<a href="ch4-05.html#budgetlab">超时预算</a>　'
                '<a href="chapter4-review.html">第四章自测 · 30 题 →</a></p>'
                '<details><summary>第四章 · 9 篇专题目录</summary>'+four_links()+'</details>'
                '<h2>第三章 · 共享数据与同步</h2>' + main)
    label=f'CHAPTER 03　/　{i:02} OF {len(files):02}' if i else 'READING NOTES　/　CHAPTERS 03–04'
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
    html = '<div class="jump" role="navigation" aria-label="本页目录">'+links+'</div><div class="chapter">'+html+'</div>'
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
