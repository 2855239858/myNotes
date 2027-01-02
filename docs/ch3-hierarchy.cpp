// C++17: g++ -std=c++17 -O2 -pthread ch3-hierarchy.cpp -o hierarchy
#include <cassert>
#include <exception>
#include <iostream>
#include <mutex>
#include <stdexcept>
#include <thread>

// 数字严格递减。各线程只遍历自己已持有的锁。
class hierarchical_mutex {
    std::mutex mutex_;
    const unsigned level_;
    inline static thread_local hierarchical_mutex* top_ = nullptr;
    hierarchical_mutex* previous_ = nullptr;

    void check_order() const {
        if (top_ && level_ >= top_->level_)
            throw std::logic_error("lock order violation");
    }

    void remember() noexcept {
        previous_ = top_;
        top_ = this;
    }

public:
    explicit hierarchical_mutex(unsigned level) : level_(level) {}

    void lock() {
        check_order();
        mutex_.lock();
        remember();
    }

    bool try_lock() {
        check_order();
        if (!mutex_.try_lock()) return false;
        remember();
        return true;
    }

    void unlock() noexcept {
        if (top_ == this) {
            top_ = previous_;
        } else {
            // 提前释放外层锁时，让下一把锁跳过它。
            auto* next = top_;
            while (next && next->previous_ != this)
                next = next->previous_;
            if (!next) std::terminate();
            next->previous_ = previous_;
        }
        previous_ = nullptr;
        mutex_.unlock();
    }
};

template<class Action>
void expect_rejection(Action action) {
    try {
        action();
    } catch (const std::logic_error&) {
        return;
    }
    throw std::runtime_error("invalid acquisition was accepted");
}

void check_order_and_restore() {
    hierarchical_mutex account{10000}, order{5000}, peer{5000}, log{100};
    {
        std::lock_guard a(account);
        {
            std::lock_guard b(order);
            std::lock_guard c(log);
        }
        // 解开 100 和 5000 后，当前层级恢复到 10000。
        std::lock_guard b(peer);
    }
    {
        std::lock_guard b(order);
        expect_rejection([&] { std::lock_guard wrong(account); });
        expect_rejection([&] { std::lock_guard same(peer); });
        expect_rejection([&] { std::unique_lock wrong(account, std::try_to_lock); });
        std::lock_guard c(log);
    }
    // order 先放手时，log 仍是当前最低层。解开 log 后应回到 account。
    {
        std::lock_guard a(account);
        std::unique_lock b(order);
        {
            std::lock_guard c(log);
            b.unlock();
            expect_rejection([&] { std::lock_guard wrong(peer); });
        }
        std::lock_guard d(peer);
    }
}

void check_contention() {
    hierarchical_mutex busy{5000};
    {
        std::lock_guard hold(busy);
        std::thread worker([&] {
            hierarchical_mutex outer{10000}, next{7000}, higher{11000};
            std::lock_guard first(outer);
            std::unique_lock probe(busy, std::try_to_lock);
            assert(!probe.owns_lock());
            expect_rejection([&] { std::lock_guard wrong(higher); });
            // 失败不能把 10000 改成 5000，否则这次合法加锁会被拒绝。
            std::lock_guard still_allowed(next);
        });
        // 子线程只对 busy 试一次，绝不会阻塞等待它。
        worker.join();
    }
    std::unique_lock probe(busy, std::try_to_lock);
    if (probe) {
        hierarchical_mutex higher{7000};
        expect_rejection([&] { std::lock_guard wrong(higher); });
    }
}

int main() {
    check_order_and_restore();
    check_contention();
    std::cout << "hierarchy: nesting, rejection, restoration and contention OK\n";
}
