"""Question order is persisted on readers' devices. Do not reorder existing rows."""
from pathlib import Path
from html import escape
from .library import CHAPTERS, folder, topic
from .layout import pathlinks, shell


def review_page(n, articles):
    ch = CHAPTERS[n]
    blocks = []
    index = 0
    follow = '举例' if n == 3 else '追问'
    for line in (folder(n) / 'review.txt').read_text().splitlines():
        if line.startswith('#'):
            if blocks:
                blocks.append('</section>')
            blocks.append(f'<section><h2><span></span>{escape(line[1:])}</h2>')
        elif line.strip():
            number, question, answer, more = map(escape, line.split('|'))
            index += 1
            i = int(number)
            ref = escape(articles[n][i].title)
            blocks.append(f"""<article id="question-{index:02}"><label><input type="checkbox" aria-label="掌握第 {index} 题"></label>
<details><summary><i>{index:02}</i>{question}</summary><div class="answer">{answer}
<p><b>{follow}　</b>{more}</p><a href="{topic(n,i)}" target="_blank" rel="noopener">回看 {number} · {ref} ↗</a></div></details></article>""")
    assert index == 30, n
    blocks.append('</section>')
    body = Path('web/review-template.html').read_text().replace('@name@',ch.name).replace('<!-- questions -->','\n'.join(blocks))
    crumbs = pathlinks(('review.html', '章节自测'), (f'chapter{n}.html',ch.title))
    return shell(f'{ch.name}自测', f'<main class="wrap quiz" id="main" data-key="yunchuan.cxx.ch{n}.v1">{crumbs}{body}</main>',
                 'review', ('quiz',), f'{ch.title} · 30 题自测和模拟面试')
