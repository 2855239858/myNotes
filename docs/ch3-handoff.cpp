// C++17: g++ -std=c++17 -O2 -pthread ch3-handoff.cpp -o handoff
#include <cassert>
#include <exception>
#include <future>
#include <iostream>
#include <memory>
#include <mutex>
#include <thread>
#include <utility>

// A 和 B 各自加锁、各自解锁。A 在局部对象销毁前等到 B 退出。
int finish_batch() {
    std::mutex m;
    int count = 0;
    std::exception_ptr error;
    std::unique_lock writing(m);
    std::unique_lock pending(m, std::defer_lock);

    std::thread b([&count, &error, next = std::move(pending)]() mutable {
        try {
            auto mine = std::move(next);
            mine.lock();
            ++count;
        } catch (...) {
            error = std::current_exception();
        }
    });

    count = 41;
    writing.unlock();
    b.join();
    if (error) std::rethrow_exception(error);
    return count;
}

// 提交任务的函数可以先返回，两个任务各自保留同一批数据的所有权。
struct Batch {
    std::mutex m;
    int count = 0;
};

std::future<int> add_one(std::shared_ptr<Batch> batch) {
    return std::async(std::launch::async, [batch] {
        std::lock_guard guard(batch->m);
        return ++batch->count;
    });
}

int main() {
    const int count = finish_batch();
    assert(count == 42);

    auto batch = std::make_shared<Batch>();
    auto first = add_one(batch);
    auto second = add_one(batch);
    batch.reset();

    const int x = first.get();
    const int y = second.get();
    assert((x == 1 && y == 2) || (x == 2 && y == 1));
    std::cout << "local: " << count << ", shared: " << x << " and " << y << '\n';
}
