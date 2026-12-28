"""Keep links shared before the reading routes were introduced."""
import re


ALIASES = {
    # The old landing page repeated some ids. Match the first occurrence,
    # as a browser did when opening a bookmark.
    'index.html': {
        'group-01':'ch6-01', 'group-03':'ch6-03', 'group-06':'ch6-06',
        'group-05':'ch5-05', 'group-07':'ch5-07',
        'group-10':'ch3-10', 'group-15':'ch3-15', 'group-19':'ch3-19',
    },
    'chapter3.html': {'323-为什么栈的每个函数都加锁仍然不够':'323-把先查再改合并为一次决定'},
    'chapter4.html': {'一条消息走过四种等待':'从一条回报拆出四个问题'},
    'chapter6.html': {'三个可运行的-c17-实验':'四个可运行的-c17-实验'},
    '04.html': {'自测不能复制也不能移动怎么办':'不能复制也不能移动怎么办'},
    '20.html': {'先看一段历史':'如何从调用记录判断先后','回到第-1-页的栈':'再看栈和订单各自承诺了什么'},
    'ch4-07.html': {'445-等全部就绪when_all':'445-用-when_all-等全部就绪',
                    '446-等任一个就绪when_any':'446-用-when_any-等任一个就绪'},
    'ch5-04.html': {'一份可以安全持有的快照':'只拿一个地址谁保证旧版还在',
                    '指针算术按元素移动':'扩展--指针算术按元素移动',
                    '能把整个结构做成原子吗':'一次复制三个字段'},
}


def with_bookmarks(url, html):
    for old, new in ALIASES.get(url, {}).items():
        pattern = rf'(<(h[23]|div) id="{re.escape(new)}"[^>]*>)(.*?)(</\2>)'
        html, count = re.subn(pattern, lambda m: m[1]+f'<span id="{old}">{m[3]}</span>'+m[4], html)
        if count != 1:
            raise ValueError(f'Bookmark {url}#{old} needs a unique target ({new}).')
    return html
