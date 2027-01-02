// g++ -std=c++20 -O2 -pthread ch4-phases.cpp -o phases
#include <array>
#include <barrier>
#include <cassert>
#include <iostream>
#include <latch>
#include <thread>
#include <vector>
int main() {
    std::array<int,3> slot{};
    std::array<int,2> sums{};
    std::size_t phase = 0;
    std::latch loaded{3};
    std::barrier boundary(3, [&]() noexcept {
        sums[phase++] = slot[0] + slot[1] + slot[2];
    });
    // Create all workers before admitting them to the fixed-size barrier.
    std::latch start{1};
    bool abort = false;
    std::vector<std::jthread> workers;
    try {
        for (int i = 0; i < 3; ++i) {
            workers.emplace_back([&,i] {
                start.wait();
                if (abort) return;
                const int weight = i + 1;
                loaded.count_down();
                for (int round = 0; round < 2; ++round) {
                    slot[i] = (round+1)*weight;
                    boundary.arrive_and_wait();
                }
            });
        }
    } catch (...) {
        abort = true;
        start.count_down();
        // Let the jthreads join before start and abort go out of scope.
        return 1;
    }
    start.count_down();
    loaded.wait();
    for (auto& t : workers) t.join();
    assert(phase == 2 && sums[0] == 6 && sums[1] == 12);
    std::cout << "workers: 3, phase sums: " << sums[0] << ", " << sums[1] << '\n';
}
