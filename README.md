# myNotes · 共享数据与同步

[在线阅读](https://2855239858.github.io/myNotes/) · C++ Concurrency in Action 第二版，第三章。示例默认 C++17，片段省略部分头文件、业务类型和上下文。

1. [一把锁保护什么？](notes/01.md) — §3.2.1–3.2.3 · Mutex、RAII 与接口设计
2. [选用锁管理器](notes/02.md) — §3.2.1、3.2.6、3.2.8 · RAII 与临界区
3. [死锁与多锁算法](notes/03.md) — §3.2.4–3.2.5 · Deadlock
4. [跨作用域传锁与 NRVO](notes/04.md) — §3.2.7 · Transferring mutex ownership between scopes
5. [线程安全的延迟初始化](notes/05.md) — §3.3.1 · Thread-safe initialization
6. [读写锁与缓存更新](notes/06.md) — §3.3.2 · Protecting rarely updated data structures
7. [不可变快照](notes/07.md) — §3.3.2 工程扩展 · Immutable snapshot / C++20
8. [递归锁与不变量](notes/08.md) — §3.3.3 · Recursive locking
9. [Mutex 与锁管理器速查](notes/09.md) — 第三章复习 · C++11–20

## 更新网站

修改 notes 中的 Markdown 后，使用 Python 3 和 Pandoc 运行 `python3 build.py`，将原稿与 docs 一起提交。
