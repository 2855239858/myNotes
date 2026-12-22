// C++17 — g++ -std=c++17 -O2 -pthread ch6-split.cpp -o demo && ./demo
#include <cassert>
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <thread>
#include <vector>
#include <memory>
#include <utility>

class Queue {
    struct Node {
        std::shared_ptr<int> data;
        std::unique_ptr<Node> next;
    };
    std::mutex head_m, tail_m;
    std::condition_variable cv;
    std::unique_ptr<Node> head = std::make_unique<Node>();
    Node* tail = head.get();
    bool closed = false; // protected by tail_m

    void handshake() {
        // Never called with tail_m held. A waiter may still be between
        // checking its predicate and atomically releasing head_m to sleep.
        std::lock_guard h(head_m);
    }
public:
    bool push(int x) {
        auto value = std::make_shared<int>(x);
        auto dummy = std::make_unique<Node>();
        {
            std::lock_guard t(tail_m);
            if (closed) return false;
            tail->data = std::move(value);
            tail->next = std::move(dummy);
            tail = tail->next.get();
        }
        handshake();
        cv.notify_one();
        return true;
    }
    std::shared_ptr<int> pop() {
        std::unique_lock h(head_m);
        bool has_item = false;
        cv.wait(h, [&] {
            std::lock_guard t(tail_m);
            has_item = head.get() != tail;
            return has_item || closed;
        });
        if (!has_item) return {};
        auto old = std::move(head);
        head = std::move(old->next);
        return std::move(old->data);
    }
    void close() {
        {
            std::lock_guard t(tail_m);
            closed = true;
        }
        handshake();
        cv.notify_all();
    }
    ~Queue() { // Precondition: no concurrent operations remain.
        while (head) {
            auto old = std::move(head);
            head = std::move(old->next);
        }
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
