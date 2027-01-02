"""Build the static site with Python 3.10+ and Pandoc, without rewriting source notes."""
import hashlib
import json
from pathlib import Path
import re
import sys

sys.dont_write_bytecode = True

from web import hubs
from web import architecture
from web import playground
from web.bookmarks import with_bookmarks
from web.icons import LOGO
from web.library import Article, CHAPTERS, GUIDES, LABS, load_articles, topic
from web.reader import article_page, overview
from web.reviews import review_page

OUT = Path('docs')
WEB = Path('web')


def fingerprint(filename, content):
    data = content.encode()
    tag = hashlib.sha256(data).hexdigest()[:16]
    name = Path(filename)
    url = f'assets/{name.stem}-{tag}{name.suffix}'
    (OUT / url).write_bytes(data)
    return url


def resources(search):
    """A release uses immutable URLs so stale CSS cannot mix with a new palette."""
    (OUT / 'assets').mkdir(exist_ok=True)
    text = 'window.notesIndex=' + json.dumps(search,ensure_ascii=False,separators=(',',':')) + ';\n'
    css = '\n'.join((WEB / f'{s}.css').read_text() for s in ('theme','layout','reading','review'))
    icon = LOGO.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ')
    icon = icon.replace('currentColor','#086b5d').replace('var(--paper)','#fff')
    refs = {'search.js':fingerprint('search.js',text), 'site.css':fingerprint('site.css',css),
            'book.svg':fingerprint('book.svg',icon)}
    for name, text in playground.assets():
        refs[name] = fingerprint(name, text)
    for filename in ['theme.js','site.js','quiz.js','order.js','ch4.js','ch56.js','labs.js']:
        src=WEB/filename
        refs[filename] = fingerprint(filename, (src if src.exists() else OUT/filename).read_text())
    # Clean only our own unmodified generated files. Other files are never removed.
    for f in (OUT/'assets').iterdir():
        if f'assets/{f.name}' in refs.values() or not f.is_file():
            continue
        stem,_,tag=f.stem.rpartition('-')
        if stem+f.suffix in refs and tag == hashlib.sha256(f.read_bytes()).hexdigest()[:16]:
            f.unlink()
    return refs


def build():
    articles = load_articles()
    pages = {
        'index.html': hubs.landing(articles),
        'cpp-concurrency.html': hubs.series(articles),
        'topics.html': hubs.directory(articles),
        'labs.html': hubs.labs(),
        'review.html': hubs.reviews(),
        'system-design-lab.html': playground.workspace(),
        'system-design-research.html': playground.research(),
    }
    search = [
        ['system-design-lab.html', '系统设计实验室', '系统设计 · 互动实验',
         'System Design Playground 架构 负载测试 故障恢复 QPS RPS P95 数据库 MySQL PostgreSQL SQLite ObjectDB MongoDB Cassandra DynamoDB Redis Memcached CDN 消息队列 Kafka RabbitMQ Pub/Sub SQS 流处理 Flink Spark S3 MinIO ClickHouse Elasticsearch'],
        ['system-design-research.html', '40 篇架构案例与模拟方法', '系统设计 · 研究笔记',
         '模型依据 延迟 容量估算 校准 排队 事件模拟 吞吐 扇出 论文 失效恢复'],
        ['topics.html', 'C++ 并发编程专题目录', '全部专题', '按章节 主题分类 速查'],
        ['labs.html', '实验室与 C++ 示例源码', '动手推演', '下载 运行 示例代码'],
        ['review.html', '章节自测', '复习进度', '自查 面试 试题'],
        ['review.html#incident', '订单 O-1042 · 145 股报警日志', '跨章复盘', '回报 诊断 延迟 E18'],
        ['23.html#hierarchy', 'hierarchical_mutex 怎样拦住反序加锁？', '第三章 · 读者笔记', '层级锁 锁层级 C++17 实现 try_lock thread_local'],
        ['24.html#local-mutex', '能把局部互斥量交给另一个线程吗？', '第三章 · 读者笔记',
         '互斥量寿命 生命周期 std::defer_lock join detach', '局部 mutex 要活多久？先解锁再 join 的原因'],
        ['24.html#one-slot', '用条件变量或 std::binary_semaphore 交接数据', '第三章 · 读者笔记', '单格缓冲区 二元信号量 condition_variable 生产者 消费者'],
    ]
    architecture.publish(pages,search)
    for slug,g in GUIDES.items():
        pages[slug+'.html'] = hubs.guide_page(slug)
        search.append([slug+'.html',g.title, '分类 · '+g.label,g.intro])
    search.append(['cpp-concurrency.html#case','订单 O-1042 · 迟到的撤单确认','C++ 并发编程','订单推演 撤单超时 回报 R1'])
    for n,ch in CHAPTERS.items():
        material = {0:overview(n), **articles[n]}
        if n == 3:
            p=Path('supplement.md')
            head, text=p.read_text().split('\n',1)
            material[-1]=Article(head[2:],'线程归属、并发栈与成交回报',text,p)
        for i,article in material.items():
            url = f'chapter{n}.html' if i==0 else topic(n,max(i,0))
            doc, terms = article_page(n,i,article,articles)
            pages[url] = doc
            kind = '章节导读' if i==0 else '工程补充' if i<0 else f'专题 {i:02}'
            caption = f'{ch.name} · {kind}'
            # Keep body text searchable locally, but never include quiz answers.
            search.append([url,article.title,caption,terms,article.subtitle or ch.question])
        review = f'chapter{n}-review.html'
        pages[review] = review_page(n,articles)
        search.append([review,ch.name+'自测 · '+ch.title,'30 题 · 模拟面试','复习 进度 面试'])
    for n,i,anchor,title,task in LABS:
        search.append([topic(n,i)+'#'+anchor,title,CHAPTERS[n].name+' · 互动实验',task])
    refs=resources(search)
    for url,doc in pages.items():
        html=re.sub(r'@([\w.-]+\.(?:css|js|svg))@',lambda m:refs[m[1]],doc)
        (OUT/url).write_text(with_bookmarks(url,html))
    print(f'Built {len(pages)} pages, {sum(map(len,articles.values()))} topics, {len(search)} search entries.')


if __name__ == '__main__':
    build()
