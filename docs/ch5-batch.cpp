// C++17 — g++ -std=c++17 -O2 -pthread ch5-batch.cpp -o demo && ./demo
#include <array>
#include <atomic>
#include <cassert>
#include <iostream>
#include <thread>
#include <vector>

int main() {
    constexpr int N = 4096;
    std::array<int, N> jobs{};
    std::atomic<int> left{-1}; // -1 not published, 0 fully claimed
    std::vector<int> taken[2]; // each worker owns its own vector
    auto run = [&](int worker) {
        int n;
        do {
            n = left.load(std::memory_order_relaxed);
            if (n < 0) std::this_thread::yield();
        } while (n < 0);
        while (n > 0) {
            if (left.compare_exchange_weak(n, n - 1,
                    std::memory_order_acquire, std::memory_order_relaxed)) {
                taken[worker].push_back(jobs[n-1]);
                --n; // after success expected still contains the OLD value
            }
        }
    };
    std::thread a(run, 0), b(run, 1);
    for (int i=0; i<N; ++i) jobs[i] = i+1;
    left.store(N, std::memory_order_release);
    a.join();
    b.join();
    std::array<int, N> counts{};
    for (auto& v : taken) for (int x : v) {
        assert(x >= 1 && x <= N);
        ++counts[x-1];
    }
    for (int count : counts) assert(count == 1);
    assert(left == 0);
    std::cout << "claimed = " << taken[0].size() + taken[1].size() << '\n';
}
