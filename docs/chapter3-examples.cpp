// C++17: g++ -std=c++17 -O2 -pthread chapter3-examples.cpp -o chapter3
#include <cassert>
#include <cstdint>
#include <iostream>
#include <limits>
#include <memory>
#include <mutex>
#include <stack>
#include <stdexcept>
#include <thread>
#include <utility>
#include <vector>

// 1. Copy before committing. T must support a non-mutating copy,
// non-throwing destruction and no re-entry into this stack.
template<class T>
class SafeStack {
    mutable std::mutex m;
    std::stack<T> items;
public:
    void push(T item) {
        std::lock_guard guard(m);
        items.push(std::move(item));
    }
    std::shared_ptr<T> try_pop() {
        std::lock_guard guard(m);
        if (items.empty()) return {};
        auto result = std::make_shared<T>(std::as_const(items.top()));
        items.pop();
        return result;
    }
    bool empty() const {
        std::lock_guard guard(m);
        return items.empty(); // observation only
    }
};

struct Item {
    int value;
    bool* fail;
    Item(int n, bool& flag) : value(n), fail(&flag) {}
    Item(Item&&) noexcept = default;
    Item(const Item& other) : value(other.value), fail(other.fail) {
        if (*fail) throw std::runtime_error("copy failed");
    }
};

void test_stack() {
    bool fail = true;
    SafeStack<Item> s;
    s.push(Item{42, fail});
    bool caught = false;
    try { s.try_pop(); }
    catch (const std::runtime_error&) { caught = true; }
    assert(caught && !s.empty());
    fail = false;
    auto item = s.try_pop();
    assert(item && item->value == 42 && s.empty());

    SafeStack<int> work;
    for (int n = 1; n <= 10000; ++n) work.push(n);
    std::int64_t a = 0, b = 0;
    auto consume = [&](std::int64_t& sum) {
        while (auto x = work.try_pop()) sum += *x;
    };
    std::thread t1([&] { consume(a); });
    std::thread t2([&] { consume(b); });
    t1.join();
    t2.join();
    assert(a + b == 50005000 && work.empty());
    std::cout << "stack: copy failure preserved item, sum = " << a+b << '\n';
}

// 2. All cross-account operations acquire the same pair together.
class Account {
    using Money = std::uint64_t; // integer cents
    mutable std::mutex m;
    Money cents;
public:
    explicit Account(Money initial) : cents(initial) {}
    bool transfer_to(Account& dest, Money n) {
        if (this == &dest) return false;
        std::scoped_lock guard(m, dest.m);
        if (cents < n || dest.cents > std::numeric_limits<Money>::max() - n)
            return false;
        cents -= n;
        dest.cents += n;
        return true;
    }
    std::pair<Money,Money> snapshot_with(const Account& other) const {
        if (this == &other) {
            std::lock_guard guard(m);
            return {cents, cents};
        }
        std::scoped_lock guard(m, other.m);
        return {cents, other.cents};
    }
};

void test_accounts() {
    Account a(10000), b(10000);
    const bool same = a.transfer_to(a, 1);
    const bool over = a.transfer_to(b, 10001);
    assert(!same && !over);
    auto move = [](Account& from, Account& to) {
        for (int i=0; i<10000; ++i) {
            bool ok = from.transfer_to(to, 1);
            assert(ok);
        }
    };
    std::thread t1([&] { move(a, b); });
    std::thread t2([&] { move(b, a); });
    for (int i=0; i<10000; ++i) {
        const auto [x,y] = a.snapshot_with(b);
        assert(x+y == 20000);
    }
    t1.join();
    t2.join();
    const auto [x,y] = a.snapshot_with(b);
    assert(x == 10000 && y == 10000);
    std::cout << "accounts: " << x << " + " << y << " cents\n";
}

// 3. The first active invocation throws. A later one retries.
void test_once() {
    std::once_flag flag;
    int attempts = 0, answer = 0;
    auto init = [&] {
        if (++attempts == 1) throw std::runtime_error("retry");
        answer = 42;
    };
    auto read = [&] {
        try { std::call_once(flag, init); }
        catch (const std::runtime_error&) { std::call_once(flag, init); }
        assert(answer == 42);
    };
    std::vector<std::thread> workers;
    for (int i=0; i<8; ++i) workers.emplace_back(read);
    for (auto& t : workers) t.join();
    assert(attempts == 2);
    std::cout << "call_once: " << attempts << " attempts, answer = " << answer << '\n';
}

int main() {
    test_stack();
    test_accounts();
    test_once();
}
