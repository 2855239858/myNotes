// g++ -std=c++17 -O2 -pthread ch4-sync.cpp -o sync-demo
#include <algorithm>
#include <cassert>
#include <chrono>
#include <condition_variable>
#include <future>
#include <iostream>
#include <mutex>
#include <optional>
#include <queue>
#include <stdexcept>
#include <thread>
#include <vector>

class Queue {
    std::queue<int> q;
    const std::size_t cap;
    std::mutex m;
    std::condition_variable data, space;
    bool closed = false;
    std::optional<int> take(std::unique_lock<std::mutex>& lock) {
        if (q.empty()) return std::nullopt;
        int result = q.front();
        q.pop();
        lock.unlock();
        space.notify_one();
        return result;
    }
public:
    explicit Queue(std::size_t capacity) : cap(capacity) {
        if (!cap) throw std::invalid_argument("capacity is zero");
    }
    bool push(int value) {
        std::unique_lock lock(m);
        space.wait(lock, [&] { return closed || q.size() < cap; });
        if (closed) return false;
        try { q.push(value); }
        catch (...) {
            lock.unlock();
            space.notify_one();
            throw;
        }
        lock.unlock();
        data.notify_one();
        return true;
    }
    std::optional<int> wait_and_pop() {
        std::unique_lock lock(m);
        data.wait(lock, [&] { return closed || !q.empty(); });
        return take(lock);
    }
    std::optional<int> try_pop() {
        std::unique_lock lock(m);
        return take(lock);
    }
    void close() {
        {
            std::lock_guard lock(m);
            closed = true;
        }
        data.notify_all();
        space.notify_all();
    }
};

int main() {
    using namespace std::chrono_literals;
    Queue q(4);
    std::vector<int> ids[2];
    auto drain = [&](int i) {
        while (auto id = q.wait_and_pop()) ids[i].push_back(*id);
    };
    std::thread a(drain, 0), b(drain, 1);
    for (int i = 0; i < 1000; ++i) {
        bool ok = q.push(i);
        assert(ok);
    }
    q.close();
    a.join();
    b.join();
    ids[0].insert(ids[0].end(), ids[1].begin(), ids[1].end());
    std::sort(ids[0].begin(), ids[0].end());
    assert(ids[0].size() == 1000);
    for (int i = 0; i < 1000; ++i) assert(ids[0][i] == i);
    bool accepted = q.push(1);
    assert(!accepted && !q.try_pop());

    Queue full(1);
    full.push(7);
    auto pending = std::async(std::launch::async, [&]{ return full.push(8); });
    full.close();
    bool added = pending.get();
    auto first = full.wait_and_pop();
    assert(!added && first == 7 && !full.wait_and_pop());
    std::cout << "queue: 1000 unique IDs, drain and close OK\n";

    auto lazy = std::async(std::launch::deferred,
                           []{ return std::this_thread::get_id(); });
    assert(lazy.wait_for(0ms) == std::future_status::deferred);
    auto runner = lazy.get();
    assert(runner == std::this_thread::get_id() && !lazy.valid());

    std::packaged_task<int()> task([]() -> int { throw std::runtime_error("bad quote"); });
    auto failed = task.get_future();
    task();
    failed.wait();
    bool caught = false;
    try { (void)failed.get(); } catch (const std::runtime_error&) { caught = true; }
    assert(caught && !failed.valid());

    std::future<int> abandoned;
    {
        std::promise<int> provider;
        abandoned = provider.get_future();
    }
    try { (void)abandoned.get(); assert(false); }
    catch (const std::future_error& e) {
        assert(e.code() == std::make_error_code(std::future_errc::broken_promise));
    }

    std::promise<int> p;
    auto shared = p.get_future().share();
    auto read = [shared]{ return shared.get(); };
    std::future<int> x, y;
    try {
        x = std::async(std::launch::async, read);
        y = std::async(std::launch::async, read);
    } catch (...) {
        p.set_exception(std::current_exception());
        throw;
    }
    p.set_value(42);
    int u = x.get(), v = y.get();
    assert(u == 42 && v == 42 && shared.get() == 42);
    std::cout << "futures: deferred, exception, broken promise, fan-out OK\n";
}
