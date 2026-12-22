// C++17 — g++ -std=c++17 -O2 -pthread ch6-bounded.cpp -o demo && ./demo
#include <cassert>
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <thread>
#include <vector>
#include <deque>
#include <optional>

class Queue {
    std::mutex m;
    std::condition_variable items, space;
    std::deque<int> q;
    static constexpr std::size_t cap = 1;
    bool closed = false;
public:
    bool push(int x) {
        std::unique_lock lock(m);
        space.wait(lock, [&]{ return closed || q.size() < cap; });
        if (closed) return false;
        try { q.push_back(x); }
        catch (...) {
            lock.unlock();
            space.notify_one(); // another producer can still use this space
            throw;
        }
        lock.unlock();
        items.notify_one();
        return true;
    }
    std::optional<int> pop() {
        std::unique_lock lock(m);
        items.wait(lock, [&]{ return closed || !q.empty(); });
        if (q.empty()) return std::nullopt;
        int x = q.front();
        q.pop_front();
        lock.unlock();
        space.notify_one();
        return x;
    }
    void close() {
        {
            std::lock_guard lock(m);
            closed = true;
        }
        items.notify_all();
        space.notify_all();
    }
};

int main() {
    constexpr int N = 5000;
    Queue q;
    std::vector<int> received[2];
    auto reader = [&](int index) {
        while (auto item = q.pop()) received[index].push_back(*item);
    };
    auto writer = [&](int start) {
        for (int i=start; i<N; i+=2) {
            bool ok = q.push(i);
            assert(ok);
        }
    };
    std::thread a(reader,0), b(reader,1), c(writer,0), d(writer,1);
    c.join();
    d.join();
    q.close();
    a.join();
    b.join();
    q.close();
    bool accepted = q.push(N);
    auto last = q.pop();
    assert(!accepted && !last);
    std::vector<int> counts(N);
    for (auto& v : received) for (int id : v) {
        assert(id >= 0 && id < N);
        ++counts[id];
    }
    for (int count : counts) assert(count == 1);
    std::cout << "received exactly once: " << N << '\n';
}
