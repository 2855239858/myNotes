// g++ -std=c++17 -O2 -pthread ch4-replies.cpp -o replies
// No network. IDs are unique across the entire demonstration.
#include <cassert>
#include <chrono>
#include <future>
#include <iostream>
#include <map>
#include <mutex>
#include <stdexcept>
#include <thread>

enum class Reply { Accepted, Rejected, TimedOut, Disconnected };
class Pending {
    std::mutex m;
    bool closed = false;
    std::map<int, std::promise<Reply>> table;
public:
    std::future<Reply> begin(int id) {
        std::promise<Reply> p;
        auto f = p.get_future();
        std::lock_guard guard(m);
        if (closed) throw std::logic_error("session closed");
        if (!table.try_emplace(id, std::move(p)).second)
            throw std::logic_error("duplicate live ID");
        return f;
    }
    bool finish(int id, Reply result) {
        std::map<int, std::promise<Reply>>::node_type node;
        {
            std::lock_guard guard(m);
            node = table.extract(id);
        }
        if (!node) return false;
        node.mapped().set_value(result);
        return true;
    }
    void disconnect() {
        decltype(table) outstanding;
        {
            std::lock_guard guard(m);
            closed = true;
            outstanding.swap(table);
        }
        for (auto& item : outstanding)
            item.second.set_value(Reply::Disconnected);
    }
};

int main() {
    using namespace std::chrono_literals;
    Pending pending;
    auto f = pending.begin(1);
    auto until = std::chrono::steady_clock::now() + 2ms;
    if (f.wait_until(until) == std::future_status::timeout)
        pending.finish(1, Reply::TimedOut);
    auto outcome = f.get();
    bool delivered = pending.finish(1, Reply::Accepted);
    assert(outcome == Reply::TimedOut && !delivered);
    // A late business event must still be handled by the order state machine.
    for (int id = 2; id < 102; ++id) {
        auto result = pending.begin(id);
        bool won = false;
        std::thread io([&] { won = pending.finish(id, Reply::Accepted); });
        bool expired = pending.finish(id, Reply::TimedOut);
        io.join();
        auto reply = result.get();
        assert(won != expired);
        assert(reply == (won ? Reply::Accepted : Reply::TimedOut));
    }
    auto outstanding = pending.begin(102);
    pending.disconnect();
    auto last = outstanding.get();
    assert(last == Reply::Disconnected);
    std::cout << "late reply, 100 completion races, disconnect OK\n";
}
