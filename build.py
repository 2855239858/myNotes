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
readme='# myNotes · 共享数据与同步\n\n[在线阅读](https://2855239858.github.io/myNotes/) · C++ Concurrency in Action 第二版，第三章。示例默认 C++17，片段省略部分头文件、业务类型和上下文。\n\n'
for i,f in enumerate(files,1):
    title,sub,body=pages[i]
    readme+=f'{i}. [{title}]({f}) — {sub}\n'
    nav=['[目录](../README.md)']
    if i>1: nav.insert(0,f'[← 上一篇]({files[i-2].name})')
    if i<len(files): nav.append(f'[下一篇 →]({files[i].name})')
    f.write_text(f'# {title}\n{sub}\n\n{body}\n\n<!-- nav -->\n\n'+' · '.join(nav)+'\n')
Path('README.md').write_text(readme+'\n## 更新网站\n\n修改 notes 中的 Markdown 后，使用 Python 3 和 Pandoc 运行 `python3 build.py`，将原稿与 docs 一起提交。\n')
for i,(title,sub,body) in enumerate(pages):
    if i:
        main=subprocess.check_output(['pandoc','-f','gfm','-t','html5','--wrap=none'],input=body,text=True)
        main=re.sub('<table.*?>','<div class="scroll"><table>',main).replace('</table>','</table></div>')
        main=re.sub('<colgroup>.*?</colgroup>','',main,flags=re.S)
        main+='<footer>'+a(i-1,'← '+('目录' if i==1 else pages[i-1][0]))+a((i+1)%len(pages),(pages[i+1][0] if i<len(files) else '回到目录')+' →')+'</footer>'
    else:
        main='<p>从栈里最后一个元素开始，看看互斥、所有权和对象生命周期如何影响并发程序。示例默认使用 C++17，片段省略部分头文件和业务定义。</p><p>'+a(1,'从头阅读 →')+'　'+a(9,'面试速查 ↗')+'</p>'
        for j,(t,s,_) in enumerate(pages[1:],1):
            if j in (1,5,9): main+='<h2>'+{1:'01　锁与接口设计',5:'02　共享数据的其他保护方式',9:'03　复习'}[j]+'</h2>'
            main+=a(j,f'<section><b>{j:02}</b><div>{t}<small>{s}</small></div>→</section>')
    label=f'CHAPTER 03　/　{i:02} OF 09' if i else 'READING NOTES　/　CHAPTER 03'
    (out/url(i)).write_text(f'''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>{title} · myNotes</title><link rel="stylesheet" href="style.css"><body>
<nav>{a(0,'myNotes　/　C++ 并发')}<span>{a(0,'目录')}　{a(9,'速查')}　<a href="https://github.com/2855239858/myNotes">GitHub ↗</a></span></nav>
<main><header><b>{label}</b><h1>{title}</h1><div>{sub}</div></header>{main}</main></body></html>''')
