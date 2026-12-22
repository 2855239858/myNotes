# myNotes · C++ Concurrency in Action 第二版

## [第六章 · 用锁设计并发数据结构](chapter6/README.md)

[在线精读](https://notes.yunchuan.dev/chapter6.html) · [30 题自测](https://notes.yunchuan.dev/chapter6-review.html)

## [第五章 · C++ 内存模型与原子操作](chapter5/README.md)

[在线精读](https://notes.yunchuan.dev/chapter5.html) · [30 题自测](https://notes.yunchuan.dev/chapter5-review.html)

## [第四章 · 并发操作的同步](chapter4/README.md)

[在线精读](https://notes.yunchuan.dev/chapter4.html) · [30 题自测](https://notes.yunchuan.dev/chapter4-review.html)

## [第三章 · 在线程间共享数据](chapter3.md)

[在线精读](https://notes.yunchuan.dev/chapter3.html) · [工程补充](supplement.md) · [配套 C++17 示例](docs/chapter3-examples.cpp) · [30 题自测](https://notes.yunchuan.dev/chapter3-review.html)

<details>
<summary>第三章 · 22 篇专题目录</summary>

示例默认使用 C++17，部分片段省略头文件和业务定义。

### 锁与接口设计

1. [一把锁保护什么？](notes/01.md) — §3.2.1–3.2.3 · Mutex、RAII 与接口设计
2. [选用锁管理器](notes/02.md) — §3.2.1、3.2.6、3.2.8 · RAII 与临界区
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

</details>

## 更新网站

修改 chapter3.md、notes、chapter4、chapter5 或 chapter6 中的笔记后，使用 Python 3 和 Pandoc 运行 `python3 build.py`，将原稿与 docs 一起提交。
