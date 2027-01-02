// C++20: g++ -std=c++20 -O2 -pthread ch3-slot.cpp -o slot
// 单个生产者、单个消费者。双方都约定发送和接收相同的笔数。
#include <cassert>
#include <condition_variable>
#include <iostream>
#include <mutex>
#include <semaphore>
#include <thread>

// 条件变量版本只需 C++11。下面的锁类型推导写法用到了 C++17。
class CvSlot {
    std::mutex m;
    std::condition_variable changed;
    bool full = false;
    int value = 0;

public:
    void put(int x) {
        std::unique_lock lock(m);
        changed.wait(lock, [this] { return !full; });
        value = x;
        full = true;
        lock.unlock();
        changed.notify_one();
    }

    int take() {
        std::unique_lock lock(m);
        changed.wait(lock, [this] { return full; });
        int x = value;
        full = false;
        lock.unlock();
        changed.notify_one();
        return x;
    }
};

// 归还空位和通知数据就绪是两次独立的交接。
class SemaphoreSlot {
    std::binary_semaphore empty{1};
    std::binary_semaphore ready{0};
    int value = 0;

public:
    void put(int x) {
        empty.acquire();
        value = x;
        ready.release();
    }

    int take() {
        ready.acquire();
        int x = value;
        empty.release();
        return x;
    }
};

template<class Slot>
void check_slot() {
    constexpr int rounds = 10000;
    Slot slot;
    std::thread reader([&slot] {
        for (int i = 1; i <= rounds; ++i) {
            const int received = slot.take();
            assert(received == i);
        }
    });
    for (int i = 1; i <= rounds; ++i)
        slot.put(i);
    reader.join();
}

int main() {
    check_slot<CvSlot>();
    check_slot<SemaphoreSlot>();
    std::cout << "slot: 10000 in order with each implementation\n";
}
