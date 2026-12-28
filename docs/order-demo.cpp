// g++ -std=c++17 -Wall -Wextra -pthread order-demo.cpp -o order-demo
#include <cassert>
#include <iostream>
#include <optional>
#include <thread>
#include <utility>

// Single-owner example. Inputs are already sequenced and deduplicated.
// No amendments, trade busts, persistence or network I/O.
class Order {
    enum class State { Working, PendingCancel, Filled, Canceled };
    const std::thread::id owner = std::this_thread::get_id();
    State state = State::Working;
    static constexpr int total = 100;
    int filled = 0, canceled = 0;
    std::optional<unsigned> pending;
    unsigned last = 0;
    void check_owner() const { assert(owner == std::this_thread::get_id()); }
    int leaves() const { return total - filled - canceled; }
public:
    Order() = default;
    Order(const Order&) = delete;
    Order& operator=(const Order&) = delete;
    bool request(unsigned id) {
        check_owner();
        if (state != State::Working || id <= last) return false;
        state = State::PendingCancel;
        last = id;
        pending = id;
        return true;
    }
    bool fill(int n) {
        check_owner();
        if (n <= 0 || n > leaves()) return false;
        filled += n;
        if (leaves() == 0) {
            state = State::Filled;
            pending.reset();
        }
        return true;
    }
    bool reply(unsigned id, bool accepted) {
        check_owner();
        if (pending != id) return false;
        if (accepted) canceled = leaves();
        state = accepted ? State::Canceled : State::Working;
        pending.reset();
        return true;
    }
    void verify(int done, int live, int removed) const {
        check_owner();
        assert(filled == done && leaves() == live && canceled == removed);
        assert(filled + leaves() + canceled == total);
        assert((state == State::PendingCancel) == pending.has_value());
        assert((state == State::Filled) == (filled == total));
        assert((state == State::Canceled) == (canceled > 0));
    }
};

void run() {
    auto expect = [](bool result) { assert(result); };
    // O-1042. These are logical event times, not real-time scheduling guarantees.
    Order order;
    expect(order.fill(40));
    expect(order.request(1));  // 0 ms, accept R1 locally
    expect(!order.request(1)); // a duplicate cannot reserve a second command
    order.verify(40,60,0);
    expect(order.fill(15));
    order.verify(55,45,0);
    enum class Result { Waiting, TimedOut, Confirmed };
    Result local = Result::Waiting;
    auto finish = [&](Result value) {
        if (local != Result::Waiting) return false;
        local = value;
        return true;
    };
    expect(finish(Result::TimedOut)); // 100 ms, no change to the order
    order.verify(55,45,0);
    expect(order.reply(1,true));      // 101 ms, verified cancel confirmation
    expect(!finish(Result::Confirmed));
    expect(local == Result::TimedOut);
    expect(!order.reply(1,true));    // duplicate confirmation
    order.verify(55,0,45);
    std::cout << "O-1042: TimedOut / Canceled (55, 0, 45)\n";

    // Alternative path: R1 rejected, R2 pending, stale R1 confirmation.
    Order a;
    expect(a.fill(40));
    expect(a.request(1));
    expect(!a.request(2));
    expect(a.fill(15));
    a.verify(55,45,0);
    expect(a.reply(1,false));
    expect(a.request(2));
    expect(!a.reply(1,true)); // reply for an old request
    expect(a.reply(2,true));
    a.verify(55,0,45);
    Order b;
    expect(b.request(1));
    expect(b.fill(100));
    expect(!b.reply(1,false));
    expect(!b.request(2));
    b.verify(100,0,0);
}
int main() {
    std::thread first(run);
    auto id = first.get_id();
    std::thread next = std::move(first);
    assert(next.get_id() == id && first.get_id() == std::thread::id{});
    next.join();
    assert(next.get_id() == std::thread::id{});
    std::cout << "Thread ownership and order transitions passed.\n";
}
