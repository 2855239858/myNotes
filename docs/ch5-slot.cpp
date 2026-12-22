// C++17 — g++ -std=c++17 -O2 -pthread ch5-slot.cpp -o demo && ./demo
#include <atomic>
#include <cassert>
#include <iostream>
#include <thread>

struct Quote { int seq, price; };

int main() {
    constexpr int N = 100000;
    std::atomic<bool> full{false};
    Quote slot{};
    long long total = 0;
    std::thread producer([&] {
        for (int k=1; k<=N; ++k) {
            while (full.load(std::memory_order_acquire)) std::this_thread::yield();
            slot = {k, 3*k};
            full.store(true, std::memory_order_release);
        }
    });
    std::thread consumer([&] {
        for (int k=1; k<=N; ++k) {
            while (!full.load(std::memory_order_acquire)) std::this_thread::yield();
            auto q = slot;
            full.store(false, std::memory_order_release);
            assert(q.seq == k && q.price == 3*k);
            total += q.price;
        }
    });
    producer.join();
    consumer.join();
    assert(total == 3LL*N*(N+1)/2);
    std::cout << "total = " << total << '\n';
}
