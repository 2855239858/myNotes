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
        '两次撤单同时到达，怎样只接纳一次？',
        '把资格检查和登记待撤合成一次操作。写出数量不变量，标出锁的边界。',
        {1:'锁与接口设计', 5:'初始化、读写锁与锁选型', 10:'缓存、竞争与调度',
         15:'可扩展性与架构', 19:'正确性验证与诊断', 22:'面试练习'},
        {1:'找出必须一起保护的状态', 2:'选一把覆盖完整操作的锁', 3:'排除嵌套等待环', 20:'指出接纳请求的那一刻'}, 'lock'),
    4: Chapter('第四章', '并发操作的同步',
        '请求在 100 ms 超时，晚到 1 ms 的确认还有效吗？',
        '拆开本地等待和交易结果。让回报、超时、断线竞争一次完成权，给每条等待路径安排出口。',
        {1:'等待与唤醒', 3:'异步结果与截止时间', 6:'任务依赖与协作', 9:'回报与超时'},
        {1:'用谓词描述何时可以继续', 4:'让一个结果只兑现一次', 5:'共享同一个截止点', 9:'处理迟到的业务回报'}, 'clock'),
    5: Chapter('第五章', 'C++ 内存模型与原子操作',
        '明明只有 100 股，为什么监控读出了 145 股？',
        '给订单视图划分版本，证明发布和复用两个方向的先后关系。逐字段原子化仍可能读到混合版本。',
        {1:'内存位置与原子类型', 5:'同步关系与内存序', 7:'释放序列、栅栏与复用'},
        {1:'区分冲突与混合版本', 4:'一次取得整个订单视图', 5:'从写入画到读取', 9:'读完后再把槽位还给写者'}, 'atom'),
    6: Chapter('第六章', '用锁设计并发数据结构',
        '回报已经入队，为什么订单还在等待撤销？',
        '区分入队、领取、提交和查询。先证明单锁版本，再检查拆锁后的通知、跨桶快照和关停。',
        {1:'接口与异常安全', 3:'队列、拆锁与等待', 6:'查找表、快照与链表', 9:'工程验收'},
        {1:'规定一次操作的边界', 3:'让队列可以排空', 5:'堵住检查与入睡的空隙',
         6:'在订单表中核验并提交 R1', 7:'验证多个分片的一致视图', 9:'核对记录与关停路径'}, 'layers'),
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
        '从语言规则走到一个能测试的订单处理服务。现有笔记集中在并发编程，可按书中章节学习，也可以从具体问题查起。', (
        ('cpp-concurrency.html', '并发编程', '跟随订单 O-1042，从业务不变量一路读到并发容器。'),
        ('04.html', '移动语义与返回值优化', '返回 unique_lock 时，为何显式 move 可能阻止 NRVO？'),
        ('05.html', '对象初始化与异常', '初始化第一次失败，谁能再试？'),
        ('ch5-04.html', '所有权与对象寿命', '读取指针只拿到了地址，读者如何保留一个版本？')),
        children=(('cpp-concurrency','并发编程'),), section='专题与语言细节'),
    'system-design': Guide('系统设计', 'System Design', 'network',
        '一条撤单请求经过网关、订单线程和查询服务。沿这条路径分清谁负责状态、失败怎样恢复，以及何时值得分片。', (
        ('system-design-lab.html', '系统设计实验室', '拖放服务、缓存和数据库，注入流量高峰或组件故障，找出吞吐和延迟的瓶颈。'),
        ('system-design-cases.html', '系统设计面试案例', '按 System Design Interview 两卷的目录打开完整示例、练习和延伸追问。'),
        ('system-design-components.html', '38 篇组件笔记', '沿六条路线看懂一次请求怎样运行。每篇有两轮面试追问，可以先预测结果，再打开实验验证。'),
        ('system-design-lab.html?interview=library', '系统设计面试练习', '31 道题各有三档难度。搭建多条业务流，用常态、高峰和故障比较交付质量与资源成本。'),
        ('system-design-research.html', '40 篇架构案例与模拟方法', '对照工程案例、论文与测量条件，了解容量估计的依据和边界。'),
        ('supplement.html#route', '先决定状态归谁', '单笔订单和整本撮合簿的串行化边界不同。先画清哪个组件拥有写权限。'),
        ('ch4-09.html', '给失败定义可解释的结果', '等待超时后，调用方能知道什么？让迟到的确认仍有归属，避免盲目重试。'),
        ('ch6-07.html', '把一致性写进查询接口', '单键读取、近似巡检和全局对账各自要付出什么代价？'),
        ('16.html#lab', '估计单机加核的收益', '固定一批订单重放，调节串行比例与每核开销，估算加到多少核后耗时反而增加。')),
        children=(('system-design-cases','两卷案例'),('system-design-components','组件笔记')),
        section='架构实验与并发笔记'),
    'streaming-systems': Guide('流式系统', 'Streaming Systems', 'stream',
        '把成交和撤单回报看作一串事件。从单机队列出发，追踪它们在哪里积压、如何保持同一订单的顺序，以及怎样停机才不丢已接收的工作。', (
        ('system-design-lab.html?example=stream', '动手搭建实时数据管道', '调整 Kafka 分区、消费者与 Flink 并行度，跟踪输入、积压和排空时间。'),
        ('ch6-03.html', '入口过快时，谁来减速？', '让队列有界，区分生产者等待空间和消费者等待数据的两种条件。'),
        ('17.html', '按键分区能保证哪种顺序？', '同一键交给同一写者，另行处理网络乱序和分区迁移。'),
        ('ch4-06.html', '在阶段之间传递消息', '沿着生产、处理和汇总的路径，明确每一步转移的所有权。'),
        ('ch6-09.html', '怎样证明已接收的数据没有丢？', '按 ID 检查遗漏、重复和顺序。进程内排空并不保证宕机后的持久交付。')),
        section='管道实验与并发笔记'),
}

# Chapter, article (0 for the engineering supplement), fragment, learning task.
LABS = (
    (3, 0, 'stack', '交错执行两次出栈', '切换到 try_pop，观察两个消费者分别拿到什么。'),
    (3, 10, 'lab', '缓存行的读写权', '让两个核心依次读写，追踪缓存行何时失效。'),
    (3, 11, 'lab', '伪共享与布局', '模拟交替写入，对比同一行与分开存放。'),
    (3, 16, 'lab', 'Amdahl 加速比', '调节核心数、串行比例与开销，找出扩容拐点。'),
    (4, 1, 'waitlab', '条件变量唤醒', '切换谓词、绕过锁和两个消费者三种交错。'),
    (4, 5, 'budgetlab', '超时预算', '比较每次重置等待与共用截止点的耗时。'),
    (5, 5, 'publish', '发布与读取', '拆掉同步链的一端，辨认旧值和未定义行为。'),
    (5, 6, 'buffer', '两次读取都为零', '切换内存序，查看四种结果是否允许。'),
    (6, 5, 'wake', '漏通知的窗口', '在检查和等待之间插入一次通知，再尝试修复。'),
    (6, 7, 'snapshot', '跨桶转账快照', '改变加锁范围，解释 100 为何变成 0 或 200。'),
)

SOURCES = {
    3: [('chapter3-examples', '共享状态、互斥与异常'), ('order-demo', 'O-1042 与迟到回报')],
    4: [('ch4-sync', '等待与异步结果'), ('ch4-replies', '三条路径争夺完成权'), ('ch4-phases', '阶段同步与汇总')],
    5: [('ch5-high', 'CAS 更新最高价'), ('ch5-batch', '释放序列与批量领取'), ('ch5-slot', '单槽双向交接')],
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
