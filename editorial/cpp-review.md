# C++ 并发笔记的技术审校

核对第三至六章时，先把[订单推演](../web/order.html)、[业务假设](../supplement.md#cancel)、练习答案和[示例源码](../docs/order-demo.cpp)放在同一条时间线上。分别记录调用结果、订单数量和读者实际看到的版本。

## O-1042 的验收条件

数量按 **已成交、仍有效、已撤销** 排列。三项非负，和为 100。假设有效事件已关联、排序、去重，不涉及改单、成交撤销或更正。请求号在单笔订单内递增且不回绕。

| 时刻与事件 | 本地调用 | 订单与数量 |
|---|---|---|
| 起点，部分成交 | 尚未发起 | Working · (40, 60, 0) |
| 0 ms，两个提交者申请 R1 | 只允许一次登记，等待答复 | PendingCancel · (40, 60, 0) |
| 等待中又成交 15 | 继续等待 | PendingCancel · (55, 45, 0) |
| 100 ms，超时方先取走等待记录并兑现 | TimedOut | 仍为 (55, 45, 0)，保留 R1 关联 |
| 101 ms，有效撤销确认经核验并提交 | 仍为 TimedOut | Canceled · (55, 0, 45) |

另验两条分支。R1 被拒后保留已发生的成交，受理 R2 后旧 R1 回报不能清掉 R2。若先全部成交，迟来的撤单拒绝不能把 Filled 改回 Working。

数量和时限是教学设定。FIX 5.0 SP2 的 [ExecutionReport](https://www.onixs.biz/fix-dictionary/5.0.SP2/msgType_8_8.html) 区分待撤和已撤。[B.1.b](https://www.onixs.biz/fix-dictionary/5.0.SP2/app_db.1.b.html) 与 [B.1.c](https://www.onixs.biz/fix-dictionary/5.0.SP2/app_db.1.c.html) 分别展示待撤期间继续成交、撤单生效前全部成交。示例中的本地状态和请求编号不能直接当作接入协议。

## 逐章复核

| 章节 | 让读者实际推演 | 应能解释的结果 |
|---|---|---|
| [第三章](../chapter3.md) | 两次独立的检查、读取、删除交错执行 | 两人都处理 20，10 被删却没人处理。改用 `try_pop` 后各取一项。撤单资格检查和登记也要合在同一次操作里。 |
| [第四章](../chapter4/README.md) | 100 ms 预算，25、50、75 ms 各醒一次，谓词始终为假 | 忽略开销时，共用截止点等到 100 ms，每次重新计时等到 175 ms。若回调在 99 ms 摘表、103 ms 才设值，等待仍可能超时，超时方无权再次兑现。 |
| [第五章](../chapter5/README.md) | 先读旧版成交和有效量，提交后再读新版撤销量 | 55 + 45 + 45 = 145，即使逐字段 `seq_cst` 也可能混读。任意一份完整快照的总量都是 100。 |
| [第六章](../chapter6/README.md) | 把入队通知插到判空与入睡之间，再重跑头锁交接方案 | 直接通知可能落空。示例中生产者先释放尾锁，再获取并释放头锁后通知，避开等待窗口。入队和出队都不能证明订单已更新。 |

改动[网页实验](../web/library.py)后，再核对以下几组输出。数值只适用于各题给定的模型。

- **缓存与并行**　MESI 从 I/I 开始，依次读 0、读 1、写 0，得到 M/I。两核严格交替写 10 次，同一行转移 9 次，分行 0 次。Amdahl 模型设单核 100 秒、串行 10%、无额外开销，四核耗时 32.5 秒。
- **等待与读取**　广播后两人争一项，后取得锁的人须重新检查。双零实验的 release/acquire 模式允许两次都读到初值，全部 `seq_cst` 则禁止。
- **跨桶快照**　A 向 B 转出全部 100，分开读取可能合计 200 或 0。同时持有两把读锁复制时，合计始终为 100。

### 容易遗漏的证明

- **等待**　[条件变量](https://eel.is/c++draft/thread.condition.condvar)把解锁与进入等待原子地衔接，先前的谓词检查仍依赖锁协议。[定时等待](https://eel.is/c++draft/thread.req.timing#2)允许调度延迟。[共享状态](https://eel.is/c++draft/futures.state)就绪和拿到完成权是两个事件。
- **发布**　按[原子顺序规则](https://eel.is/c++draft/atomics.order)指出 acquire 读自哪次 release 或其释放序列。无其他同步时，把任一端换成 relaxed，普通载荷发生数据竞争，原子载荷则可能读到旧值。复用[单槽](../docs/ch5-slot.cpp)还要证明读取先于下一次覆盖。
- **批次**　[C++17 草案 N4659](https://timsong-cpp.github.io/cppwp/n4659/intro.races#5) 允许发布线程自己的原子写延续释放序列。[C++20 草案 N4861](https://timsong-cpp.github.io/cppwp/n4861/intro.races#5) 要求头部之后为连续读改写。CAS 检查下界不能排除跨批次 ABA，计数归零也只说明领完。
- **节点**　`unique_lock::unlock()` 保留与互斥量的关联。按[寿命要求](https://timsong-cpp.github.io/cppwp/n4659/thread.lock.unique#1)，[链表](../docs/ch6-list.cpp)先声明 `removed`，再构造 `second`，逆序析构时先结束锁管理器的寿命，再销毁节点。

## 验证与交接

在仓库根目录用 Bash 和 GCC 运行，保留断言。超时后记录卡住的例程和线程状态。

~~~bash
set -e
out=$(mktemp -d)
for f in docs/*.cpp; do
  std=c++17
  if [ "$f" = docs/ch4-phases.cpp ]; then std=c++20; fi
  echo "$f"
  g++ -std="$std" -O2 -pthread -Wall -Wextra -Wpedantic -Werror "$f" -o "$out/check"
  timeout 20 "$out/check"
done
g++ -std=c++17 -O1 -g -pthread -fsanitize=address,undefined -fno-omit-frame-pointer docs/ch6-list.cpp -o "$out/list"
timeout 20 "$out/list"
~~~

`order-demo.cpp` 用单写者和逻辑时刻验证状态转换。[ch4-replies.cpp](../docs/ch4-replies.cpp) 单独测试等待协议，包括 100 轮响应和超时竞争。链表谓词在 3 处抛异常后，应能继续取出 `5, 3, 2, 1`。网页推演展示选定的交错，测试通过仍需给出同步和寿命证明。

若要稳定复现指定交错，可在测试副本里加同步点，避免靠睡眠时长猜测执行进度。

1. 回调摘表并释放表锁后，用一个独立信号暂停它。确认原结果尚未就绪、超时方摘表失败，再让回调设值。
2. 让[有界队列](../docs/ch6-bounded.cpp)的生产者在持锁检查到队满时发出一次信号。另一线程收到后调用 `close()`，核对生产者退出、新任务被拒、原任务仍可取走。再测空队列中等待的消费者。

交接时附上**文件与小节、适用版本和来源、最短反例、预期与实测、尚未覆盖的路径**。区分原示例的断言和为复现交错增加的测试。

## 第三至六章改稿复测

这次改稿从读者最容易误判的一步入手。以 [O-1042](../chapter3.md) 为例，第三章的 115 股能在写到一半时看见。[第五章](../chapter5/README.md)的 145 股则是把前后两个版本拼在了一起。进入[第六章](../chapter6/README.md)后，还要把确认到达、入队、出队和修改订单分开看。

- [栈](../notes/01.md)补上放入 42 的步骤。[限时等待](../notes/02.md)让调用者传入同一把互斥量。在临时测试程序里让两个线程取栈顶，重复 200 轮，每轮恰好一人取得 42。另一项测试先由主线程持有锁，确认工作线程走到超时分支，再放锁验证成功分支。
- [线程屏障示例](../docs/ch4-phases.cpp)创建线程失败时，先放行已经启动的线程，让它们看见退出标记。主线程返回错误码，离开作用域时由 `jthread` 等待线程结束。在临时副本中，分别在创建第 1、2、3 个线程之前抛异常，每处运行 50 次。每次都在返回前等到了应退出的 0、1、2 个线程。
- [不可变配置](../notes/07.md)和[原子快照](../chapter5/04.md)补充了标准库支持条件。本机 libstdc++ 11 不支持 `atomic<shared_ptr<T>>` 特化。用临时解包的 libstdc++ 12.3 头文件复测，读者保留旧快照时，新版可以正常发布。临时测试一共检查了 18 个片段或故障场景。
- 在 Ubuntu 22.04 用 GCC 11.4 按 [tests/examples.py](../tests/examples.py) 分别编译运行 12 份示例，断言通过。链表、屏障和回报程序另开 AddressSanitizer 与 UBSan，各跑三轮均未报告错误。运行结果只覆盖实际执行过的路径。
- [SQLite](../architecture/sqlite.md) 的两个连接分别打开 `:memory:` 时看不到对方的表，使用同一命名共享内存库时能读回 701。在 SQLite 3.53.1 的临时 WAL 文件上复现了旧快照升级失败（517）和另一写者占用时立即申请写入失败（5）。[MySQL](../architecture/mysql.md) 的两轮练习补上复原步骤。[ObjectDB](../architecture/objectdb.md) 区分默认立即报错和指定等待时间，这两篇按文档复核。
- [搜索和表格](../tests/browser.py)在本机 Chrome 复测。搜索 CAS 直达第五章 03，完整锁名在 320 像素宽的表格内不再断行。五列订单表在窄屏提示可横向查看，键盘能滚动，恢复宽屏后提示消失。没有脚本时仍能读订单记录和展开答案。
- 对照改稿前的 [ea3ad9c](https://github.com/2855239858/myNotes/commit/ea3ad9cb4f270ccb25033835d4fae22ea3293d49)，108 个页面原有的 2,927 个定位点全部保留。按 320 和 1,366 像素两种宽度打开[旧书签](../web/bookmarks.py)，64 个旧名字都能定位到可见内容。沿用旧页面留下的主题、阅读位置和四章勾选记录，再用五组不同的已掌握题目逐项核对 120 道题的题号和回看链接。
