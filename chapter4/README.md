# 第四章 · 并发操作的同步
C++ Concurrency in Action · 第二版 / Synchronizing concurrent operations

第三章问的是“谁可以修改订单”。第四章接着问：**订单还没收到回报时，谁应该等待？回报到了，谁负责唤醒？超时、异常和关停时，谁负责让等待结束？**

同一条订单链路会用到几种不同的同步方式。把数据一次次送到下游，用队列。把一个请求的最终结果交给调用者，用 future。多个处理器要进入同一轮计算，用阶段同步。搞清等待对象，才能选对接口。

<!-- reading-list -->

1. [条件变量到底在等什么？](01.md)
2. [从线程安全队列到可靠关闭](02.md)
3. [后台任务的结果归谁？](03.md)
4. [一次性结果、异常与多个等待者](04.md)
5. [一次等待，只有一份时间预算](05.md)
6. [用返回值和消息组织并发](06.md)
7. [任务完成后，下一步由谁执行？](07.md)
8. [一次倒计时与多轮会合](08.md)
9. [一笔请求，三条完成路径](09.md)

<!-- end-list -->

## 一条消息走过四种等待

| 原书主线 | 订单系统里的问题 | 建议先写下的约定 |
|---|---|---|
| §4.1 等一个条件 | worker 没有消息时怎么办？ | 队列非空或已关闭才继续，关闭后是否排空 |
| §4.2 等一次结果 | 请求成功、拒绝或抛异常，怎样交给发起者？ | 谁拥有 promise，谁可以完成它，结果能读取几次 |
| §4.3 限定等待 | 100 ms 是每步的期限，还是端到端预算？ | 谁创建截止点、过期时谁回收资源 |
| §4.4 组织依赖 | 多路风控何时合并？谁接着执行？ | 必须全部成功、任一就绪，还是首个有效结果 |
| §4.5 总结 | 系统关闭时谁仍在等？ | 每条等待路径都要能到达正常或异常出口 |

**贯穿案例**　撤单请求先登记 promise，I/O 回调将业务事件送入所属 worker 的队列。调用方等待到统一截止点。若 100 ms 超时，101 ms 才到的有效撤单确认仍然要驱动业务状态。详情见[回报与超时竞争](09.md)。

## 选型速查

| 需求 | 首选工具 | 还需回答什么 |
|---|---|---|
| 反复等待共享状态 | mutex + condition_variable | 谓词和关闭标记由谁保护？ |
| 启动一次计算并取值 | async + future | 允许 deferred 吗？最后一个句柄在哪里销毁？ |
| 由指定线程或队列执行任务 | packaged_task | 谁调度执行？任务被丢弃怎么办？ |
| 外部事件兑现一次结果 | promise + future | 如何处理重复、异常与失联？ |
| 多个消费者观察同一次结果 | shared_future | 每人是否保留副本？返回引用能活多久？ |
| 一次性到齐 | C++20 latch | 失败者会递减吗？ |
| 多轮共同推进 | C++20 barrier | 谁到达、谁退出、谁做阶段汇总？ |

**和第三章对照。** call_once 解决“谁负责成功初始化一次”，latch 解决“多份工作是否全部完成”。mutex 保护临界区，condition_variable 让持锁者能在条件不成立时暂时交出锁。共享指针延长对象寿命，shared_future 共享一次计算的就绪状态，两者都不会自动保护结果内部的可变字段。

## 版本边界

原书 §4.4.3–4.4.10 介绍了 Concurrency TS。本站把实验接口与正式标准分开说明。代码片段默认 C++17，省略头文件和上下文。latch 与 barrier 的可运行示例采用 C++20。实验版 then、when_all、when_any 和 flex_barrier 不属于标准 C++17/20/23 的 std::future 接口。

## 三个可运行的实验

下载源码，在支持相应标准的 GCC 环境分别编译，保留断言。

- [ch4-sync.cpp](../docs/ch4-sync.cpp) · 检查 1000 个任务 ID 是否恰好取出一次、关闭与排空、延迟执行、任务异常、broken_promise 和多读者。
- [ch4-replies.cpp](../docs/ch4-replies.cpp) · 模拟迟到回报、100 轮响应与超时竞争、断线清理，无真实网络请求。
- [ch4-phases.cpp](../docs/ch4-phases.cpp) · 用 latch 协调启动，用 barrier 汇总两轮结果，期望依次得到 6 和 12。

```bash
g++ -std=c++17 -O2 -pthread ch4-sync.cpp -o sync-demo && ./sync-demo
g++ -std=c++17 -O2 -pthread ch4-replies.cpp -o replies && ./replies
g++ -std=c++20 -O2 -pthread ch4-phases.cpp -o phases && ./phases
```

## §4.5　复习时先画一条失败路径

拿一张纸，写下等待者、能让它继续的状态、更新者、同步边和对象寿命。再分别假设生产者抛异常、队列已满、回报晚到、线程池耗尽、服务关闭。只要有一种情况会让某个等待者永远睡下去，协议就还不完整。

[30 题自测与随机面试](https://notes.yunchuan.dev/chapter4-review.html) · [回看第三章](../chapter3.md)

章节结构依据 [Manning 第二版目录](https://www.manning.com/books/c-plus-plus-concurrency-in-action-second-edition) 与 [第四章介绍](https://livebook.manning.com/book/c-plus-plus-concurrency-in-action-second-edition/chapter-4)。这是按章节组织的中文学习笔记，例程重新编写。可关闭的有界队列、订单回报与现代 C++ 对照属于工程补充。标准语义可查阅 [C++ 工作草案](https://eel.is/c++draft/thread) 与 [Concurrency TS 接口索引](https://en.cppreference.com/w/cpp/experimental/concurrency)。
