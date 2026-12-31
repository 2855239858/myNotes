"""Run at the project root with Python 3.11+. No network or third-party libraries."""
from collections import Counter
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import sys
import tomllib
from urllib.parse import unquote, urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from web.library import CHAPTERS, LABS, SOURCES, load_articles, topic
from web.bookmarks import ALIASES
from web import architecture


OUT = Path('docs')


class Page(HTMLParser):
    def __init__(self, doc):
        super().__init__()
        self.ids, self.refs, self.classes, self.tags = set(), [], Counter(), Counter()
        self.styles, self.scripts, self.checks, self.index = [], [], 0, None
        self.doc = doc
        raw = doc.read_text()
        assert not re.search(r'@[\w.-]+\.(?:css|js)@|<!-- (?:demo-|lab |stack-lab )', raw), doc
        self.feed(raw)
        self.close()
        assert self.tags['h1'] == self.tags['main'] == self.tags['title'] == 1, doc
        assert self.index and self.classes['theme-picker'] == 1, doc
        assert self.styles[0].startswith('assets/site-') and self.scripts[0].startswith('assets/theme-'), doc
        extra = {'system-design-lab.html': 'studio', 'system-design-research.html': 'research'}.get(doc.name)
        assert len(self.styles) == (2 if extra else 1), doc
        if extra:
            assert self.styles[1].startswith(f'assets/{extra}-'), doc
        for url in self.scripts + self.styles + [self.index]:
            match = re.fullmatch(r'assets/[\w-]+-([0-9a-f]{16})\.(?:css|js)', url)
            assert match and sha256((OUT / url).read_bytes()).hexdigest()[:16] == match[1], (doc, url)

    def handle_starttag(self, tag, attributes):
        a = dict(attributes)
        self.tags[tag] += 1
        self.classes.update(a.get('class', '').split())
        if 'id' in a:
            assert a['id'] not in self.ids, ('duplicate id', self.doc, a['id'])
            self.ids.add(a['id'])
        for key in ('href','src','data-search'):
            if key in a:
                self.refs.append(a[key])
        if tag == 'link' and a.get('rel') == 'stylesheet':
            self.styles.append(a['href'])
        if tag == 'script' and 'src' in a:
            self.scripts.append(a['src'])
        if 'data-search' in a:
            self.index = a['data-search']
        if tag == 'input' and a.get('type') == 'checkbox':
            self.checks += 1
        if 'data-key' in a:
            self.key = a['data-key']


def check_system_design(docs, entries):
    a = architecture
    guide, menu = docs[a.BOOK], docs[a.INDEX]
    posts = {a.post_link(k) for k in a.TITLES}
    assert posts == {p for p in docs if p.startswith('design-')}
    assert len(posts) == menu.classes['sd-post-card'] == 38
    assert posts <= set(menu.refs)
    route_ids = [name for name, _, _ in a.PATHS]
    routes = [key for _, _, steps in a.PATHS for key, _ in steps]
    assert len(set(route_ids)) == menu.classes['sd-path'] == len(a.PATHS)
    assert {'path-'+name for name in route_ids} | {'paths','components'} <= menu.ids
    assert len(routes) == len(set(routes)) == len(posts) and set(routes) == set(a.TITLES)
    assert a.OBSERVATIONS.keys() == a.TITLES.keys()
    assert len({row['question'] for row in a.OBSERVATIONS.values()}) == len(posts)
    assert len(a.GROUPS) == 9 and set(a.GROUPS) <= menu.ids
    chapters = [f'v{vol}-{i}' for vol, count in [(1, 16), (2, 13)]
                for i in range(1, count + 1)]
    assert [a.jump(c) for c in a.SYLLABUS] == chapters
    assert guide.classes['sd-chapter'] == len(chapters) and set(chapters) <= guide.ids
    assert {a.BOOK+'#'+c for c in chapters} <= {row[0] for row in entries}
    main = [s['id'] for s in a.SYLLABUS if s['id']]
    supplements = [s['extra'] for s in a.SYLLABUS if s.get('extra')]
    assert len(main) == 26 and len(supplements) == 5
    assert len(a.QUESTIONS) == 31 and set(main+supplements) == set(a.QUESTIONS)
    assert {c['no'] for c in a.SYLLABUS if not c['id']} == {2, 3, 16}
    for field in ('ask', 'answer', 'architecture', 'verify'):
        assert len({c[field] for c in a.SYLLABUS}) == len(chapters)
    for q in a.QUESTIONS:
        assert a.LAB+'?example=study-'+q in guide.refs, q
        assert a.LAB+'?interview='+q in guide.refs, q
    cards = a.cards()
    prompts = set()
    for k in a.TITLES:
        path = a.post_link(k)
        p = docs[path]
        assert p.classes['sd-article'] == 1 and p.tags['h2'] >= 5 and 'practice' in p.ids, k
        raw = p.doc.read_text(encoding='utf8')
        assert {'walkthrough','interview','round-1','round-2'} <= p.ids, k
        assert p.classes['sd-walk'] == p.classes['sd-prediction'] == 1, k
        assert p.classes['sd-round'] == 2 and p.refs.count('#interview') >= 2, k
        assert not re.search(r'<!-- /?(journey|oral|follow)|\{#[^}]+\}</h2>', raw), k
        qs = re.findall(r'<h3 id="round-\d">(.+?)</h3>', raw)
        assert len(qs) == 2 and not set(qs).intersection(prompts), k
        prompts.update(qs)
        name, _, steps, index = a.PATH_BY_KEY[k]
        assert a.INDEX+'#path-'+name in p.refs
        if index + 1 < len(steps):
            assert a.post_link(steps[index+1][0]) in p.refs
        assert a.prediction(k) in raw and a.OBSERVATIONS[k]['question'].endswith('？'), k
        assert a.LAB+'?experiment='+k in p.refs, k
        for topic_name in ('architect', 'oral', 'measure'):
            assert any(r.startswith(a.LAB+'?compare='+k+',') and r.endswith('&experiment='+k+'&topic='+topic_name)
                       for r in p.refs), (k, topic_name)
        sources = {r for r in p.refs if r.startswith('https://')}
        assert len(sources) >= 4 and any(urlsplit(r).hostname == 'leetcode.com' for r in sources), k
        evidence = cards[k]['evidence']
        assert evidence['url'] in sources and evidence['role'] and evidence['summary'], k
        assert a.INDEX in p.refs and a.BOOK in p.refs
        assert any(row[0] == path and a.TITLES[k] in row[3] for row in entries), k
    assert len(prompts) == 2*len(posts)


def main():
    docs = {f.name: Page(f) for f in OUT.glob('*.html')}
    assert (OUT / 'CNAME').read_text().strip() == 'notes.yunchuan.dev'
    assert len({d.index for d in docs.values()}) == len({d.styles[0] for d in docs.values()}) == 1
    pages = load_articles()
    assert docs['topics.html'].classes['topic'] == sum(map(len, pages.values()))
    assert docs['topics.html'].classes['route-badge'] == sum(len(c.path) for c in CHAPTERS.values())
    for n, ch in CHAPTERS.items():
        overview = docs[f'chapter{n}.html']
        assert overview.classes['topic'] == len(pages[n])
        assert {topic(n,i) for i in ch.path} <= set(overview.refs)
        quiz = docs[f'chapter{n}-review.html']
        assert quiz.checks == quiz.classes['answer'] == quiz.tags['article'] == 30, n
        assert quiz.key == f'yunchuan.cxx.ch{n}.v1'
        assert {f'question-{i:02}' for i in range(1,31)} <= quiz.ids
    for page, aliases in ALIASES.items():
        assert set(aliases) | set(aliases.values()) <= docs[page].ids, page

    seen, pending = set(), ['index.html']
    while pending:
        page = pending.pop()
        if page in seen:
            continue
        seen.add(page)
        for ref in docs[page].refs:
            url = urlsplit(ref)
            if url.scheme or url.netloc:
                assert url.scheme in ('https','http','mailto'), (page,ref)
                continue
            target = unquote(url.path) or page
            assert not target.startswith(('/', '../')) and (OUT / target).is_file(), (page,ref)
            if url.fragment:
                assert unquote(url.fragment) in docs[target].ids, (page,ref)
            if target in docs:
                pending.append(target)
    assert seen == docs.keys(), ('unreachable', docs.keys()-seen)

    index = (OUT / docs['index.html'].index).read_text()
    assert index.startswith('window.notesIndex=')
    entries = json.loads(index.removeprefix('window.notesIndex=').rstrip(';\n'))
    assert len({row[0] for row in entries}) == len(entries)
    check_system_design(docs, entries)
    for url, title, caption, body, *extra in entries:
        name, _, fragment = url.partition('#')
        assert name in docs and (not fragment or fragment in docs[name].ids), url
        assert '-review.html' not in name or len(body) < 100
    assert set(docs) - {row[0].split('#')[0] for row in entries} == {'index.html'}
    for n, i, anchor, *_ in LABS:
        assert topic(n,i)+'#'+anchor in docs['labs.html'].refs
    sources = {name+'.cpp' for group in SOURCES.values() for name,_ in group}
    assert sources == {p.name for p in OUT.glob('*.cpp')}
    assert sources <= set(docs['labs.html'].refs)
    roles = set()
    for role in Path('.codex/agents').glob('*.toml'):
        spec = tomllib.loads(role.read_text())
        assert spec['name'] == role.stem and spec['description'] and spec['developer_instructions']
        roles.add(spec['name'])
    assert {'author','researcher','content_reviewer','technical_reviewer','reading_reviewer'} <= roles
    print(f'{len(seen)} pages reachable, {sum(len(d.refs) for d in docs.values())} references, '
          f'{len(entries)} search entries, {len(LABS)} labs, {len(sources)} downloads, {len(roles)} roles.')


if __name__ == '__main__':
    main()
