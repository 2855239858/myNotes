"""Generate the grouped topic pages for Chapters 5 and 6."""
from html import escape
from pathlib import Path
import re
from chapter4.generate import quiz

chapters = {
    6: ('第六章', '用锁设计并发数据结构',
        '从撤单接口到双锁队列、分桶查找表和链表，逐步检查每个操作的边界与等待条件。',
        {1: '接口与异常安全', 3: '队列、拆锁与等待', 6: '查找表、链表与工程验收'},
        [('05', 'wake', '漏通知推演'), ('07', 'snapshot', '转账快照')]),
    5: ('第五章', 'C++ 内存模型与原子操作',
        '从一笔行情的发布和读取讲起，推导 CAS、内存序、释放序列与栅栏的使用条件。',
        {1: '内存位置与原子类型', 5: '同步关系与内存序', 7: '释放序列、栅栏与槽位复用'},
        [('05', 'publish', '发布与读取'), ('06', 'buffer', '双零实验')]),
}


def generate(render, write_page, topic_row, chapter_catalog):
    cards = []
    for n, (name, title, lead, groups, labs) in chapters.items():
        src = Path(f'chapter{n}')
        paths = sorted(src.glob('[0-9][0-9].md'))
        contents = [p.read_text().split('\n', 2) for p in paths]
        overview = f'chapter{n}.html'
        review = f'chapter{n}-review.html'
        shortcuts = ''.join(f'<a href="ch{n}-{page}.html#{lab}">{text}</a>' for page,lab,text in labs)
        shortcuts = (f'<p class="shortcuts">{shortcuts}'
                     f'<a href="{review}">{name}自测 · 30 题 →</a></p>')
        toc = []
        for i, (head, sub, body) in enumerate(contents, 1):
            assert paths[i-1].stem == f'{i:02}'
            if i in groups:
                toc.append(f'<h2 id="group-{i:02}">{groups[i]}</h2>')
                group = f'<a href="{overview}#group-{i:02}">{groups[i]}</a>'
            toc.append(topic_row(f'ch{n}-{i:02}.html', f'{i:02}', escape(head[2:]), '<!-- demo-' in body))
            back = (f'<a href="ch{n}-{i-1:02}.html">← 上一篇</a>' if i>1
                    else f'<a href="{overview}">← {name}总览</a>')
            forth = (f'<a href="ch{n}-{i+1:02}.html">下一篇 →</a>' if i<len(contents)
                     else f'<a href="{review}">30 题自测 →</a>')
            html = page_html(n, body, render)
            for page, lab, text in labs:
                if i == int(page):
                    marker = f'<!-- demo-{lab} -->'
                    assert marker in html
                    html = html.replace(marker, f'<div class="lab4 lab56" id="{lab}" data-experiment="{lab}">'
                                        f'<noscript>启用 JavaScript 进行{text}，下文有完整推导。</noscript></div>'
                                        '<script defer src="ch56.js"></script>')
            html += f'<footer>{back}<a href="{overview}">本章目录</a>{forth}</footer>'
            write_page(f'ch{n}-{i:02}.html', head[2:], sub,
                       f'CHAPTER 0{n}　/　{group}　/　{i:02} OF {len(paths):02}', html)

        catalog = chapter_catalog(name, len(paths), ''.join(toc))
        cards.append(f'<a class="feature ch{n}" href="{overview}"><b>CHAPTER 0{n}　/　精读</b>'
                     f'<strong>{title} →</strong>{lead}</a>{shortcuts}{catalog}')
        head, sub, body = (src/'README.md').read_text().split('\n', 2)
        body = re.sub(r'<!-- topics -->.*?<!-- end-topics -->', '<!-- topics -->', body, flags=re.S)
        html = page_html(n, body, render).replace('<!-- topics -->', shortcuts + catalog)
        prev = '第四章' if n == 5 else '第五章'
        next_chapter = '<a href="chapter6.html">第六章 →</a>' if n == 5 else ''
        html += (f'<footer><a href="chapter{n-1}.html">← {prev}</a>'
                 f'<a href="ch{n}-01.html">开始阅读 →</a>{next_chapter}</footer>')
        write_page(overview, head[2:], sub, f'CHAPTER 0{n}　/　OVERVIEW', html)
        quiz(n, name)
    return ''.join(cards)


def page_html(n, body, render):
    body = re.sub(r'\((\d\d)\.md\)', rf'(ch{n}-\1.html)', body)
    body = re.sub(r'\(\.\./chapter(\d)/(\d\d)\.md\)', r'(ch\1-\2.html)', body)
    body = re.sub(r'\(\.\./notes/(\d\d).md\)', r'(\1.html)', body)
    body = body.replace('(../docs/', '(').replace('(../supplement.md)', '(supplement.html)')
    body = body.replace('(review.txt)', f'(chapter{n}-review.html)')
    html = render(body, n)
    return re.sub(r'href="(ch[56]-\w+\.cpp)"', r'href="\1" download', html)
