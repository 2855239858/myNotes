// g++ -std=c++17 -O2 -pthread ch6-list.cpp -o demo && ./demo
#include <algorithm>
#include <cassert>
#include <iostream>
#include <memory>
#include <mutex>
#include <stdexcept>
#include <thread>
#include <utility>
#include <vector>

class Trades {
    struct Node {
        std::mutex m;
        std::unique_ptr<Node> next;
        std::shared_ptr<const int> data;
    };
    Node head;
public:
    void push(int id) {
        auto node = std::make_unique<Node>();
        node->data = std::make_shared<const int>(id);
        std::lock_guard lock(head.m);
        node->next = std::move(head.next);
        head.next = std::move(node);
    }
    template<class Predicate> void remove_if(Predicate pred) {
        Node* prev = &head;
        std::unique_lock first(prev->m);
        while (Node* cur = prev->next.get()) {
            // Declaration order matters. Release second before deleting its node.
            std::unique_ptr<Node> removed;
            std::unique_lock second(cur->m);
            if (pred(*cur->data)) {
                removed = std::move(prev->next);
                prev->next = std::move(removed->next);
            } else {
                first.swap(second);  // retain cur, retire the old lock this iteration
                prev = cur;
            }
        }
    }
    std::vector<int> drain() {
        std::vector<int> kept;
        remove_if([&](int n) { kept.push_back(n); return true; });
        return kept;
    }
};

int main() {
    for (int r = 0; r < 100; ++r) {
        Trades orders;
        for (int i=0; i<400; ++i) orders.push(i);
        std::thread a([&] { orders.remove_if([](int n){return n % 2 == 0;}); });
        std::thread b([&] { orders.remove_if([](int n){return n % 3 == 0;}); });
        std::thread c([&] { orders.remove_if([](int n){return n % 5 == 0;}); });
        a.join(); b.join(); c.join();
        std::vector<int> expected;
        for (int i=399; i>=0; --i) if (i % 2 && i % 3 && i % 5) expected.push_back(i);
        assert(orders.drain()==expected);
        assert(orders.drain().empty());
    }
    Trades orders;
    for (int x : {1,2,3,4,5,6}) orders.push(x);
    bool threw = false;
    try {
        orders.remove_if([](int n) {
            if (n==3) throw std::runtime_error("abort");
            return n % 2 == 0;
        });
    } catch (const std::runtime_error&) { threw=true; }
    assert(threw);
    assert(orders.drain()==(std::vector<int>{5,3,2,1}));
    std::cout << "Adjacent lock-coupled removals and exception path OK\n";
}
