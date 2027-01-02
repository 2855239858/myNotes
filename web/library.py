"""Editorial map. Old article numbers and URLs are permanent, not reading priorities."""
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Chapter:
    name: str
    title: str
    question: str
    takeaway: str
    groups: dict[int, str]
    path: dict[int, str]  # A short route through the existing, numbered catalogue.
    icon: str


CHAPTERS = {
    3: Chapter('第三章', '在线程间共享数据',
        '同一笔撤单来了两次，怎样只发出一条指令？',
        '两个线程都查到订单可以撤销。看看它们在哪一步会做出同一个决定，再把检查和登记放到同一把锁里。',
        {1:'锁与接口设计', 5:'初始化、读写锁与锁选型', 10:'缓存、竞争与调度',
         15:'可扩展性与架构', 19:'正确性验证与诊断', 22:'面试练习', 23:'读者笔记'},
        {1:'找出两次调用之间的空隙', 2:'让锁从检查一直管到登记', 3:'看看两把锁会不会互相等', 20:'判断哪一次请求应该成功'}, 'lock'),
    4: Chapter('第四章', '并发操作的同步',
        '请求在 100 ms 超时，晚到 1 ms 的确认还有效吗？',
        '调用者已经等到超时，订单还在等交易场所的答复。让我们分别看看，这两次等待各在什么时候结束。',
        {1:'等待与唤醒', 3:'异步结果与截止时间', 6:'任务依赖与协作', 9:'回报与超时'},
        {1:'醒来后再查一次条件', 4:'把答复交给等它的人', 5:'算一算还剩多少时间', 9:'处理晚到的撤单确认'}, 'clock'),
    5: Chapter('第五章', 'C++ 内存模型与原子操作',
        '明明只有 100 股，为什么监控读出了 145 股？',
        '每一列都读对了，怎么还会多算 45 股？看看监控程序读到了哪两个版本，再试着一次拿到整张订单。',
        {1:'内存位置与原子类型', 5:'同步关系与内存序', 7:'释放序列、栅栏与复用'},
        {1:'看看两个字段会不会互相干扰', 4:'一次读出完整的一版订单', 5:'找出什么时候能读价格', 9:'确定什么时候能覆盖旧数据'}, 'atom'),
    6: Chapter('第六章', '用锁设计并发数据结构',
        '撤单确认都进了队列，怎么查起来还是待撤？',
        '从队列里找出那条迟到的确认。沿途查清工作线程何时醒来、订单何时更新，以及服务停机前还有哪些消息没处理完。',
        {1:'接口与异常安全', 3:'队列、拆锁与等待', 6:'查找表、快照与链表', 9:'并发测试与性能'},
        {1:'把判断和更新合为一步', 3:'关闭后取完剩余消息', 5:'找出错过通知的那一刻',
         6:'认出同一份撤单确认', 7:'读出同一时刻的账户余额', 9:'检查顺序、异常和停机'}, 'layers'),
}

# Ordered categories. A guide can reuse existing notes without duplicating them.
@dataclass(frozen=True)
class Guide:
    title: str
    label: str
    icon: str
    intro: str
    readings: tuple[tuple[str, str, str], ...]
    children: tuple[tuple[str, str], ...] = ()
    section: str = '关联阅读 · 选自 C++ 并发编程'


GUIDES = {
    'cpp': Guide('C++', '语言与工程', 'code',
        '程序跑了一万次都没出错，能说明它是线程安全的吗？从一笔重复的撤单开始，逐步看清 C++ 提供的保证，也可以直接查下面的语言细节。', (
        ('cpp-concurrency.html', '并发编程', '跟着订单 O-1042，看看两个线程怎样一起改订单，监控程序又怎样读到完整的结果。'),
        ('04.html', '移动语义与返回值优化', '返回 unique_lock 时，为什么多写一个 move 反而可能妨碍编译器优化？'),
        ('05.html', '对象初始化与异常', '初始化第一次失败，谁能再试？'),
        ('ch5-04.html', '所有权与对象寿命', '刚读到指针，另一个线程就换了数据。原来的对象还在吗？')),
        children=(('cpp-concurrency','并发编程'),), section='专题与语言细节'),
    'system-design': Guide('系统设计', 'System Design', 'network',
        '一条撤单请求经过网关、订单线程和查询服务。沿这条路径分清谁负责状态、失败怎样恢复，以及何时值得分片。', (
        ('system-design-lab.html', '系统设计实验室', '拖放服务、缓存和数据库，注入流量高峰或组件故障，找出吞吐和延迟的瓶颈。'),
        ('system-design-cases.html', '系统设计面试案例', '按 System Design Interview 两卷的目录打开完整示例、练习和延伸追问。'),
        ('system-design-components.html', '38 篇组件笔记', '沿六条路线看懂一次请求怎样运行。每篇有两轮面试追问，可以先预测结果，再打开实验验证。'),
        ('system-design-lab.html?interview=library', '系统设计面试练习', '31 道题各有三档难度。搭建多条业务流，用常态、高峰和故障比较交付质量与资源成本。'),
        ('system-design-research.html', '40 篇架构案例与模拟方法', '对照工程案例、论文与测量条件，了解容量估计的依据和边界。'),
        ('supplement.html#route', '按订单号分，还是按品种分？', '更新一张订单和维护整本撮合簿，各有哪些操作得交给同一个线程？'),
        ('ch4-09.html', '超时后该不该重试？', '本地已经超时，远端可能已经办成。下一份确认来了，怎样认出它属于哪次请求？'),
        ('ch6-07.html', '查一个账户和全表对账', '每次都能查到正确余额，为什么汇总时还是会多出 100 元？'),
        ('16.html#lab', '估计单机加核的收益', '固定一批订单重放，调节串行比例与每核开销，估算加到多少核后耗时反而增加。')),
        children=(('system-design-cases','两卷案例'),('system-design-components','组件笔记')),
        section='架构实验与并发笔记'),
    'streaming-systems': Guide('流式系统', 'Streaming Systems', 'stream',
        '把成交和撤单回报看作一串事件。从单机队列出发，追踪它们在哪里积压、如何保持同一订单的顺序，以及怎样停机才不丢已接收的工作。', (
        ('system-design-lab.html?example=stream', '动手搭建实时数据管道', '调整 Kafka 分区、消费者与 Flink 并行度，跟踪输入、积压和排空时间。'),
        ('ch6-03.html', '消息来得太快，谁该等？', '队列排满了，生产者要等空位。要是服务这时准备停机，谁来叫醒它？'),
        ('17.html', '按键分区能保证哪种顺序？', '同一笔订单交给同一线程，遇到乱序消息和扩容时还要处理什么？'),
        ('ch4-06.html', '用消息安排工作', '从取款机到交易网关，看看上一次请求的答复为什么会交到下一个人手上。'),
        ('ch6-09.html', '怎样检查收到的消息有没有丢？', '按编号核对重复、遗漏和先后次序。重启后要能继续处理，还得保留哪些记录？')),
        section='管道实验与并发笔记'),
}

# Chapter, article (0 for the engineering supplement), fragment, learning task.
LABS = (
    (3, 0, 'stack', '两个人取走了同一个任务', '先试试分开调用 top 和 pop，再用一次 try_pop 取走。'),
    (3, 10, 'lab', '缓存行的读写权', '让两个核心依次读写，追踪缓存行何时失效。'),
    (3, 11, 'lab', '伪共享与布局', '各写各的计数器，为什么两个核心还得轮流等？'),
    (3, 16, 'lab', 'Amdahl 加速比', '同一批工作从 4 核换到 64 核，能省下多少秒？'),
    (4, 1, 'waitlab', '条件变量唤醒', '只有一条新消息，却叫醒了两个人，接下来会怎样？'),
    (4, 5, 'budgetlab', '等待超时', '说好只等 100 ms，怎么一不小心就等了 175 ms？'),
    (5, 5, 'publish', '发布与读取', '标志已经变成真，读价格时还能看到旧值吗？'),
    (5, 6, 'buffer', '两次读取都为零', '切换内存序，查看四种结果是否允许。'),
    (6, 5, 'wake', '漏通知的窗口', '把通知安排在判空和睡下之间，看看消费者为什么没醒。'),
    (6, 7, 'snapshot', '跨桶转账快照', '换个查余额的顺序，同一笔 100 元怎么变成了 0 元或 200 元？'),
)

SOURCES = {
    3: [('chapter3-examples', '共享状态、互斥与异常'), ('order-demo', 'O-1042 与迟到回报'),
        ('ch3-hierarchy', '层级锁如何发现反序加锁'),
        ('ch3-handoff', '跨线程传递任务与互斥量的寿命'),
        ('ch3-slot', '同一个缓冲区，用条件变量或信号量交接')],
    4: [('ch4-sync', '等待与异步结果'), ('ch4-replies', '回报与超时，谁先写下结果？'), ('ch4-phases', '等三个人到齐再汇总')],
    5: [('ch5-high', 'CAS 更新最高价'), ('ch5-batch', '两人分 4,096 份任务'), ('ch5-slot', '一个位置传十万笔报价')],
    6: [('ch6-bounded', '可关闭的有界队列'), ('ch6-split', '头尾拆锁与通知'), ('ch6-table', '跨桶转账和快照'), ('ch6-list', '逐节点加锁与异常')],
}


def folder(n):
    return Path('notes' if n == 3 else f'chapter{n}')


def topic(n, i):
    if not i:
        return 'supplement.html'
    return f'{i:02}.html' if n == 3 else f'ch{n}-{i:02}.html'


@dataclass(frozen=True)
class Article:
    title: str
    subtitle: str
    body: str
    source: Path


def load_articles():
    articles = {}
    for n, ch in CHAPTERS.items():
        contents = {}
        for path in sorted(folder(n).glob('[0-9][0-9].md')):
            i = int(path.stem)
            title, sub, body = path.read_text().split('\n', 2)
            assert title.startswith('# ') and i == len(contents)+1, path
            contents[i] = Article(title[2:], sub, body.partition('<!-- nav -->')[0].strip(), path)
        assert ch.groups.keys() <= contents.keys() and ch.path.keys() <= contents.keys()
        articles[n] = contents
    return articles
