# myNotes · 云川的工程笔记

[打开笔记库](https://notes.yunchuan.dev/) · [全部专题](https://notes.yunchuan.dev/topics.html) · [实验室与源码](https://notes.yunchuan.dev/labs.html) · [章节自测](https://notes.yunchuan.dev/review.html)

## C++ / 并发编程

客户想买 100 股，已经成交 40 股。他点了撤单，等了 100 ms，只等到一句“请求超时”。又过了 1 ms，网关收到交易所的确认，撤掉了 45 股。剩下的 15 股去了哪里？

可以先[跟着这张订单走一遍](https://notes.yunchuan.dev/cpp-concurrency.html#case)。每到一个时间点，试着回答两个问题。客户现在知道什么？交易所还可能让多少股成交？《C++ Concurrency in Action》第二版第三至六章的笔记都会用到这个例子。

如果正好在查一段代码，也可以从手里的问题开始。比如[每个函数都加了锁，怎么还会出错](notes/01.md)，[等 100 ms 怎么会等成 175 ms](chapter4/05.md)，或是[看见 ready 以后能不能读数据](chapter5/05.md)。

| 原稿 | 本章要回答的问题 | 阅读与练习 |
| --- | --- | --- |
| [第三章 · 共享数据](chapter3.md) | 两个线程都查到可以撤，如何只发一条指令？ | [导读](https://notes.yunchuan.dev/chapter3.html) · [自测](https://notes.yunchuan.dev/chapter3-review.html) |
| [第四章 · 同步](chapter4/README.md) | 本地已经超时，晚到的确认还要处理吗？ | [导读](https://notes.yunchuan.dev/chapter4.html) · [自测](https://notes.yunchuan.dev/chapter4-review.html) |
| [第五章 · 内存模型](chapter5/README.md) | 各字段都用原子变量，为什么监控还能读出 145 股？ | [导读](https://notes.yunchuan.dev/chapter5.html) · [自测](https://notes.yunchuan.dev/chapter5-review.html) |
| [第六章 · 并发数据结构](chapter6/README.md) | 确认已经入队，为什么客服仍然看到待撤？ | [导读](https://notes.yunchuan.dev/chapter6.html) · [自测](https://notes.yunchuan.dev/chapter6-review.html) |

[跨章复盘 · 145 股报警日志](https://notes.yunchuan.dev/review.html#incident) · [第三章工程补充](supplement.md) · [订单断言测试](docs/order-demo.cpp) · [互斥与线程安全示例](docs/chapter3-examples.cpp)

按 `/` 或 `Ctrl/⌘ K` 搜索标题和正文。阅读主题、上次阅读的文章与自测进度保存在当前浏览器。可直接分享文章或小节地址。

<details>
<summary>第三章 · 24 篇专题目录</summary>

示例默认使用 C++17，部分片段省略头文件和业务定义。

### 锁与接口设计

1. [一把锁保护什么？](notes/01.md) — §3.2.1–3.2.3 · Mutex、RAII 与接口设计
2. [选用锁管理器](notes/02.md) — §3.2.1、3.2.6、3.2.8 · RAII 与临界区 · lock_guard / unique_lock / scoped_lock
3. [死锁与多锁算法](notes/03.md) — §3.2.4–3.2.5 · Deadlock
4. [跨作用域传锁与 NRVO](notes/04.md) — §3.2.7 · Transferring mutex ownership between scopes

### 初始化、读写锁与锁选型

5. [线程安全的延迟初始化](notes/05.md) — §3.3.1 · Thread-safe initialization
6. [读写锁与缓存更新](notes/06.md) — §3.3.2 · Protecting rarely updated data structures
7. [不可变快照](notes/07.md) — §3.3.2 工程扩展 · Immutable snapshot / C++20
8. [递归锁与不变量](notes/08.md) — §3.3.3 · Recursive locking
9. [Mutex 与锁管理器速查](notes/09.md) — 第三章复习 · C++11–20

### 缓存、锁竞争与线程调度

10. [缓存一致性与 MESI](notes/10.md) — 硬件原理 · Cache coherence
11. [缓存行争用与伪共享](notes/11.md) — 硬件原理 · Cache line bouncing / False sharing
12. [Linux mutex 如何等待](notes/12.md) — 操作系统 · Futex / Fast path / Slow path
13. [自旋锁的成本](notes/13.md) — 操作系统 · Spinlock / TAS / TTAS
14. [优先级反转与锁队列](notes/14.md) — 线程调度 · Priority inversion / Lock convoy

### 可扩展性与并发架构

15. [线程安全与可扩展性](notes/15.md) — 性能分析 · Throughput / Latency / Scalability
16. [Amdahl 定律实验室](notes/16.md) — 交互实验 · 固定工作量下的加速比与并行效率
17. [分片锁与线程封闭](notes/17.md) — 架构设计 · Lock striping / Thread confinement
18. [RCU 与安全回收](notes/18.md) — 架构设计 · Read-Copy-Update

### 正确性验证、诊断与自测

19. [如何证明 happens-before](notes/19.md) — 并发正确性 · Sequenced-before / Synchronizes-with
20. [线性一致性与接口设计](notes/20.md) — 并发正确性 · Linearizability
21. [用 TSan 和 perf 排查问题](notes/21.md) — 诊断工具 · 从可复现的数据竞争到缓存热点
22. [并发面试自测](notes/22.md) — 复习 · 先回答，再展开核对

### 读者笔记

23. [std::scoped_lock 换个顺序会死锁吗？](notes/23.md) — 双向转账中的死锁、活锁与饥饿 · [hierarchical_mutex 实现](notes/23.md#hierarchy)
24. [可以跨线程解锁吗？](notes/24.md) — std::unique_lock、defer_lock 与互斥量的寿命 · [单格缓冲区](notes/24.md#one-slot)

</details>

## 系统设计实验室

[打开画布](https://notes.yunchuan.dev/system-design-lab.html) · [从空白开始](https://notes.yunchuan.dev/system-design-lab.html?example=empty) · [40 篇架构案例与模拟方法](https://notes.yunchuan.dev/system-design-research.html#cases)

[两卷案例导读](https://notes.yunchuan.dev/system-design-cases.html)按《System Design Interview》的 29 章整理。25 个设计案例、百万用户扩容和 5 道配套题都有可运行示例。以酒店为例，可以[先看预订流程](https://notes.yunchuan.dev/system-design-lab.html?example=study-hotel)，也可以[只拿输入和交付点开始作答](https://notes.yunchuan.dev/system-design-lab.html?interview=hotel)。

[面试题库](https://notes.yunchuan.dev/system-design-lab.html?interview=library)的 31 题各有入门、进阶、挑战三档。每档有两张可试改的参考图，作答、估算和复盘分别保存在当前浏览器。[原单链路题库](https://notes.yunchuan.dev/system-design-lab.html?interview=library&tier=0)仍能读取旧进度。自由画布和示例图各自独立。

也可以[从空白画布搭建监控系统](https://notes.yunchuan.dev/system-design-lab.html?build=metrics&tier=1&plan=a)。按 E 再点触发方和接收方，点击紫色虚线可改条件、检查派发记录、暂停或删除。用「案例组件」逐项重建，或只取一个组件保留当前画布。详见[事件触发与从零搭建](https://notes.yunchuan.dev/system-design-research.html#event-method)。

第一次可以从[监控告警的进阶示例](https://notes.yunchuan.dev/system-design-lab.html?example=study-metrics&tier=2)开始。用「聚焦业务流」分开追踪采集、查询、评估、通知与归档。在「设计取舍」选择一个问题，预测结果，再比较两次模拟。展开目标样本，检查入口确认后还要等多久才能读到写入结果。点「A / B」比较不同部署在三轮测试中的首次通知、热数据和资源开销。

[独立练习](https://notes.yunchuan.dev/system-design-lab.html?interview=hotel&tier=3)先问需求、估算流量，再从交付端点或未连线的组件开始。评审会复测常态、高峰和故障，分别核对按时交付、先后关系、业务反例、故障恢复与资源效率。两种参考方案用于比较。评分规则、成本单位、模拟边界和可重复实验见[架构评审方法](https://notes.yunchuan.dev/system-design-research.html#architecture-model)。

[组件笔记](https://notes.yunchuan.dev/system-design-components.html)按六条阅读路线和九个技术类别整理了 38 篇文章。第一次接触这些技术，可以[从一次下单开始](https://notes.yunchuan.dev/system-design-components.html#path-request)，看看[手机怎么提交订单](https://notes.yunchuan.dev/design-http.html)、[两个人抢同一张票会发生什么](https://notes.yunchuan.dev/design-mysql.html)。每篇先走通一次完整流程，再改条件、算资源、追故障。面试前可以直接试答 [Kafka 两轮追问](https://notes.yunchuan.dev/design-kafka.html#interview)，或[预测一次缓存命中率下降的影响](https://notes.yunchuan.dev/design-redis.html#practice)，再打开画布核对。

选型时可以打开 [MySQL 和 PostgreSQL 的架构取舍](https://notes.yunchuan.dev/system-design-lab.html?compare=mysql,postgres&topic=architect)。同类组件的 76 种配对均可练习口述、查证原始资料和比较参数。公开面经来自候选人自述，本站题目、设定与参考解均为教学设计。

同样的流量高峰，扩容商品服务和减少全表扫描，哪一种更有效？打开[商品详情查询](https://notes.yunchuan.dev/system-design-lab.html?example=shop)，选 MySQL 的「参数对比」，把扫描从 3% 降到 1%。再把改动应用到画布，点「测容量」检查延迟与失败目标。

拖入组件，从输出圆点连到下游。可配置业务、并发、数据大小、流量、排队和故障，追踪单次请求，导入导出 JSON，或用逐秒 CSV 回放输入。计算在浏览器里完成。默认配置用于对比假设，部署前请用自己的测量校准。

| 想弄清什么 | 可直接操作的实验 |
| --- | --- |
| 不看提示能找到瓶颈吗？ | [独立练习](https://notes.yunchuan.dev/system-design-lab.html?example=shop&hints=off)时先记下判断。打开顶部「提醒」，点数字核对本轮数据，再点参数名定位设置。也可以在 [HPA 部署](https://notes.yunchuan.dev/system-design-lab.html?example=elastic&view=deploy&hints=on)里检查为什么放不下第 5 个 Pod。 |
| 两个系统的延迟相近，成本也一样吗？ | [MySQL 与 PostgreSQL](https://notes.yunchuan.dev/system-design-lab.html?example=shop&compare=mysql,postgres&trial=matched)比较相同点查下的磁盘读量。[Kafka 与 RabbitMQ](https://notes.yunchuan.dev/system-design-lab.html?example=order&compare=kafka,rabbit&trial=matched)比较三副本消息消费完的占用。 |
| 多个实例共享一台主机会怎样？ | 在[混部实验](https://notes.yunchuan.dev/system-design-lab.html?example=shared&view=deploy)中，观察 13 秒时的整机故障。拖出订单库再复测。 |
| 为什么扩容跟不上突发流量？ | 对照 [HPA 节点池](https://notes.yunchuan.dev/system-design-lab.html?example=elastic&view=overview)、[KEDA 消费积压](https://notes.yunchuan.dev/system-design-lab.html?example=queueScale&view=overview&lens=business)和[从零启动的托管环境](https://notes.yunchuan.dev/system-design-lab.html?example=functions&view=deploy)。 |
| 怎样核对假设和业务目标？ | 在总览设置目标，切换架构、用户和业务视角。查阅[技术来源](https://notes.yunchuan.dev/system-design-research.html#reference)与[实测校准](https://notes.yunchuan.dev/system-design-research.html#measurement)。 |

## 从其他主题切入

- [系统设计](https://notes.yunchuan.dev/system-design.html)沿着订单的归属、超时、查询一致性与扩容收益阅读。
- [流式系统](https://notes.yunchuan.dev/streaming-systems.html)关注队列背压、按键分区、消息交接和关停。

这两个入口都能进入实验室，也保留了并发笔记中的工程讨论。加入独立系列的方式见[编辑手册](editorial/README.md)。

## 本地验证

从仓库根目录运行。构建需要 Python 3.10+ 和 Pandoc 3，静态检查使用 Python 3.11+ 的 `tomllib`。发布目录为 `docs/`，自定义域名由 `docs/CNAME` 保留。

~~~sh
python3 -B build.py
python3 -B tests/check_site.py
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
~~~

检查网页交互用 Python Playwright 和 Chromium。示例测试需要支持 C++20 的 G++，可用 `CXX` 指定兼容的编译器。

~~~sh
python3 -m pip install playwright
python3 -m playwright install chromium
python3 -B tests/browser.py
python3 -B tests/playground_browser.py
python3 -B tests/deployment_browser.py
python3 -B tests/hints_browser.py
python3 -B tests/interview_browser.py
python3 -B tests/study_browser.py
python3 -B tests/architecture_browser.py
python3 -B tests/events_browser.py
python3 -B tests/examples.py
~~~

实验室模型测试使用 Node.js 20+，无需安装 npm 包。可分别运行 Node.js 和 SQLite 实测脚本。它们只在内存中处理合成数据，结果写到标准输出。组件、校准与验证方法见[实验室维护记录](editorial/system-design-lab.md)。

~~~sh
node --test tests/playground.test.cjs tests/deployment.test.cjs tests/diagnostics.test.cjs tests/interview.test.cjs tests/study.test.cjs tests/architecture.test.cjs tests/events.test.cjs
node tests/measure_service.cjs
python3 -B tests/measure_sqlite.py
~~~

[仓库协作说明](AGENTS.md) · [Codex 团队配置](.codex/agents) · [技术审校与复现方法](editorial/cpp-review.md)
