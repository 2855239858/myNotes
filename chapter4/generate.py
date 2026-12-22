"""Render Chapter 4 using the same Markdown renderer as Chapter 3."""
from html import escape
from pathlib import Path
import re

src = Path(__file__).parent
out = src.parent / "docs"


def link(number):
    return "chapter4.html" if not number else f"ch4-{number:02}.html"


def generate(render, write_page):
    files = [src / "README.md", *sorted(src.glob("[0-9][0-9].md"))]
    pages = [p.read_text().split("\n", 2) for p in files]
    toc = ""
    for n, (head, sub, _) in enumerate(pages[1:], 1):
        assert files[n].stem == f"{n:02}"
        toc += (f'<a href="{link(n)}"><section><b>{n:02}</b>'
                f'<div>{escape(head[2:])}<small>{escape(sub)}</small></div>→</section></a>')
    for n, (head, sub, body) in enumerate(pages):
        if not n:
            body = re.sub('<!-- reading-list -->.*?<!-- end-list -->', '<!-- chapters -->', body, flags=re.S)
        body = re.sub(r'\(([0-9]{2})\.md\)', r'(ch4-\1.html)', body)
        body = body.replace('(../docs/', '(').replace('(../chapter3.md)', '(chapter3.html)')
        body = body.replace('https://notes.yunchuan.dev/chapter4-review.html', 'chapter4-review.html')
        html = render(body, 'chapter4').replace('<!-- chapters -->', '<h2>按主题阅读</h2>'+toc)
        html = re.sub(r'href="(ch4-[a-z]+\.cpp)"', r'href="\1" download', html)
        for kind in ('wait', 'budget'):
            marker = f'<!-- demo-{kind} -->'
            if marker in html:
                html = html.replace(marker, (src / (kind+'.html')).read_text() +
                                    '<script src="ch4.js" defer></script>')
        if n:
            prev = f'<a href="{link(n-1)}">← '+('上一篇' if n>1 else '第四章总览')+'</a>'
            nxt = (f'<a href="{link(n+1)}">下一篇 →</a>' if n+1 < len(pages)
                   else '<a href="chapter4-review.html">30 题自测 →</a>')
            html += f'<footer>{prev}<a href="chapter4.html">本章目录</a>{nxt}</footer>'
        else:
            html += '<footer><a href="chapter3.html">← 第三章</a><a href="ch4-01.html">开始阅读 →</a><a href="chapter5.html">第五章 →</a></footer>'
        label = f'{n:02} OF {len(pages)-1:02}' if n else 'OVERVIEW'
        write_page(link(n), head[2:], sub, 'CHAPTER 04　/　'+label, html)
    quiz()


def quiz(chapter=4, name="第四章"):
    template = (src / 'review-template.html').read_text()
    template = template.replace("第四章", name).replace("chapter4.html", f"chapter{chapter}.html")
    template = template.replace("yunchuan.cxx.ch4.v1", f"yunchuan.cxx.ch{chapter}.v1")
    quiz_src = src.parent / f"chapter{chapter}"
    blocks = []
    n = 0
    for row in (quiz_src / 'review.txt').read_text().splitlines():
        if row.startswith('#'):
            if blocks:
                blocks.append('</section>')
            blocks.append('<section><h2><span></span>'+escape(row[1:])+'</h2>')
        elif row:
            page, q, answer, more = map(escape, row.split('|'))
            n += 1
            blocks.append(f'<article><label><input type="checkbox" aria-label="掌握第 {n} 题"></label>'
                          f'<details><summary><i>{n:02}</i>{q}</summary><aside>{answer}'
                          f'<p><b>追问　</b>{more}</p><a href="ch{chapter}-{page}.html" target="_blank" '
                          f'rel="noopener">回看本章第 {page} 篇 ↗</a></aside></details></article>')
    assert n == 30
    blocks.append('</section>')
    (out / f'chapter{chapter}-review.html').write_text(template.replace('<!-- questions -->', '\n'.join(blocks)))
