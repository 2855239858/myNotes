// C++17 — g++ -std=c++17 -O2 -pthread ch5-high.cpp -o demo && ./demo
#include <algorithm>
#include <array>
#include <atomic>
#include <cassert>
#include <iostream>
#include <thread>

int main() {
    std::atomic<int> high{0};
    std::array<int, 40000> quotes{};
    for (int i=0; i<40000; ++i) quotes[i] = (i*137) % 10007;
    auto feed = [&](int start) {
        for (int i=start; i<40000; i+=2) {
            int seen = high.load(std::memory_order_relaxed);
            while (seen < quotes[i] &&
                   !high.compare_exchange_weak(seen, quotes[i],
                        std::memory_order_relaxed, std::memory_order_relaxed)) {}
        }
    };
    std::thread a(feed, 0), b(feed, 1);
    a.join();
    b.join();
    assert(high.load() == *std::max_element(quotes.begin(), quotes.end()));
    std::cout << "high = " << high.load() << '\n';
}
